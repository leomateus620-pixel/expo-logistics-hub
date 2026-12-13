import { normalizeKbQuestion } from '../workers/kb-normalization.ts';

export const zone = 'America/Sao_Paulo';
export const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const key = (s: string) => normalizeKbQuestion(s).replace(/\b(expo rural)\b/g, 'exporural');
export const pad = (v: number) => String(v).padStart(2, '0');
export function civil(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: parts.year + '-' + parts.month + '-' + parts.day, time: parts.hour + ':' + parts.minute };
}
export function add(date: string, days: number) {
  return new Date(Date.parse(date + 'T12:00Z') + 86400000 * days).toISOString().slice(0, 10);
}
export function validDate(date: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date + 'T12:00Z')) && add(date, 0) === date
  );
}
const weekdays = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const months =
  'janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
export function resolveDay(raw: string, today: string): string | undefined {
  const s = spokenCalendar(raw);
  const iso = s.match(/\b(\d{4}-\d\d-\d\d)\b/);
  if (iso) return validDate(iso[1]) ? iso[1] : '';
  const dm = s.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/);
  const named = s.match(
    new RegExp('\\b(?:dia )?(\\d{1,2}) de (' + months.join('|') + ')(?: de (\\d{4}))?\\b'),
  );
  if (dm || named) {
    const [, d, m, y] = (dm ?? named)!;
    const suffix = '-' + pad(dm ? +m : months.indexOf(m) + 1) + '-' + pad(+d);
    let year = y ? Number(y.length === 2 ? '20' + y : y) : Number(today.slice(0, 4));
    if (!y && year + suffix < today) year++;
    return validDate(year + suffix) ? year + suffix : '';
  }
  const tokens = [
    ...s.matchAll(
      /\b(depois de amanha|amanha|hoje|ontem|domingo|segunda|terca|quarta|quinta|sexta|sabado)\b/g,
    ),
  ];
  const word = tokens.at(-1)?.[0];
  if (!word) return;
  if (word === 'hoje') return today;
  if (word === 'ontem') return add(today, -1);
  if (word.endsWith('amanha')) return add(today, word === 'amanha' ? 1 : 2);
  const delta = (7 + weekdays.indexOf(word) - new Date(today + 'T12:00Z').getUTCDay()) % 7;
  return add(today, delta || 7);
}
const digits =
  'zero um dois tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(
    ' ',
  );
