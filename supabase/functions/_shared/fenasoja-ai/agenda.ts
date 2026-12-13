import { z } from 'zod';
import { dateLabel, eventSchema, type Action, type Item } from './contract.ts';
import {
  accessible,
  answer,
  canCreate,
  choices,
  denied,
  expired,
  Failure,
  findUnit,
  matchUnits,
  type Result,
  type Runtime,
  type Unit,
  type WindowQuery,
} from './domain.ts';
import { add, fold, resolveDay, atHour as dayPart } from './language.ts';

import { projectWeek, weekStart, weekLabel, weekday } from './week.ts';

export const timeline = z.object({
  total: z.number().int().nonnegative(),
  rows: z.array(eventSchema).max(64),
});
const placeLabels: Record<string, string> = {
  'CASA FENASOJA': 'Casa Fenasoja',
  'SALA DOS VOLUNTÁRIOS': 'Sala dos Voluntários',
  'CENTRO DE EVENTOS FENASOJA': 'Centro de Eventos Fenasoja',
  'AUDITÓRIO-CENTRO ADMINISTRATIVO': 'Auditório do Centro Administrativo',
};
export const placeLabel = (name: string) => placeLabels[name] ?? name;
export const atPlace = (name: string) =>
  (/^(casa|sala|arena|rua|sede|praca)\b/i.test(fold(name))
    ? 'na '
    : /^(parque|centro|auditorio|restaurante|pavilhao)\b/i.test(fold(name))
      ? 'no '
      : 'em ') + placeLabel(name);
const when = (date: string, today: string) =>
  date === today
    ? 'hoje'
    : date === add(today, 1)
      ? 'amanhã'
      : date === add(today, 2)
        ? 'depois de amanhã'
        : dateLabel(date);
