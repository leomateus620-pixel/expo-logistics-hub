import { z } from 'zod';
import { confirms, dateLabel, type Draft } from './contract.ts';
import {
  accessible,
  aliases,
  answer,
  canCreate,
  canonical,
  denied,
  expired,
  Failure,
  findUnit,
  references,
  type Person,
  type Result,
  type Runtime,
  type Wizard,
} from './domain.ts';
import { applyFragment, locationCodeForText, cancelPhrase } from './draft.ts';
import { atPlace, placeLabel } from './agenda.ts';
import { firstName, fold, atHour, speakRange, validDate } from './language.ts';
import { resolveOfficialMembers, officialMemberLabel } from './memberIdentity.ts';

const official = z.object({
  id: z.string().uuid(),
  name: z.string(),
  user_id: z.string().nullable(),
  nome_exibicao: z.string().nullable(),
  is_active: z.boolean().nullable(),
  is_core_team: z.boolean().nullable(),
  units: z.array(z.string().uuid()),
});
const receipt = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('created'),
    id: z.string().uuid(),
    version: z.number().int().positive(),
    forwarded: z.boolean(),
  }),
  z.object({ state: z.literal('changed') }),
  z.object({ state: z.literal('cancelled') }),
  z.object({ state: z.literal('expired') }),
  z.object({ state: z.literal('pending'), expires: z.string() }),
  z.object({
    state: z.literal('review'),
    expires: z.string(),
    conflict: z.boolean(),
    restaurantAlert: z.boolean().nullable(),
  }),
]);
type Receipt = z.infer<typeof receipt>;
type Mode = 'prepare' | 'confirm' | 'verify' | 'cancel';
const source = 'Agenda Fenasoja';
const join = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : names.slice(0, -1).join(', ') + ' e ' + names.at(-1);
export async function eventRequest(
  rt: Runtime,
  id: string,
  revision: number,
  mode: Mode,
  input?: Record<string, unknown>,
) {
  return receipt.parse(
    await rt.auth.rpc('fenasoja_ai_event', {
      _org: rt.org,
      _request: id,
      _revision: revision,
      _mode: mode,
      _input: input ?? null,
    }),
  );
}
export async function cancelOpen(rt: Runtime) {
  const w = rt.previous.state.wizard;
  const review = w?.review;
  if (w && review) {
    const saved = await eventRequest(rt, review.id, w.revision, 'cancel');
    if (saved.state === 'created') return completed(rt, w, saved);
  }
}
function completed(rt: Runtime, w: Wizard, saved: Extract<Receipt, { state: 'created' }>): Result {
  const rev = w.review!;
  const { proposalId: _, expires: __, ...detail } = rev.draft;
  const first = firstName(rt.scope?.name ?? null);
  const text =
    'Prontinho' +
    (first ? ', ' + first : '') +
    '! A reunião ficou na ' +
    (w.origin ? 'agenda da unidade' : 'tua agenda') +
    '. ' +
    (saved.forwarded ? 'O pedido do Restaurante foi encaminhado para aprovação. ' : '') +
    'Quer abrir o evento?';
  return answer('event', text, {
    status: 'created',
    source,
    resource: saved.id,
    actions: ['open', 'today'],
    state: {
      receipt: { id: rev.id, event: saved.id, revision: w.revision, unit: w.origin },
      unit: w.origin,
      place: w.place,
    },
    card: {
      type: 'receipt',
      draft: {
        ...detail,
        warnings: [],
        effects: saved.forwarded ? ['Restaurante · Pedido encaminhado para aprovação'] : [],
      },
      eventId: saved.id,
      version: saved.version,
      forwarded: saved.forwarded,
    },
  });
}
export async function openReceipt(rt: Runtime, open: boolean) {
  const r = rt.previous.state.receipt;
  if (!r) return expired();
  const saved = await eventRequest(rt, r.id, r.revision, 'verify');
  const u = r.unit ? rt.scope?.units.find((x) => x.id === r.unit) : undefined;
  if (
    saved.state !== 'created' ||
    saved.id !== r.event ||
    (r.unit ? !u || !accessible(rt.scope, u) : !rt.scope?.agenda)
  )
    return expired();
  const unit = u ? findUnit(u.slug)?.slug : undefined;
  return answer('event', open ? 'Abrindo o evento.' : 'Evento conferido na Agenda.', {
    source,
    resource: r.event,
    actions: ['open'],
    state: rt.previous.state,
    destination: open ? { kind: 'agenda', unit, event: r.event } : undefined,
  });
}
function snapshot(w: Wizard): Draft {
  return {
    title: w.title,
    date: w.date,
    start: w.start,
    end: w.end,
    place: w.place ? placeLabel(w.place) : undefined,
    people: w.people.map((p) => p.name),
    units: w.units.map((p) => p.name),
    effects: [],
    warnings: [],
  };
}
const dateHeard = 'Ouvi “uma manhã”. Pra qual dia tu quer marcar?';
const publicPrompts = new Set([
  dateHeard,
  'Certo. Que título tu quer dar pra reunião?',
  'É de manhã, de tarde ou de noite?',
  'A que horas começa? Preciso de um horário futuro.',
  'Onde vai ser a reunião?',
  'Até que horas? O fim precisa ser depois do início, no mesmo dia.',
  'Qual dessas unidades tu quer vincular?',
  'Em qual agenda de origem tu quer criar?',
  'Encontrei mais de uma opção. Qual delas é?',
  'Não consegui confirmar a comissão. Qual é o nome dela?',
]);
function ask(w: Wizard, question: string, field?: Wizard['wait'], options: string[] = []): Result {
  if (field) w.wait = field;
  return answer('event', question, {
    status: 'clarify',
    // Only fixed questions, without values supplied by a person, may use remote speech.
    external: publicPrompts.has(question),
    source,
    state: { wizard: w, unit: w.origin, place: w.place },
    card: { type: 'draft', draft: snapshot(w), choices: options },
  });
}
function pick(
  w: Wizard,
  question: string,
  key: NonNullable<Wizard['pick']>['key'],
  index: number,
  options: (Person & { label: string })[],
) {
  if (key !== 'origin') w.repair = { key, index };
  if (options.length > 24) return ask(w, 'Encontrei várias opções. Qual o nome completo?', key);
  if (key === 'people' && new Set(options.map((o) => canonical(o.label))).size !== options.length) {
    return ask(
      w,
      'Tem pessoas com o mesmo nome e a mesma unidade. Escolhe outro responsável ou confere o cadastro na Agenda.',
      key,
    );
  }
  w.pick = { key, index, options };
  return ask(
    w,
    question,
    key,
    options.map((o) => o.label),
  );
}
// An approximate transcription can suggest options, never choose an identity.
export function closeName(a: string, b: string) {
  const words = canonical(a).split(' '),
    other = canonical(b).split(' ');
  if (a.length < 3 || a.length > 150 || b.length > 150) return false;
  const initialMatches = words.length >= 2 && words[0].length >= 3 && words[0] === other[0];
  return words.every((x) =>
    other.some((y) => {
      if (x === y) return true;
      if (x.length < 3 || Math.abs(x.length - y.length) > 2) return false;
      // Recognizers alternate between e.g. a final -ey/-ei, -tz/-ts or a prefixed
      // nasal syllable. Only suggest an option when the first name also matches.
      if (initialMatches && x.length >= 4 && y.length >= 4) {
        const soundsLike = (s: string) => s.replace(/ey$/, 'ei').replace(/t(?:z|es)$/, 'ts');
        const left = soundsLike(x),
          right = soundsLike(y);
        if (left === right || left === 'an' + right || right === 'an' + left) return true;
      }
      let d = Array.from({ length: y.length + 1 }, (_, i) => i);
      for (let i = 0; i < x.length; i++) {
        const row = [i + 1];
        for (let j = 0; j < y.length; j++)
          row.push(Math.min(d[j + 1] + 1, row[j] + 1, d[j] + Number(x[i] !== y[j])));
        d = row;
      }
      return d[y.length] <= (x.length > 7 || (initialMatches && x.length >= 6) ? 2 : 1);
    }),
  );
}
async function eligiblePeople(rt: Runtime, w: Wizard) {
  return z
    .array(official)
    .parse(await rt.auth.rpc('fenasoja_ai_people', { _org: rt.org, _origin: w.origin ?? null }));
}
function optionLabel(rt: Runtime, person: z.infer<typeof official>) {
  const units = rt.scope!.units.filter((x) => person.units.includes(x.id)).map((x) => x.name);
  return (person.name + (units.length ? ' · ' + units.join(' / ') : '')).slice(0, 215);
}
// A choice or a resolved name may disappear before the next utterance, even when the
// current user's own grants are unchanged. Never replay an ineligible directory entry.
async function validPeople(rt: Runtime, w: Wizard) {
  const picked = w.pick?.key === 'people' ? w.pick.options : [];
  const resolved = w.people.filter((person) => person.id);
  if (!picked.length && !resolved.length) return true;
  const directory = await eligiblePeople(rt, w);
  return (
    resolved.every((person) => directory.some((p) => p.id === person.id && p.name === person.name)) &&
    picked.every((person) => directory.some((p) => p.id === person.id && optionLabel(rt, p) === person.label))
  );
}
async function identify(rt: Runtime, w: Wizard) {
  const scope = rt.scope!;
  for (const [i, requested] of w.units.entries()) {
    const exact = scope.units.filter((x) =>
      requested.id ? x.id === requested.id : aliases(x).includes(canonical(requested.name)),
    );
    const options = exact.length ? exact : scope.units.filter((u) => closeName(requested.name, u.name));
    if (!options.length) {
      w.repair = { key: 'units', index: i };
      return ask(w, 'Não consegui confirmar a comissão. Qual é o nome dela?', 'units');
    }
    if (exact.length !== 1)
      return pick(
        w,
        'Qual dessas unidades tu quer vincular?',
        'units',
        i,
        options.map((u) => ({ id: u.id, name: u.name, label: u.name })),
      );
    w.units[i] = { id: exact[0].id, name: exact[0].name };
  }
  if (w.origin || !(scope.write && scope.agenda)) {
    const managed = scope.units.filter((u) => u.manage && accessible(scope, u));
    if (w.origin && !managed.some((u) => u.id === w.origin)) return denied(rt);
    const linked = managed.filter((u) => w.units.some((x) => x.id === u.id));
    const options = linked.length ? linked : managed;
    if (!options.length) return denied(rt);
    if (!w.origin && options.length > 1)
      return pick(
        w,
        'Em qual agenda de origem tu quer criar?',
        'origin',
        0,
        options.map((u) => ({ id: u.id, name: u.name, label: u.name })),
      );
    const owner = managed.find((u) => u.id === w.origin) ?? options[0];
    w.origin = owner.id;
    w.units = [{ name: owner.name, id: owner.id }, ...w.units.filter((u) => u.id !== owner.id)];
  }
  w.units = w.units.filter((p, i, l) => l.findIndex((x) => x.id === p.id) === i);
  if (!w.people.length) return;
  const directory = await eligiblePeople(rt, w);
  const members = resolveOfficialMembers(directory);
  const selectedUsers = new Set<string>();
  for (const [i, requested] of w.people.entries()) {
    const normalized = canonical(requested.name);
    const exact = directory.filter((p) =>
      requested.id ? p.id === requested.id && p.name === requested.name : canonical(p.name) === normalized,
    );
    const options = exact.length
      ? exact
      : directory.filter(
          (p) =>
            closeName(requested.name, p.name) ||
            (p.user_id && canonical(officialMemberLabel(members.get(p.user_id)) ?? '') === normalized),
        );
    if (!options.length) {
      delete requested.id;
      w.repair = { key: 'people', index: i };
      return ask(w, 'Não consegui confirmar ' + requested.name + '. Como é o nome completo?', 'people');
    }
    if (exact.length !== 1 || (!requested.id && normalized.split(' ').length === 1)) {
      return pick(
        w,
        options.length === 1
          ? 'Encontrei ' + options[0].name + '. Confere essa grafia pra mim?'
          : 'Encontrei mais de uma opção. Qual delas é?',
        'people',
        i,
        options.map((p) => ({ id: p.id, name: p.name, label: optionLabel(rt, p) })),
      );
    }
    const p = exact[0];
    if (p.user_id && selectedUsers.has(p.user_id))
      return ask(w, 'Essa pessoa já está na lista. Quem fica responsável?', 'people');
    if (p.user_id) selectedUsers.add(p.user_id);
    w.people[i] = { name: p.name, id: p.id };
  }
  w.people = w.people.filter((p, i, l) => l.findIndex((x) => x.id === p.id) === i);
}
function automaticEffects(w: Wizard) {
  const recipients = [
    ...(w.people.length ? ['responsáveis'] : []),
    ...(locationCodeForText(w.place) ? ['acompanhantes do local'] : []),
  ].join(' e ');
  return [
    ...(recipients ? [recipients[0].toUpperCase() + recipients.slice(1) + ' podem receber avisos.'] : []),
    'Pode sincronizar com o Google Agenda de quem tem vínculo e integração ativa.',
  ];
}
function summary(w: Wizard) {
  const d = w.review!.draft;
  const firstNames = d.people.map((name) => firstName(name) || name);
  const distinct = new Set(firstNames).size === d.people.length;
  const names = distinct ? firstNames : d.people;
  const who =
    names.length === 0
      ? ''
      : names.length === 1
        ? ' ' + names[0] + ' fica responsável.'
        : ' ' + names[0] + ' fica como responsável principal, junto com ' + join(names.slice(1)) + '.';
  const units = d.units.length
    ? ' Vai pra agenda ' +
      (d.units.length === 1 && /^comissão /i.test(d.units[0]) ? 'da ' : 'de ') +
      join(d.units) +
      ', sem aviso geral.'
    : '';
  const effects = d.warnings.length ? ' ' + d.warnings.join(' ') : '';
  const sends = ' ' + automaticEffects(w).join(' ');
  const bridge =
    locationCodeForText(w.place) === 'centro_eventos_fenasoja'
      ? ' Vai para aprovação do Restaurante, sem reserva garantida.'
      : '';
  const text =
    'Ficou ' +
    d.title +
    ', ' +
    dateLabel(d.date!) +
    ', ' +
    speakRange(d.start!, d.end!) +
    ', ' +
    atPlace(d.place!) +
    '.' +
    who +
    units +
    sends +
    effects +
    bridge +
    ' Posso criar?';
  return answer('event', text, {
    status: 'review',
    source,
    state: { wizard: w, unit: w.origin, place: w.place },
    card: { type: 'draft', draft: d, choices: [] },
  });
}
async function prepare(rt: Runtime, w: Wizard): Promise<Result> {
  const issue = await identify(rt, w);
  if (issue) return issue;
  delete w.repair;
  if (w.unclearDate) return ask(w, dateHeard, 'date');
  if (w.needsPeriod) return ask(w, 'É de manhã, de tarde ou de noite?', 'period');
  if (!w.title) return ask(w, 'Certo. Que título tu quer dar pra reunião?', 'title');
  if (!w.date || !validDate(w.date) || w.date < rt.today || w.date > '2028-12-31' || w.date < '2026-01-01')
    return ask(w, 'Qual a data no ciclo atual da Agenda, até dezembro de 2028?', 'date');
  if (!w.start || w.date + 'T' + w.start <= rt.today + 'T' + rt.time)
    return ask(w, 'A que horas começa? Preciso de um horário futuro.', 'start');
  if (w.needsDuration && w.end)
    return ask(w, 'Mantém o fim ' + atHour(w.end, false) + ' ou quer uma hora inteira?', 'duration');
  if (!w.end || w.end <= w.start)
    return ask(w, 'Até que horas? O fim precisa ser depois do início, no mesmo dia.', 'end');
  if (!w.place) return ask(w, 'Onde vai ser a reunião?', 'place');
  if (w.units.length > 8) return ask(w, 'Escolhe até oito unidades para um evento simples.', 'units');
  const id = crypto.randomUUID();
  const principal = rt.scope!.units.find((x) => x.id === w.units[0]?.id);
  const code = locationCodeForText(w.place);
  const payload = {
    org_id: rt.org,
    request_id: id,
    source_key: 'fenasoja-ai-' + id,
    title: w.title,
    start_date: w.date,
    start_time: w.start,
    end_time: w.end,
    event_time: w.start,
    source_year: +w.date.slice(0, 4),
    has_exact_date: true,
    location: w.place,
    location_code: code,
    origin_commission_id: w.origin ?? null,
    commission_slug: principal?.slug ?? null,
    commission_name: principal?.name ?? null,
    category: w.origin ? 'Agenda das comissões' : 'Reunião',
    event_type: 'reuniao',
    priority: 'media',
    status: 'planejado',
    notify_all_commission_members: false,
    responsible_name: w.people[0]?.name ?? null,
    commissions: w.units.map((u, i) => ({
      commission_id: u.id,
      commission_name: u.name,
      commission_slug: rt.scope!.units.find((x) => x.id === u.id)!.slug,
      relation_role: i ? 'participante' : 'principal',
    })),
    responsibles: w.people.map((p, i) => ({
      person_id: p.id,
      name: p.name,
      is_primary: i === 0,
      ...(i ? { role: 'Corresponsável' } : {}),
    })),
  };
  const proposal = await eventRequest(rt, id, w.revision, 'prepare', payload);
  if (proposal.state !== 'review') return expired();
  const effects = [
    w.origin
      ? 'Origem · ' + principal!.name
      : w.units.length
        ? 'Agenda Fenasoja e agendas vinculadas.'
        : 'Agenda Fenasoja · Reunião planejada',
  ];
  if (w.people.length > 1) effects.push('O primeiro responsável é o principal.');
  if (w.units.length) effects.push('Sem aviso geral à comissão.');
  effects.push(...automaticEffects(w));
  if (code === 'centro_eventos_fenasoja')
    effects.push('Encaminha ao Restaurante para aprovação. A reserva fica pendente.');
  const warnings: string[] = [];
  if (proposal.conflict)
    warnings.push('Há sobreposição na agenda visível. Confere o horário antes de criar.');
  if (proposal.restaurantAlert === true) warnings.push('O Restaurante tem uma ocupação no período.');
  if (proposal.restaurantAlert === null)
    warnings.push('A disponibilidade do Restaurante precisa de verificação.');
  delete w.wait;
  const draft = { ...snapshot(w), proposalId: id, expires: proposal.expires, effects, warnings };
  w.review = { id, expires: proposal.expires, payload, draft };
  return summary(w);
}

