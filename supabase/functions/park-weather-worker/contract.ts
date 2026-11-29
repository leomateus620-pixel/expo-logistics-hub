export const HOUR = 3_600_000;
export const PARK = { lat: -27.845, lon: -54.4789 };
export const STATION = { id: 'A810', name: 'Santa Rosa', lat: -27.84805555, lon: -54.45222222 };
export const zone = 'America/Sao_Paulo';
export interface Hour {
  start: number;
  mm: number | null;
  chance: number | null;
  temp: number | null;
  feels: number | null;
  humidity: number | null;
  wind: number | null;
  gust: number | null;
  symbol: string | null;
}
export interface Run {
  capturedAt: string;
  sourceTime: string;
  source: 'MET Norway';
  model: 'ECMWF';
  hours: Hour[];
}
export interface Reading {
  endedAt: string;
  mm: number | null;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function bounded(v: unknown, min: number, max: number) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}
export function forecast(raw: unknown, now: number): Run {
  const geo = record(record(raw).geometry).coordinates;
  if (
    !Array.isArray(geo) ||
    Math.abs(Number(geo[0]) - PARK.lon) > 0.001 ||
    Math.abs(Number(geo[1]) - PARK.lat) > 0.001 ||
    !geo.slice(0, 2).every(Number.isFinite) ||
    geo.length < 2
  )
    throw Error('point');
  const props = record(record(raw).properties),
    meta = record(props.meta),
    units = record(meta.units);
  const updated = Date.parse(String(meta.updated_at));
  if (
    !Number.isFinite(updated) ||
    updated > now + 300000 ||
    updated < now - 24 * HOUR ||
    !Array.isArray(props.timeseries)
  )
    throw Error('forecast_time');
  const hours = new Map<number, Hour>();
  for (const row of props.timeseries) {
    const start = Date.parse(String(record(row).time));
    if (
      !Number.isFinite(start) ||
      start % HOUR ||
      start < Math.floor(now / HOUR) * HOUR ||
      start >= now + 48 * HOUR ||
      hours.has(start)
    )
      continue;
    const data = record(record(row).data),
      instant = record(record(data.instant).details);
    const next = record(data.next_1_hours),
      interval = record(next.details);
    const read = (r: Record<string, unknown>, k: string, unit: string, min: number, max: number) =>
      units[k] === unit ? bounded(r[k], min, max) : null;
    const symbol = record(next.summary).symbol_code;
    hours.set(start, {
      start,
      temp: read(instant, 'air_temperature', 'celsius', -90, 65),
      feels: read(instant, 'apparent_air_temperature', 'celsius', -100, 85),
      humidity: read(instant, 'relative_humidity', '%', 0, 100),
      wind: read(instant, 'wind_speed', 'm/s', 0, 150),
      gust: read(instant, 'wind_speed_of_gust', 'm/s', 0, 150),
      mm: read(interval, 'precipitation_amount', 'mm', 0, 2000),
      chance: read(interval, 'probability_of_precipitation', '%', 0, 100),
      symbol: typeof symbol === 'string' && /^[a-z_]{1,64}$/.test(symbol) ? symbol : null,
    });
  }
  if (![...hours.values()].some((h) => h.temp !== null || h.mm !== null)) throw Error('no_hours');
  return {
    source: 'MET Norway',
    model: 'ECMWF',
    sourceTime: new Date(updated).toISOString(),
    capturedAt: new Date(now).toISOString(),
    hours: [...hours.values()].sort((a, b) => a.start - b.start),
  };
}
export function observations(raw: unknown, now: number): Reading[] {
  if (!Array.isArray(raw)) throw Error('station_format');
  const values = new Map<string, Reading>();
  for (const row of raw) {
    const r = record(row);
    if (
      r.CD_ESTACAO !== STATION.id ||
      !/^\d{4}-\d{2}-\d{2}$/.test(String(r.DT_MEDICAO)) ||
      !/^([01]\d|2[0-3])00$/.test(String(r.HR_MEDICAO))
    )
      continue;
    const stamp = Date.parse(r.DT_MEDICAO + 'T' + String(r.HR_MEDICAO).slice(0, 2) + ':00:00Z');
    if (!Number.isFinite(stamp) || stamp > now || stamp < now - 9 * 24 * HOUR) continue;
    const endedAt = new Date(stamp).toISOString();
    const input = r.CHUVA;
    const mm = bounded(
      typeof input === 'string' && /^\d+(\.\d+)?$/.test(input.trim()) ? Number(input) : input,
      0,
      2000,
    );
    if (!values.has(endedAt) || mm !== null) values.set(endedAt, { endedAt, mm });
  }
  return [...values.values()].sort((a, b) => a.endedAt.localeCompare(b.endedAt));
}
