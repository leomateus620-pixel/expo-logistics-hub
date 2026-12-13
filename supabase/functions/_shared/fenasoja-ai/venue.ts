import { z } from 'zod';
import { dateLabel } from './contract.ts';
import { answer, choices, denied, unavailable, type Result, type Runtime, type Venue } from './domain.ts';
import { fold, parseTimes, resolveDay, speakTime } from './language.ts';

const slot = z.object({
  from: z.string(),
  to: z.string(),
  free: z.boolean(),
  pending: z.boolean().optional(),
});
const slots = z.object({
  intervals: z.array(slot),
  date: z.string().optional(),
  endDate: z.string().optional(),
  setup: z.number().int().nonnegative().optional(),
  teardown: z.number().int().nonnegative().optional(),
});

export function venueQuery(rt: Runtime, s: string): Venue {
  const previous = rt.previous.state.view;
  const old = previous?.kind === 'venue' ? previous.query : undefined;
  const day = resolveDay(s, rt.today);
  const space =
    s.includes('arena') && s.includes('restaurante')
      ? undefined
      : s.includes('arena')
        ? 'arena'
        : s.includes('restaurante')
          ? 'restaurante'
          : old?.space;
  const kind = /proxim[ao].*reserva|reserva confirmada/.test(s)
    ? 'next'
    : /montagem/.test(s)
      ? 'setup'
      : /\blivre|disponiv|ocupad/.test(s)
        ? 'availability'
        : (old?.kind ?? 'availability');
  const times = parseTimes(
    s,
    old ?? {},
    old?.ambiguous ? 'period' : old?.start && !old.end ? 'end' : undefined,
  );
  const window =
    kind === 'setup' && s.includes('antes do almoco')
      ? { start: '00:00', end: '12:00' }
      : kind === 'setup' && s.includes('depois do almoco')
        ? { start: '12:00', end: '23:59' }
        : {};
  return {
    kind,
    space,
    date: day ?? old?.date ?? (kind !== 'availability' ? rt.today : undefined),
    start: times.invalid ? undefined : (window.start ?? times.start ?? old?.start),
    end: times.invalid ? undefined : (window.end ?? times.end ?? old?.end),
    ambiguous: times.ambiguous || (!!old?.ambiguous && !times.start),
  };
}
export async function readVenue(rt: Runtime, q: Venue, open: boolean): Promise<Result> {
  if (!rt.org || !rt.scope?.venue) return denied(rt);
  const source = 'Agenda Restaurante e Arena';
  const state = { view: { kind: 'venue' as const, query: q } };
  if (open)
    return answer('venue', 'Abrindo Restaurante e Arena.', { source, destination: { kind: 'venue' } });
  if (!q.space)
    return choices(
      'venue',
      'Tu quer consultar o Restaurante ou a Arena?',
      [
        { label: 'Restaurante', view: { kind: 'venue', query: { ...q, space: 'restaurante' } } },
        { label: 'Arena', view: { kind: 'venue', query: { ...q, space: 'arena' } } },
      ],
      state,
    );
  const ask = (text: string) =>
    answer('venue', text, { source, state, status: 'clarify', actions: ['open'], external: true });
  if (!q.date) return ask('Pra qual dia?');
  if (q.kind === 'availability') {
    if (q.ambiguous) return ask('De manhã, de tarde ou de noite?');
    if (!q.start) return ask('A partir de que horas?');
    if (!q.end || q.end <= q.start) return ask('Até que horas, no mesmo dia?');
  }
  const data = slots.parse(
    await rt.auth.rpc('fenasoja_ai_venue', {
      _org: rt.org,
      _space: q.space,
      _day: q.date,
      _start: q.start ?? null,
      _end: q.end ?? null,
      _kind: q.kind,
    }),
  );
  const label = q.space === 'arena' ? 'Arena' : 'Restaurante';
  const title = label + ' · ' + dateLabel(data.date ?? q.date);
  const main = data.intervals[0];
  if (!main)
    return q.kind === 'availability'
      ? unavailable('venue', ['open'], state)
      : answer(
          'venue',
          'Não encontrei ' +
            (q.kind === 'next' ? 'reserva confirmada' : 'montagem') +
            ' visível ' +
            (q.space === 'arena' ? 'na Arena' : 'no Restaurante') +
            ' nesse período.',
          { source, state, actions: ['open'], status: 'empty' },
        );
  const hours = 'das ' + speakTime(main.from) + ' às ' + speakTime(main.to);
  let text: string;
  if (q.kind === 'availability') {
    const subject = q.space === 'arena' ? 'A Arena' : 'O Restaurante';
    text = !main.free
      ? subject + ' tem conflito ' + hours + '.'
      : main.pending
        ? 'Há pedido pendente ' + hours + ', sem bloqueio confirmado.'
        : 'Não encontrei bloqueio ' + hours + (q.space === 'arena' ? ' na Arena.' : ' no Restaurante.');
    text +=
      ' A consulta inclui ' + data.setup + ' min de montagem e ' + data.teardown + ' min de desmontagem.';
  } else {
    text =
      (q.kind === 'next' ? 'A próxima reserva confirmada' : 'A montagem') +
      ' é ' +
      dateLabel(data.date!) +
      ', ' +
      hours +
      (data.endDate !== data.date ? ', com fim em ' + dateLabel(data.endDate!) : '') +
      '.';
  }
  const alternatives = data.intervals
    .slice(1)
    .filter((x) => x.free && !x.pending)
    .slice(0, 3);
  return answer('venue', text, {
    source,
    state,
    actions: ['open'],
    card: { type: 'venue', title, from: main.from, to: main.to, intervals: [main, ...alternatives] },
  });
}
