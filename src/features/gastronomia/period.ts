import type { GastroContext } from './context';

export function localDay(now = new Date()) {
  return now.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
}
export function isEditionDay(value: string | null, year: number): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number(value.slice(0, 4)) !== year) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function readPeriod(params: URLSearchParams, context: GastroContext, today = localDay()) {
  const first = context.edition + '-01-01',
    last = context.edition + '-12-31';
  const explicit = params.get('dia');
  const day = isEditionDay(explicit, context.edition)
    ? explicit
    : context.starts_on && today < context.starts_on
      ? context.starts_on
      : context.ends_on && today > context.ends_on
        ? context.ends_on
        : isEditionDay(today, context.edition)
          ? today
          : context.starts_on || '';
  const requested = params.get('periodo');
  const mode =
    requested === 'edicao' || requested === 'intervalo' || requested === 'dia'
      ? requested
      : day
        ? 'dia'
        : 'edicao';
  const a = params.get('de'),
    b = params.get('ate');
  const from =
    mode === 'edicao' ? first : mode === 'intervalo' && isEditionDay(a, context.edition) ? a : day || first;
  const to = mode === 'edicao' ? last : mode === 'intervalo' && isEditionDay(b, context.edition) ? b : from;
  return { day, from, to, mode, valid: from <= to && (mode !== 'dia' || Boolean(day)) };
}
export const displayDay = (day: string) => day.split('-').reverse().join('/');
export function periodLabel(from: string, to: string) {
  return from === to ? displayDay(from) : displayDay(from) + ' a ' + displayDay(to);
}
export function gastroLink(menu: string, params: URLSearchParams, extra?: Record<string, string>) {
  const kept = new URLSearchParams();
  for (const key of ['dia', 'de', 'ate', 'periodo']) {
    const value = params.get(key);
    if (value) kept.set(key, value);
  }
  for (const [key, value] of Object.entries(extra ?? {})) kept.set(key, value);
  return '/comissoes/gastronomia/' + menu + (kept.size ? '?' + kept : '');
}