export function agendaQuery(rt: Runtime, raw: string, follow = false, open = false): WindowQuery | Result {
  const s = fold(raw);
  const old = rt.previous.state.view;
  const prior = follow && old?.kind === 'agenda' ? old.query : undefined;
  const date = resolveDay(s, rt.today);
  if (date === '')
    return answer('agenda', 'Qual a data do compromisso? Essa data não é válida.', { status: 'clarify' });
  const week = !date && !/fim de semana/.test(s) ? weekStart(s, rt.today) : undefined;
  const from = date ?? week ?? rt.today;
  const next = /\b(proxim[ao]|seguinte)\b/.test(s) && !date && !s.includes('semana');
  const until = add(
    from,
    next
      ? Math.min(1096, Math.max(1, Math.floor((Date.parse('2029-01-01') - Date.parse(from)) / 86400000)))
      : s.includes('semana')
        ? 7
        : 1,
  );
  const filter = /entrou|nov[oa]s? na|adicionad|cadastrad/.test(s)
    ? 'added'
    : /eu criei|criad[oa]s? por mim/.test(s)
      ? 'created'
      : /sou responsavel|fiquei responsavel|minha responsabilidade/.test(s)
        ? 'responsible'
        : /\b(convidad[oa]s?|convites?)\b/.test(s)
          ? 'invited'
          : (prior?.filter ?? 'mine');
  const q: WindowQuery = {
    from,
    until,
    next,
    filter,
    referencePlace: rt.previous.state.place,
    period: /depois do almoco|a tarde|de tarde/.test(s)
      ? 'afternoon'
      : /antes do almoco|de manha|pela manha/.test(s)
        ? 'morning'
        : (prior?.period ?? 'day'),
    who: /\bquem\b|quais.*responsaveis/.test(s) || prior?.who,
  };
  const units = rt.scope?.units ?? [];
  const explicit = matchUnits(rt, raw);
  const wantsUnit = /\b(comissao|assessoria|unidade|setor|frente)\b/.test(s) || explicit.length > 0;
  if (wantsUnit) {
    const mine = units.filter((u) => u.member && accessible(rt.scope, u));
    const preferred = mine.find((u) => u.id === rt.previous.state.unit);
    const available = explicit.length
      ? explicit.filter((u) => accessible(rt.scope, u))
      : preferred
        ? [preferred]
        : mine;
    if (!available.length) return denied(rt);
    if (available.length !== 1) return chooseAgenda(available, q);
    q.unitId = available[0].id;
  } else if (prior?.unitId) q.unitId = prior.unitId;
  else if (!rt.scope?.agenda) {
    const mine = units.filter((u) => u.member && accessible(rt.scope, u));
    if (!mine.length) return denied(rt);
    if (!open || mine.length > 1)
      return chooseAgenda(mine, q, 'Posso conferir a agenda de uma unidade. Qual delas?');
    q.unitId = mine[0].id;
  }
  if (week) {
    const personal = /\b(minha|meu|meus|minhas|tenho|terei|pra mim|para mim|eu|comigo)\b/.test(s);
    const general =
      /\b(eventos|agenda (?:da )?fenasoja|programacao)\b/.test(s) || prior?.weekly === 'visible';
    q.weekly = general && !personal && !q.unitId && !q.who && q.filter === 'mine' ? 'visible' : 'personal';
  }
  return q;
}
function chooseAgenda(units: Unit[], q: WindowQuery, title = 'De qual comissão tu quer ver a agenda?') {
  return choices(
    'agenda',
    title,
    units.map((u) => ({ label: u.name, view: { kind: 'agenda', query: { ...q, unitId: u.id } } })),
  );
}
export async function getAgenda(rt: Runtime, q: WindowQuery) {
  const u = rt.scope?.units.find((x) => x.id === q.unitId);
  if (!rt.org || !rt.scope || (q.unitId ? !u || !accessible(rt.scope, u) : !rt.scope.agenda)) return null;
  if (q.weekly === 'visible') {
    if (!rt.scope.agenda || q.unitId || q.until !== add(q.from, 7) || q.filter !== 'mine') return null;
    if (!rt.auth.visibleWeek) throw new Failure('unavailable');
    const week = projectWeek(await rt.auth.visibleWeek(rt.org, q.from, q.until), q);
    return { u: undefined, ...week };
  }
  const args = { _org: rt.org, _from: q.from, _until: q.until, _period: q.period, _event: q.event ?? null };
  const data = timeline.parse(
    u
      ? await rt.auth.rpc('fenasoja_ai_unit_agenda', { ...args, _commission: u.id })
      : await rt.auth.rpc('fenasoja_ai_agenda', { ...args, _filter: q.filter }),
  );
  return { u, ...data };
}
export async function readAgenda(rt: Runtime, q: WindowQuery, open = false, event?: string): Promise<Result> {
  const data = await getAgenda(rt, q);
  if (!data) return denied(rt);
  const { u, total, rows } = data;
  const unit = u ? findUnit(u.slug)?.slug : undefined;
  const source = u ? 'Agenda · ' + u.name : 'Agenda Fenasoja';
  const isFuture = (e: Item) =>
    !!e.date &&
    (e.date > rt.today || (e.date === rt.today && !!e.start && e.start >= rt.time)) &&
    !['concluido', 'concluído', 'completed', 'adiado', 'cancelado'].includes(e.status);
  const next = rows.find(isFuture);
  const chosen = event ?? q.event;
  if (chosen && !rows.some((e) => e.id === chosen)) return expired();
  if (open)
    return answer('agenda', chosen ? 'Abrindo o evento.' : 'Abrindo a agenda.', {
      source,
      destination: { kind: 'agenda', unit, event: chosen },
      resource: chosen,
    });
  const actions: Action[] = [
    'today',
    'tomorrow',
    'next',
    ...(canCreate(rt, u) ? ['new' as const] : []),
    'open',
  ];
  const date = when(q.from, rt.today);
  const week = q.weekly ? weekLabel(q.from, q.until, rt.today) : undefined;
  const title =
    (u?.name ??
      (q.weekly === 'visible' ? 'Agenda Fenasoja' : undefined) ??
      (q.filter === 'added'
        ? 'Novos vínculos'
        : q.filter === 'created'
          ? 'Criei'
          : q.filter === 'responsible'
            ? 'Sob minha responsabilidade'
            : q.filter === 'invited'
              ? 'Meus convites'
              : 'Minha agenda')) +
    ' · ' +
    (week ?? (q.next ? 'Próximos' : q.until === add(q.from, 7) ? 'Sete dias' : date)) +
    (q.period === 'morning' ? ' de manhã' : q.period === 'afternoon' ? ' à tarde' : '');
  const focus = chosen ? rows.find((e) => e.id === chosen) : (next ?? rows[0]);
  const state = {
    view: { kind: 'agenda' as const, query: q },
    unit: u?.id ?? rt.previous.state.unit,
    place: focus?.place ?? undefined,
  };
  const events = q.next ? rows.filter(isFuture).slice(0, 1) : rows;
  const card = {
    type: 'agenda' as const,
    title,
    events,
    total: q.next ? events.length : total,
    next: next?.id ?? null,
    ...(week ? { weekStart: q.from } : {}),
  };
  const prefix = u ? 'Na agenda de ' + u.name + ', ' : '';
  if (week && q.filter === 'mine' && !q.who) {
    const origin = u
      ? 'na agenda de ' + u.name
      : q.weekly === 'visible'
        ? 'na Agenda Fenasoja'
        : 'na tua agenda';
    const amount = total === 1 ? 'um evento' : total === 2 ? 'dois eventos' : total + ' eventos';
    const period = q.period === 'morning' ? ' de manhã' : q.period === 'afternoon' ? ' à tarde' : '';
    let text =
      'De ' +
      week +
      ', ' +
      (total ? 'encontrei ' + amount : 'não encontrei eventos') +
      period +
      ' ' +
      origin +
      '.';
    if (next?.date) {
      const label = total === 1 ? 'É' : q.from > rt.today ? 'O primeiro é' : 'O próximo é';
      const day = weekday(next.date);
      text +=
        ' ' +
        label +
        (/^(domingo|sábado)$/.test(day) ? ' no ' : ' na ') +
        day +
        (next.start ? ', ' + dayPart(next.start) : ', sem horário definido') +
        '.';
    }
    if (total > rows.length) text += ' Mostro os ' + rows.length + ' primeiros no cartão.';
    return answer('agenda', text, {
      source,
      state,
      actions,
      card,
      resource: chosen,
      status: total ? 'answered' : 'empty',
    });
  }
  if (!events.length) {
    if (total > rows.length)
      return answer('agenda', 'A lista ficou incompleta. Quer abrir a Agenda?', {
        source,
        state,
        status: 'unavailable',
        actions: ['open'],
      });
    return answer(
      'agenda',
      u
        ? prefix + 'não encontrei compromisso nesse período.'
        : q.filter === 'added'
          ? 'Não encontrei cadastros ou vínculos novos no período.'
          : 'Não encontrei compromisso teu nesse período.',
      { source, state, status: 'empty', actions, card, external: !u },
    );
  }
  let text = '';
  let reading: string | undefined;
  if (q.filter === 'added') {
    text =
      'Encontrei ' +
      total +
      (total === 1 ? ' cadastro ou vínculo novo' : ' cadastros ou vínculos novos') +
      ' ' +
      (week ? 'de ' + week : date) +
      '. As datas no cartão são as dos compromissos.';
  } else if (q.who && focus) {
    if (events.length > 1 && !chosen)
      return choices(
        'agenda',
        'De qual compromisso tu quer saber?',
        rows.map((e) => ({
          label: ((e.start ?? 'Sem hora') + ' · ' + e.title).slice(0, 210),
          view: { kind: 'agenda', query: { ...q, event: e.id } },
        })),
        state,
      );
    text = focus.people.length
      ? 'Os responsáveis estão no cartão. Quer que eu leia os nomes?'
      : 'Não encontrei responsáveis vinculados ao evento.';
    reading = focus.people.length ? focus.people.slice(0, 10).join(', ') + '.' : undefined;
  } else if (q.next && next) {
    text =
      prefix +
      (u ? 'o' : 'O') +
      ' próximo compromisso é ' +
      when(next.date!, rt.today) +
      (next.start ? ' ' + dayPart(next.start) : ', sem hora marcada') +
      (next.place ? ', ' + atPlace(next.place) : '') +
      '.';
  } else {
    const label = week ? 'de ' + week : q.until === add(q.from, 7) ? 'nesses sete dias' : date;
    const number = total === 1 ? 'um' : total === 2 ? 'dois' : String(total);
    const who =
      q.filter === 'created'
        ? 'Tu criou'
        : q.filter === 'responsible'
          ? 'Tu é responsável por'
          : q.filter === 'invited'
            ? 'Tu recebeu convite para'
            : u
              ? prefix + 'tem'
              : 'Tu tem';
    const where = next?.place
      ? ', ' + (next.place === q.referencePlace ? 'também ' : '') + atPlace(next.place)
      : '';
    text = who + ' ' + number + (total === 1 ? ' compromisso ' : ' compromissos ') + label + '.';
    if (total === 1 && next && q.filter === 'mine' && !u) {
      const type = /^reuniao\b/.test(fold(next.title)) ? 'uma reunião' : 'um compromisso';
      text =
        label[0].toLocaleUpperCase('pt-BR') +
        label.slice(1) +
        ' tem ' +
        type +
        (next.start ? ' ' + dayPart(next.start) : ', sem hora marcada') +
        where +
        '.';
    } else if (next)
      text += ' O próximo é ' + (next.start ? dayPart(next.start) : 'sem hora marcada') + where + '.';
    else if (focus && !focus.start) text += ' O horário não foi definido.';
    if (total > rows.length) text += ' Mostro os ' + rows.length + ' primeiros no cartão.';
  }
  return answer('agenda', text, { state, actions, source, card, localReading: reading, resource: chosen });
}
