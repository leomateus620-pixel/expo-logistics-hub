import { z } from 'zod';
import { type Item, eventSchema } from './contract.ts';
import { Failure, type WindowQuery } from './domain.ts';
import { add, fold } from './language.ts';

// Civil dates come from the server's São Paulo clock. Never add weeks to a browser timestamp.
export function weekStart(raw: string, today: string) {
  const s = fold(raw);
  if (!/\bsemana\b/.test(s)) return;
  const monday = add(today, -((new Date(today + 'T12:00Z').getUTCDay() + 6) % 7));
  if (/\b(proxima semana|semana (?:que (?:vem|entra)|seguinte|proxima|vindoura))\b/.test(s))
    return add(monday, 7);
  if (/\b(semana (?:passada|anterior)|ultima semana)\b/.test(s)) return add(monday, -7);
  if (/\b(esta semana|essa semana|nesta semana|nessa semana|semana atual)\b/.test(s)) return monday;
}

const month = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long' });
export const weekday = (day: string) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long' }).format(new Date(day + 'T12:00Z'));
export function weekLabel(from: string, until: string, today: string) {
  const end = add(until, -1);
  const years = end.slice(0, 4) !== from.slice(0, 4);
  const part = (d: string, full: boolean, year: boolean) =>
    Number(d.slice(-2)) +
    (full ? ' de ' + month.format(new Date(d + 'T12:00Z')) : '') +
    (year ? ' de ' + d.slice(0, 4) : '');
  return (
    part(from, from.slice(0, 7) !== end.slice(0, 7), years) +
    ' a ' +
    part(end, true, years || end.slice(0, 4) !== today.slice(0, 4))
  );
}

// Only the fields needed for the weekly timeline leave the table. Participants,
// contacts, creator identity, descriptions and imported source keys stay out.
const raw = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  location: z.string().nullable(),
  status: z.string(),
  start_date: z.string().date(),
  end_date: z.string().date().nullable(),
  start_time: z.string().nullable(),
  end_time: z.string().nullable(),
  event_time: z.string().nullable(),
});
export const weekColumns = 'id,title,status,location,start_date,end_date,start_time,end_time,event_time';
export const weekLimit = 500;
export function projectWeek(data: unknown, q: WindowQuery) {
  const { count, rows } = z
    .object({ count: z.number().int().nonnegative(), rows: z.array(raw).max(weekLimit) })
    .parse(data);
  if (count !== rows.length || new Set(rows.map((r) => r.id)).size !== count)
    throw new Failure('unavailable');
  const matches: Item[] = [];
  for (const e of rows) {
    if (['cancelado', 'cancelled', 'canceled', 'adiado', 'postponed'].includes(fold(e.status))) continue;
    const start = e.start_time?.slice(0, 5) ?? null,
      end = e.end_time?.slice(0, 5) ?? null;
    const date = e.start_date;
    let last = e.end_date ?? date;
    if (last === date && start && end && end < start) last = add(last, 1);
    // A commitment ending at midnight on Monday does not occupy Monday.
    const since = date + 'T' + (start ?? '00:00'),
      until = last + 'T' + (end ?? '24:00');
    if (since >= q.until + 'T00:00' || until <= q.from + 'T00:00') continue;
    if (
      q.period !== 'day' &&
      !Array.from({ length: 7 }, (_, i) => add(q.from, i)).some(
        (day) =>
          since < day + (q.period === 'morning' ? 'T12:00' : 'T24:00') &&
          until > day + (q.period === 'morning' ? 'T00:00' : 'T12:00'),
      )
    )
      continue;
    matches.push(
      eventSchema.parse({
        id: e.id,
        title: e.title.slice(0, 180),
        status: e.status,
        date,
        endDate: last,
        start,
        end,
        timeLabel: e.event_time?.slice(0, 60) ?? null,
        place: e.location?.slice(0, 150) ?? null,
        people: [],
        description: null,
        subevents: [],
      }),
    );
  }
  return { total: matches.length, rows: matches.slice(0, 64) };
}