const tens = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa',
];
function under100(n: number, feminine = false): string {
  if (feminine && n === 1) return 'uma';
  if (feminine && n === 2) return 'duas';
  return n < 20
    ? n === 3
      ? 'três'
      : digits[n]
    : tens[Math.floor(n / 10)] + (n % 10 ? ' e ' + under100(n % 10, feminine) : '');
}
// Apply number recognition to date and lot fields only, never to a person's name or a title.
const cardinal = new Map<string, number>();
for (let i = 0; i < 100; i++) {
  cardinal.set(fold(under100(i)), i);
  cardinal.set(fold(under100(i, true)), i);
}
cardinal.set('catorze', 14);
const low = [...cardinal.keys()].sort((a, b) => b.length - a.length).join('|');
const yearWords = new RegExp('\\b(dois mil|mil novecentos)(?: e)? (' + low + ')\\b', 'g');
const dateWords = new RegExp('\\b(primeiro|' + low + ')(?= de (?:' + months.join('|') + ')\\b)', 'g');
export function spokenCalendar(raw: string) {
  return fold(raw)
    .replace(yearWords, (_, base: string, n: string) =>
      String((base === 'dois mil' ? 2000 : 1900) + cardinal.get(n)!),
    )
    .replace(dateWords, (n) => String(n === 'primeiro' ? 1 : cardinal.get(n)));
}
const high = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
];
const lotWords = new RegExp(
  '\\b((?:lote|modulo|estande|stand|box|espaco|parcela|pavilhao|p) (?:numero )?)(?:(' +
    high.slice(1).join('|') +
    '|cem)(?: e (' +
    low +
    '))?|(' +
    low +
    '))\\b',
  'g',
);
export function spokenLot(raw: string) {
  return spokenCalendar(raw).replace(
    lotWords,
    (_, prefix, h, rest, n) =>
      prefix + String((h ? (h === 'cem' ? 1 : high.indexOf(h)) * 100 : 0) + (cardinal.get(rest ?? n) ?? 0)),
  );
}
export function speakTime(time: string, withPeriod = true) {
  const [h, m] = time.split(':').map(Number);
  const when = h === 0 ? 'meia-noite' : h === 12 ? 'meio-dia' : under100(h % 12, true);
  return (
    when +
    (m === 30 ? ' e meia' : m ? ' e ' + under100(m) : '') +
    (!withPeriod || [0, 12].includes(h)
      ? ''
      : h < 6
        ? ' da madrugada'
        : h < 12
          ? ' da manhã'
          : h < 18
            ? ' da tarde'
            : ' da noite')
  );
}
// Não trate 17h–18h como “cinco às seis da noite”. A locução depende de cada hora.
export function atHour(time: string, withPeriod = true) {
  const hour = Number(time.slice(0, 2));
  return (hour === 12 ? 'ao ' : [0, 1, 13].includes(hour) ? 'à ' : 'às ') + speakTime(time, withPeriod);
}
export function speakRange(start: string, end: string) {
  const h = Number(start.slice(0, 2));
  const first = h === 12 ? 'do ' : [0, 1, 13].includes(h) ? 'da ' : 'das ';
  const period = (time: string) => speakTime(time).slice(speakTime(time, false).length);
  return first + speakTime(start, period(start) !== period(end)) + ' ' + atHour(end);
}
export function speak(text: string) {
  return text
    .replace(/\bP(\d{1,2})\b/g, (_, n) => 'Pavilhão ' + under100(+n))
    .replace(/\b([01]?\d|2[0-3])(?:h([0-5]\d)?|:([0-5]\d))\b/g, (_, h, m, minute) =>
      speakTime(pad(+h) + ':' + (m ?? minute ?? '00')),
    )
    .replace(
      /(\d+)(?:,(\d+))?%/g,
      (_, n, d) =>
        (+n < 100 ? under100(+n) : n) +
        (d ? ' vírgula ' + [...d].map((x) => under100(+x)).join(' ') : '') +
        ' por cento',
    )
    .replaceAll('m²', 'metros quadrados')
    .replace(
      /\bR\$\s*([\d.]+),(\d\d)/g,
      (_, reais, cents) =>
        reais +
        (reais === '1' ? ' real' : ' reais') +
        (+cents ? ' e ' + under100(+cents) + (+cents === 1 ? ' centavo' : ' centavos') : ''),
    );
}
export const money = (cents: number) => {
  if (!Number.isSafeInteger(cents)) throw Error('Valor inválido');
  const abs = BigInt(Math.abs(cents));
  const whole = (abs / 100n).toLocaleString('pt-BR');
  return (cents < 0 ? '-' : '') + 'R$\u00a0' + whole + ',' + pad(Number(abs % 100n));
};
export function firstName(name: string | null) {
  if (
    !name ||
    !/^(\p{L}[\p{L}'’-]+)(?: +[\p{L}'’-]+)*$/u.test(name.trim()) ||
    /^(admin|administrador[ae]?|usu[aá]ri[oa]|teste|login|sistema|fenasoja|user|gestor[a]?|volunt[aá]ri[oa]|operador[a]?|presidente|suporte|comiss[aã]o|equipe|conta|coordena[cç][aã]o|financeiro|funcion[aá]ri[oa]|secretaria|n[oã]o informado)\b/i.test(
      name.trim(),
    )
  )
    return '';
  const first = name.trim().split(' ')[0];
  return first.length > 36
    ? ''
    : first[0].toLocaleUpperCase('pt-BR') +
        (first === first.toUpperCase() ? first.slice(1).toLocaleLowerCase('pt-BR') : first.slice(1));
}
export function greeting(
  name: string | null,
  regional: boolean,
  returning: boolean,
  now: Date,
  agenda = true,
) {
  const person = firstName(name);
  const who = person ? ', ' + person : '';
  if (!person) return 'Opa, tudo bem? Eu sou a Fenasoja AI, tua assistente virtual. Por onde a gente começa?';
  if (regional)
    return (
      'Buenas' +
      who +
      '! Já saiu o mate por aí? Eu sou a Fenasoja AI, tua assistente virtual. Como posso ajudar?'
    );
  const invitation = agenda
    ? 'ver tua agenda ou abrir algum menu?'
    : 'abrir um menu ou conhecer a história da feira?';
  const h = +civil(now).time.slice(0, 2);
  if (returning)
    return (
      (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') +
      who +
      '! Como é que tá por aí? Quer ' +
      invitation
    );
  return (
    'Opa' +
    who +
    '! Tudo bem por aí? Eu sou a Fenasoja AI, tua assistente virtual. Quer ' +
    (agenda ? 'dar uma olhada na tua agenda ou abrir algum menu?' : invitation)
  );
}
const asNum = (x: string) => cardinal.get(x) ?? Number(x);
const words = low;
const clock =
  '(meio[- ]dia|meia[- ]noite|\\d{1,2}|' +
  words +
  ')(?:\\s*(?:h(?:oras?)?|:| e )\\s*(meia|\\d{1,2}|' +
  words +
  ')?)?(?:\\s*(?:da|de) (tarde|noite|manha|madrugada))?';
export type Times = { start?: string; end?: string; ambiguous?: boolean; invalid?: boolean };
export function parseTimes(
  raw: string,
  previous: Times = {},
  awaiting?: 'start' | 'end' | 'period',
  spoken = false,
): Times {
  const s = fold(raw)
    .replace(/…|\.\.\./g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(\d)\s*:\s*(\d)/g, '$1:$2');
  const re = new RegExp(
    '(?:\\b(das?|as?|ate(?: as)?|entre|para(?: as)?|pra(?: as)?|comeca(?: as)?|termina(?: as)?|fim(?: as)?|inicio(?: as)?)\\s+|^|(?=\\b\\d{1,2}(?:h|:)))' +
      clock +
      '(?=$|[\\s,.!?;])',
    'g',
  );
  const parts = [...s.matchAll(re)].filter(
    (m) =>
      !(/^(?:a|da)$/.test(m[1] ?? '') && m[2] === 'uma') &&
      !/^(?:uma|um) (?:reuniao|evento|amanha|manha|encontro)\b/.test(
        m[0] + s.slice((m.index ?? 0) + m[0].length),
      ),
  );
  const period =
    [...parts].reverse().find((m) => m[4])?.[4] ??
    (awaiting === 'period'
      ? s.match(/^(?:pela |a )?(tarde|noite|manha|madrugada)[.!?]?$/)?.[1]
      : undefined) ??
    s.match(/\b(?:da|de) (tarde|noite|manha|madrugada)\b/)?.[1];
  if (!parts.length && awaiting === 'period' && period && previous.start) {
    return parseTimes(
      'das ' + previous.start + (previous.end ? ' as ' + previous.end : '') + ' da ' + period,
    );
  }
  const out: Times = {};
  for (const [i, m] of parts.entries()) {
    const [, before = '', hour, minute, explicit] = m;
    const target =
      before.startsWith('ate') ||
      before.startsWith('termina') ||
      before.startsWith('fim') ||
      (!i && awaiting === 'end' && !before.startsWith('comeca')) ||
      (i > 0 && !/comeca|inicio|pra|para|das/.test(before))
        ? 'end'
        : 'start';
    const noon = hour.startsWith('meio'),
      midnight = hour.startsWith('meia');
    let h = noon ? 12 : midnight ? 0 : asNum(hour);
    const mins = minute === 'meia' ? 30 : minute ? asNum(minute) : 0;
    if (!Number.isInteger(h) || h < 0 || h > 23 || !Number.isInteger(mins) || mins < 0 || mins >= 60)
      return { invalid: true };
    const shift = explicit ?? period;
    const prev = previous[target] ?? previous.start ?? out.start;
    if (h < 12 && !midnight && h > 0) {
      if (shift === 'tarde' || shift === 'noite' || (!shift && prev && +prev.slice(0, 2) >= 12)) h += 12;
      else if (!shift && !prev && (spoken || !/\d(?:h|:)/.test(m[0])) && !/^0\d/.test(hour))
        out.ambiguous = true;
    } else if (h === 12 && shift === 'madrugada') h = 0;
    out[target] = pad(h) + ':' + pad(mins);
  }
  return out;
}
