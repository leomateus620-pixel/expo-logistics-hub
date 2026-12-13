import { CRONOGRAMA_LOCATION_OPTIONS, locationCodeForText } from './cronograma-location-options.ts';
import type { Command } from './contract.ts';
import { aliases, canonical, selection, type Person, type Unit, type Wizard } from './domain.ts';
import { fold, pad, parseTimes, resolveDay } from './language.ts';

export const cancelPhrase = (s: string) =>
  /^(?:pode |quero )?(?:cancelar?|cancela|descarta[r]?|esquece|deixa pra la|deixa para la|nao|nao cria)(?: (?:o |a )?(?:rascunho|reuniao|criacao|isso))?[.!]?$/u.test(
    fold(s),
  );
export const wantsCreation = (s: string) =>
  /\b(?:marca[r]?|marque|agend(?:a|e|ar)|cria[r]?|crie|cadastr[ae]|cadastrar|inclui[r]?|program[ae]) (?:pra mim |para mim )?(?:um[a]?|o|a|nov[oa]|evento|reuniao|encontro|compromisso|amanha|hoje)\b/.test(
    fold(s).replace(/\b(na|da|minha) agenda\b/g, ' '),
  ) || /\b(nov[oa] (?:reuniao|evento|compromisso)|preciso (?:marcar|agendar))\b/.test(fold(s));
const clean = (s: string) =>
  s
    .trim()
    .replace(/^[.,;:\s“”"]+|[.!?,;:\s“”"]+$/g, '')
    .trim();
const names = (s: string) =>
  s
    .split(/\s+e\s+|[,;]/iu)
    .map((n) => clean(n).replace(/^(?:o|a|os|as)\s+/i, ''))
    .filter(Boolean)
    .map((name) => ({ name }));
