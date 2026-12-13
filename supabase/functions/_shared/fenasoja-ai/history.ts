import { KB_EDITIONS } from '../workers/kb-editions.ts';
import { kbCitations, searchKnowledgeBase } from '../workers/knowledge-base.ts';
import { answer, unavailable, type Result, type Runtime, type View } from './domain.ts';
import { spokenCalendar } from './language.ts';

type History = Extract<View, { kind: 'history' }>;
export function historyQuery(raw: string, prior?: View): History {
  const s = spokenCalendar(raw);
  const first = KB_EDITIONS.find((e) => e.number === 1 && e.number_confirmed)?.year;
  const year = s.match(/\b(19\d\d|20\d\d)\b/)?.[1];
  const isFirst = /primeira|1[ªa°]|primeiro/.test(s);
  const edition = year ? Number(year) : isFirst ? first : prior?.kind === 'history' ? prior.year : undefined;
  if (/presidiu|president[ea]|presidia/.test(s)) return { kind: 'history', what: 'president', year: edition };
  if (/\bfundacao\b|\bfundada\b|\bcriacao\b|\bcriada\b|organizacao|entidade/.test(s))
    return { kind: 'history', what: 'foundation' };
  if (isFirst || (/data|quando|em que ano|que dia/.test(s) && edition))
    return { kind: 'history', what: isFirst ? 'first' : 'dates', year: edition };
  return { kind: 'history', what: 'question', question: raw.slice(0, 490) };
}
export async function history(rt: Runtime, view: History): Promise<Result> {
  const { what, year } = view;
  if (what === 'president' && !year)
    return answer('history', 'Qual é o ano da edição?', { status: 'clarify', state: { view } });
  const query =
    what === 'president'
      ? 'Quem foi o presidente da Fenasoja ' + year + '?'
      : what === 'foundation'
        ? 'Quando foi criada a Fenasoja?'
        : what === 'question'
          ? view.question!
          : 'Quando foi a Fenasoja ' + year + '?';
  const hit = await searchKnowledgeBase(
    (_name, args) =>
      rt.auth.rpc('fenasoja_ai_history', {
        _query: args._query,
        _year: args._edition_year,
        _context: args._context,
      }),
    query,
    rt.now,
  );
  if (hit?.type === 'clarification')
    return answer('history', hit.question, { status: 'clarify', state: { view } });
  if (
    !hit ||
    !['confirmado', 'conflito'].includes(hit.hit.status) ||
    hit.hit.kb !== 'fenasoja' ||
    (year && hit.hit.edition_year !== year)
  )
    return unavailable('history', ['history']);
  const row = hit.hit;
  const citations = kbCitations(row);
  const first = citations[0];
  if (!first) return unavailable('history');
  const note = row.status === 'conflito' ? 'As fontes divergem. ' : '';
  const concise =
    what === 'president' && row.status === 'confirmado' && row.answer.length > 170
      ? row.answer.split(/(?<=[.!?])\s/)[0]
      : row.answer;
  const text =
    note +
    concise.replaceAll('; ', '. ') +
    (what === 'foundation' ? ' A base não comprova uma data separada de constituição jurídica.' : '');
  return answer('history', text, {
    source: 'Base institucional · ' + row.kb_version,
    external: true,
    state: { view: { ...view, year: row.edition_year ?? year } },
    actions: rt.scope?.agenda ? ['today'] : [],
    card: {
      type: 'source',
      title: row.area_name,
      citation: citations
        .map((c) => c.label)
        .join(' · ')
        .slice(0, 218),
      asOf: first.date ?? row.kb_version,
      edition: row.edition_year,
    },
  });
}
