import type { Hour, Reading, Run } from '../../../../supabase/functions/park-weather-worker/contract';
export type { Hour, Reading, Run };
export const HOUR = 3600000;
const formatter = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', ...opts });
const hh = formatter({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dd = formatter({ day: '2-digit', month: '2-digit' });
export const clock = (ms: number) => hh.format(ms);
export const date = (ms: number) => dd.format(ms);
export const stamp = (s: string) => date(Date.parse(s)) + ' às ' + clock(Date.parse(s));
export const display = (n: number | null | undefined, unit: string) =>
  n == null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + unit;
export type Bar = { start: number; mm: number | null; chance?: number | null };
export function windowHours(rows: Bar[], start: number, count: number): Bar[] {
  const byStart = new Map(rows.map((r) => [r.start, r]));
  return Array.from(
    { length: count },
    (_, i) => byStart.get(start + i * HOUR) ?? { start: start + i * HOUR, mm: null },
  );
}
export function total(rows: Bar[]) {
  if (!rows.length || rows.some((h) => h.mm === null)) return null;
  return rows.reduce((s, h) => s + (h.mm as number), 0);
}
export function measuredDays(rows: Reading[], now: number) {
  const bars = rows
    .filter((r) => Date.parse(r.endedAt) <= now)
    .map((r) => ({ start: Date.parse(r.endedAt) - HOUR, mm: r.mm }));
  let midnight = Math.floor(now / HOUR) * HOUR;
  while (date(midnight - HOUR) === date(now)) midnight -= HOUR;
  return Array.from({ length: 7 }, (_, i) => {
    const start = midnight - (6 - i) * 24 * HOUR,
      hours = windowHours(bars, start, 24);
    return { start, hours, mm: total(hours), coverage: hours.filter((h) => h.mm !== null).length };
  });
}