export async function eventTurn(rt: Runtime): Promise<Result> {
  const c = rt.input.command;
  const s = c.kind === 'say' ? fold(c.text) : '';
  const w: Wizard = structuredClone(rt.previous.state.wizard ?? { revision: 0, people: [], units: [] });
  const rev = w.review;
  if (!rt.org || !rt.scope) return denied(rt);
  if (c.kind === 'cancel' || cancelPhrase(s)) {
    const saved = await cancelOpen(rt);
    if (saved) return saved;
    if (rt.previous.state.receipt) return openReceipt(rt, false);
    return answer('event', 'Tudo bem, descartei o rascunho.', {
      status: 'cancelled',
      source,
      external: true,
    });
  }
  try {
    if (c.kind === 'confirm' || c.kind === 'verify') {
      if (!rev || rev.id !== c.proposalId) return expired();
      if (c.kind === 'confirm' && (!confirms(c.phrase) || !canCreate(rt))) return denied(rt);
      const result = await eventRequest(
        rt,
        rev.id,
        w.revision,
        c.kind,
        c.kind === 'confirm' ? rev.payload : undefined,
      );
      if (result.state === 'created') return completed(rt, w, result);
      if (result.state === 'pending' && canCreate(rt)) return summary(w);
      if (result.state === 'changed') {
        delete w.review;
        return ask(
          w,
          'O dia ou a ocupação mudou. Confere os dados e ajusta o horário para rever a proposta.',
          'start',
        );
      }
      return expired();
    }
    if (!canCreate(rt)) return denied(rt);
    if (!rt.previous.state.wizard && (c.kind === 'edit' || c.kind === 'choose')) return expired();
    if (c.kind === 'check' && !(await validPeople(rt, w))) return expired();
    if (c.kind === 'check' && !rev)
      return answer('event', 'Rascunho ativo.', { source, state: rt.previous.state });
    if (rev && (c.kind === 'check' || c.kind === 'refresh' || confirms(s))) {
      const saved = await eventRequest(rt, rev.id, w.revision, 'verify');
      if (saved.state === 'created') return completed(rt, w, saved);
      if (saved.state !== 'pending') return expired();
      const issue = await identify(rt, w);
      if (issue) return expired();
      return summary(w);
    }
    if (rev) {
      const saved = await cancelOpen(rt);
      if (saved) return saved;
      delete w.review;
    }
    const before = structuredClone(w);
    if (w.revision === 0) {
      const active = rt.previous.state.view;
      const mentioned = rt.scope.units.filter((u) => accessible(rt.scope, u) && references(s, u) && u.manage);
      const screen = rt.scope.units.find(
        (u) => u.manage && accessible(rt.scope, u) && findUnit(u.slug)?.slug === rt.input.screen?.unit,
      );
      const fromAgenda = active?.kind === 'agenda' ? active.query.unitId : undefined;
      w.origin =
        fromAgenda ?? (screen && (!mentioned.length || mentioned.includes(screen)) ? screen.id : undefined);
      if (w.origin && !rt.scope.units.some((x) => x.id === w.origin && x.manage)) return denied(rt);
    }
    w.revision++;
    const problem = applyFragment(w, c, rt.scope.units, rt.today, rt.previous.state.place);
    if (
      (w.title?.length ?? 0) > 160 ||
      (w.place?.length ?? 0) > 150 ||
      w.people.length > 12 ||
      w.units.length > 8 ||
      [...w.people, ...w.units].some((p) => p.name.length > 150) ||
      (!w.title && before.title)
    ) {
      return ask(
        before,
        'O campo ficou longo. Usa até 160 caracteres para o título, 150 para o local, 12 pessoas e 8 unidades.',
      );
    }
    if (problem)
      return ask(
        w,
        problem,
        w.wait,
        w.pick?.options.map((o) => o.label),
      );
    return await prepare(rt, w);
  } catch (e) {
    if (!(e instanceof Failure) || e.reason !== 'invalid') throw e;
    delete w.review;
    if (e.rule === 'AI_PERSON') {
      if (rev) await cancelOpen(rt);
      const eligible = await eligiblePeople(rt, w);
      w.people = w.people.filter((person) =>
        eligible.some((p) => p.id === person.id && p.name === person.name),
      );
      w.repair = { key: 'people', index: w.people.length };
      return ask(w, 'Um responsável não está mais elegível. Quem fica responsável?', 'people');
    }
    if (e.rule === 'AI_UNIT')
      return ask(w, 'Preciso conferir de novo a comissão. Qual é a unidade?', 'units');
    if (e.rule === 'AI_INTERVAL')
      return ask(w, 'Esse horário não está mais disponível para criação. Qual o novo início?', 'start');
    return expired();
  }
}
