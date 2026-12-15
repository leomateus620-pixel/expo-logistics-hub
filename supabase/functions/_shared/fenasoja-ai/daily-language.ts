// Private templates are selected by the authenticated binding only. Never import this module in the client.
import { firstName } from './language.ts';
import type { Candidate } from './daily-sources.ts';

const names = {
  zelia: 'Zélia',
  cleo: 'Cléo',
  leonardo: 'Léo',
  fernanda: 'Fer',
  fabiano: 'Fabiano',
  djeison: 'Djeison',
  roque: 'Lugoch',
  cassio: 'Cássio',
  eduardo: 'Eduardo',
  tina: 'Tina',
};
export type Persona = keyof typeof names;
export const isPersona = (key: string): key is Persona => Object.hasOwn(names, key);
type Style = {
  first: boolean;
  persona: Persona | null;
  name: string | null;
  time: string;
  neutral: boolean;
  regional: boolean;
  soltis: boolean;
  recent: { variant: number }[];
};
function subject(item: Candidate, second?: Candidate) {
  if (second && [item, second].every((x) => ['month', 'progress'].includes(x.section.kind)))
    return 'Separei o comercial e o fechamento da Agenda.';
  if (item.section.kind === 'change') return 'Mudou um detalhe na agenda.';
  if (item.section.kind === 'month') return 'Já dá para conferir o mês passado na Agenda.';
  if (item.section.kind === 'progress') return 'Separei a situação dos espaços comerciais.';
  if (item.section.kind === 'checklist') return 'Vamos conferir o que falta no checklist?';
  if (item.theme === 'venue') return 'Vamos conferir a programação do Restaurante e Arena?';
  if (item.theme === 'summit') return 'Vamos conferir o Soy Summit?';
  if (item.theme === 'stock') return 'Vamos conferir a Soja Store?';
  if (item.section.kind === 'agenda') return 'Separei o próximo compromisso.';
  return item.destination ? 'Quer conferir a programação?' : 'Quer conhecer uma curiosidade da Fenasoja?';
}
export function dailyIntro(style: Style, [item, second]: Candidate[]) {
  const { time, persona, neutral, regional, first } = style;
  const salutation = time < '12:00' ? 'Bom dia' : time < '18:00' ? 'Boa tarde' : 'Boa noite';
  const name = persona && !neutral ? names[persona] : firstName(style.name);
  const hello = salutation + (name ? ', ' + name : '') + '!';
  let headline = hello;
  let body = subject(item, second);
  const debutVariant = persona === 'leonardo' && !neutral ? 1 : !persona && regional && !neutral ? 8 : 0;
  const variant = first
    ? debutVariant
    : ([1, 2, 3, 4, 5, 6, 7, 8].find((v) => !style.recent.some((r) => r.variant === v)) ?? 1);
  let coffee = false;
  if (first && !neutral) {
    switch (persona) {
      case 'zelia':
        body =
          'Passei aqui pra te desejar ' +
          (time < '12:00'
            ? 'um dia excelente e maravilhoso!'
            : time < '18:00'
              ? 'uma tarde maravilhosa!'
              : 'uma noite maravilhosa!');
        break;
      case 'cleo':
        body = 'Tamo junto, meu amigo!';
        break;
      case 'leonardo':
        headline = 'Léo, ' + salutation.toLowerCase() + '!';
        body =
          item.theme === 'news'
            ? 'Tem novidade no sistema. Dá uma olhadinha.'
            : 'Tem alguma novidade no sistema? Dá uma olhadinha.';
        break;
      case 'fernanda':
        body = 'Não esquece de fazer um café pro Léo derreter os neurônios!';
        coffee = true;
        break;
      case 'fabiano':
        if (style.soltis) {
          headline = 'E aí, cara!';
          body = 'Sou tua versão aqui na Fenasoja AI. ' + body;
        } else body = 'Aqui é a Fenasoja AI. ' + body;
        break;
      case 'djeison':
        headline = salutation + ', Djeison, meu grande amigo!';
        break;
      case 'roque':
        if (item.theme === 'venue')
          body = 'Será que tem evento novo no Restaurante e Arena? Vamos dar uma olhada?';
        break;
      case 'cassio':
        if (item.theme === 'summit') body = 'Vamos dar uma olhadinha no que vem por aí no Soy Summit?';
        break;
      case 'eduardo':
        if (item.theme === 'checklist') body = 'Como tá a correria por aí? Vamos conferir a Logística?';
        break;
      case 'tina':
        if (item.theme === 'stock') body = 'Vamos começar pela Soja Store?';
        break;
    }
  } else if (!first) {
    const v = name ? ', ' + name : '';
    const openings = [
      hello,
      name ? name + ', ' + salutation.toLowerCase() + '!' : 'Olá! ' + hello,
      salutation + v + '! Que bom te ver.',
      salutation + v + '! Vamos começar.',
      salutation + v + '! De olho na agenda.',
      salutation + v + '! Olha só.',
      salutation + v + '! Tenho uma sugestão.',
      salutation + v + '! Vamos por partes.',
      salutation + v + (regional && !neutral ? '! Tudo certo por aí?' : '! Como vai?'),
    ];
    headline = openings[variant];
    if (variant === 4 && item.theme !== 'agenda') headline = salutation + v + '! Um destaque pra hoje.';
  } else if (regional && !neutral && !persona) headline = hello + ' Tudo certo por aí?';
  const spokenIntro = headline + ' ' + body;
  return { headline, body, coffee: coffee ? (true as const) : undefined, spokenIntro, variant };
}