const list = (people: string[]) => people.map((name) => ({ name }));
export function placeFor(raw: string, previous?: string): string | undefined {
  const s = fold(raw);
  if (/\b(ali mesmo|la mesmo|nesse mesmo local|mesmo (lugar|local)|mesma sala)\b/.test(s))
    return previous ?? '';
  const location = CRONOGRAMA_LOCATION_OPTIONS.find(
    (o) => s.includes(fold(o.label).replaceAll('-', ' ')) || s.includes(fold(o.label)),
  );
  if (location) return location.label;
  if (/\b(?:restaurante|centro de eventos)\b/.test(s)) return 'CENTRO DE EVENTOS FENASOJA';
  if (/\b(?:sala (de |dos )?voluntarios)\b/.test(s)) return 'SALA DOS VOLUNTÁRIOS';
  if (/\bauditorio (?:do )?centro administrativo\b/.test(s)) return 'AUDITÓRIO-CENTRO ADMINISTRATIVO';
  if (/\b(?:casa (?:da )?fena soja|casa da fenasoja)\b/.test(s)) return 'CASA FENASOJA';
  const custom = raw.match(
    /(?:^|\s)(?:na|no|em|local(?: é)?|(?:sala|local) (?:pra|para))\s+((?:[sS]ala|[pP]avilhão|[aA]uditório|[pP]arque|[sS]ede|[aA]rena|[eE]scritório|[aA]rvoredo|[cC]entro|[cC]asa)\b.*?)(?=$|[,.;!?]|\s+(?:amanhã|hoje|às|das|com|vincula)\s)/iu,
  );
  return custom ? clean(custom[1]) : undefined;
}
export { locationCodeForText };
const shiftHour = (time: string) => {
  const h = Number(time.slice(0, 2));
  return h >= 23 ? undefined : pad(h + 1) + time.slice(2);
};
export function selectField(w: Wizard, index: number) {
  const p = w.pick,
    option = p?.options[index];
  if (!p || !option) return false;
  if (p.key === 'origin') w.origin = option.id;
  else w[p.key][p.index] = { name: option.name, id: option.id };
  delete w.pick;
  delete w.repair;
  delete w.wait;
  return true;
}
function linked(s: string, units: Unit[], awaiting: boolean): Person[] | undefined {
  const phrase = fold(s);
  if (/sem (?:vincular |a )?(?:nenhuma )?(?:comissao|assessoria)|retira a comissao/.test(phrase)) return [];
  const part =
    phrase.match(
      /(?:vincul[ae]r?|ligad[ao]|inclu[iar]+|(?:com|da|na|pela) (?:a )?(?=comissao|assessoria)|(?:^|[,;.]) *(?=comissao|assessoria)|(?:comissao|assessoria) (?:para|pra))\s*(?:a |ao )?(.+?)(?=[.;!?]|$)/,
    )?.[1] ?? (awaiting ? phrase : '');
  if (!part) return;
  const fragment = canonical(part.split(/\b(?:como|das|amanha|hoje|com o|com a)\b/)[0]);
  if (!fragment) return;
  const matches = units
    .flatMap((u) =>
      aliases(u)
        .filter((a) => (' ' + fragment + ' ').includes(' ' + a + ' '))
        .map((a) => ({ a, name: u.name })),
    )
    .sort((a, b) => b.a.length - a.a.length);
  const found: Person[] = [];
  let pending = ' ' + fragment + ' ';
  for (const { a, name } of matches)
    if (pending.includes(' ' + a + ' ')) {
      if (!found.some((x) => x.name === name)) found.push({ name });
      pending = pending.replace(' ' + a + ' ', ' ');
    }
  if (pending.trim() || !found.length) return [{ name: clean(part).slice(0, 200) }];
  return found;
}
function peopleFor(raw: string, awaiting: boolean) {
  const s = fold(raw);
  if (/\b(?:sem (?:nenhum )?responsav|retira (?:os )?responsav)/.test(s)) return [];
  const suffix = raw.match(
    /(?:^|[ ,;])(?:com|respons[aá]ve(?:l|is)(?: são| é)?|(?:coloca|p[oõ]e|deixa|inclui|adiciona))[: ]+\s*(.+?)(?=\s+(?:como |de )?respons[aá]ve(?:l|is)\b|\s+(?:e )?vincula|[.;!?]|$)/iu,
  );
  const part =
    suffix?.[1] ?? raw.match(/^(.+?)\s+(?:como )?respons[aá]ve(?:l|is)\b/iu)?.[1] ?? (awaiting ? raw : '');
  if (!part || /^(a |o )?(comissao|assessoria|duracao|uma hora)\b/.test(fold(part))) return;
  return names(part.split(/,?\s+(?:amanhã|hoje|na |no |às |das |comiss[aã]o |para |pras? )/iu)[0]);
}
function titleFor(raw: string, waiting: boolean) {
  const explicit = raw.match(
    /(?:t[ií]tulo(?: (?:é|para|pra|será))?|chamad[oa]|nome (?:é|vai ser)|(?:com|de) nome|sobre)[: ]+\s*(.+)/iu,
  )?.[1];
  const start =
    explicit ??
    (waiting
      ? raw
      : raw.match(
          /(?:reuni[aã]o|evento|compromisso)\s+(?:de |do |da )?(.+?)(?=\s+(?:amanhã|hoje|às|das|no dia|na |com )\b)/iu,
        )?.[1]);
  if (!start) return;
  const head = clean(
    start.split(
      /(?:[.!?;,]\s*|\s+(?=(?:[Aa]h[,! ]|come[cç]a|inicia|vincula|amanh[aã]|hoje|[aà]s \d|das \d|com o |com a |na Casa |no Restaurante |das (?:três|duas|quatro|cinco|seis|sete|oito|nove|dez))))/iu,
    )[0],
  );
  if (
    head.length < 3 ||
    (/^(?:sim|mas|nao|amanha|hoje|entao|ate|das?|as|comeca|muda|troca|altera|ajusta|reuniao|evento|com|vincula|pode criar|depois de amanha|ali mesmo|na |no )\b/.test(
      fold(head),
    ) &&
      !explicit)
  )
    return;
  return head[0].toLocaleUpperCase('pt-BR') + head.slice(1);
}
export function applyFragment(
  w: Wizard,
  c: Command,
  units: Unit[],
  today: string,
  priorPlace?: string,
): string | undefined {
  const previous = w.wait;
  if (c.kind === 'choose')
    return selectField(w, c.index) ? undefined : 'Qual das opções do cartão tu quer usar?';
  if (c.kind === 'edit') {
    const { people, units: links, place, ...fields } = c.fields;
    if (people) w.people = list(people);
    if (links) w.units = list(links);
    if (place) w.place = placeFor(place) ?? place;
    const moved = fields.start && w.start && fields.start !== w.start;
    Object.assign(w, fields);
    delete w.wait;
    delete w.pick;
    delete w.repair;
    if (fields.start && (fields.end || !w.end)) delete w.needsPeriod;
    if (fields.end) delete w.needsDuration;
    if (fields.date) delete w.unclearDate;
    if (moved && w.end && !fields.end) w.needsDuration = true;
    return;
  }
  if (c.kind !== 'say') return;
  const raw = c.text.trim(),
    s = fold(raw);
  if (w.pick) {
    const idx = selection(s);
    if (idx !== -1 && selectField(w, idx)) return;
    const match = w.pick.options.filter(
      (o) => canonical(o.label) === canonical(s) || canonical(o.name) === canonical(s),
    );
    if (match.length === 1 && selectField(w, w.pick.options.indexOf(match[0]))) return;
    if (w.pick.key === 'origin') return 'Qual agenda de origem tu quer usar?';
    if (
      w.pick.options.length === 1 &&
      /^(?:sim[, ]+\s*)?(?:e )?(?:sim|corret[oa]|isso|essa pessoa|essa mesma|esse mesmo|ta certo|essa a pessoa|essa mesmo|isso mesmo|a pessoa certa)[.!]?$/.test(
        s,
      )
    ) {
      selectField(w, 0);
      return;
    }
    delete w.pick;
  }
  const date = resolveDay(raw, today);
  if (date === '') {
    w.wait = 'date';
    return 'Essa data não é válida. Qual é o dia?';
  }
  if (date) {
    w.date = date;
    delete w.unclearDate;
  } else if (c.via === 'voice' && /\buma manha\b/.test(s) && !w.date) w.unclearDate = true;
  const time = parseTimes(
    raw,
    w,
    previous === 'period'
      ? 'period'
      : previous === 'end' || previous === 'duration'
        ? 'end'
        : previous === 'start'
          ? 'start'
          : undefined,
    c.via === 'voice',
  );
  if (time.invalid) {
    w.wait = 'start';
    return 'Não consegui conferir o horário. A que horas começa?';
  }
  const originalStart = w.start;
  const duration = /(?:uma|1) hora(?: inteira)?\b/.test(s) && !/(?:as|das|ate) (uma|1) hora/.test(s);
  if (time.start && !duration) w.start = time.start;
  if (time.end && !duration) w.end = time.end;
  if (duration && w.start) w.end = shiftHour(w.start);
  const title = titleFor(raw, previous === 'title');
  if (title) w.title = title;
  const place = placeFor(raw, w.place ?? priorPlace);
  if (place !== undefined) w.place = place || undefined;
  else if (previous === 'place' && !date && !time.start && !time.end)
    w.place = clean(raw.replace(/^(?:na|no|em)\s+/iu, ''));
  else if (/\b(?:muda|troca|ajusta|altera)(?:r)? (?:a |o )?(?:sala|local)\b/.test(s)) delete w.place;
  const nameOnly =
    !date &&
    !time.start &&
    !time.end &&
    !place &&
    !title &&
    !duration &&
    !/^(?:sim|nao|pode criar|abre|cria|quero mudar|ajusta|come[cç]a|vincula|troca|muda)\b/.test(s);
  const ppl = peopleFor(raw, previous === 'people' && nameOnly);
  if (ppl) {
    if (w.repair?.key === 'people' && ppl.length && !/\b(?:adiciona|inclui|tambem)\b/.test(s))
      w.people.splice(w.repair.index, 1, ...ppl);
    else w.people = /\b(?:adiciona|inclui|tambem)\b/.test(s) ? [...w.people, ...ppl] : ppl;
  }
  const linkedUnits = linked(raw, units, previous === 'units' && nameOnly);
  if (linkedUnits) {
    if (w.repair?.key === 'units' && linkedUnits.length) w.units.splice(w.repair.index, 1, ...linkedUnits);
    else w.units = linkedUnits;
  }
  delete w.wait;
  if (time.ambiguous) w.needsPeriod = true;
  else if (time.start && (time.end || !w.end || previous === 'period')) delete w.needsPeriod;
  if (time.end || duration || (previous === 'duration' && /\b(?:mantem|mantenha|mesmo fim)\b/.test(s)))
    delete w.needsDuration;
  else if (originalStart && time.start && originalStart !== time.start && w.end && previous !== 'period')
    w.needsDuration = true;
  if (w.needsPeriod) w.wait = 'period';
  else if (w.needsDuration) w.wait = 'duration';
  if (
    !title &&
    !place &&
    !time.start &&
    !time.end &&
    !ppl &&
    !linkedUnits &&
    !date &&
    !duration &&
    !w.wait &&
    previous !== 'duration' &&
    w.revision > 1 &&
    !wantsCreation(s)
  ) {
    return 'Qual campo tu quer ajustar? Pode dizer o título, horário, local ou os nomes.';
  }
}
