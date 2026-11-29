import type { CommercialStatus, Coordinate } from '../types';
import { COMMERCIAL_MAP_SEGMENT_IDS, getCommercialMapSegment } from '../data/commercialMapSegments';

export const TIMELINE_PROJECT = '0538d132-34dd-4347-a33c-526edac7339c';
export type Sector = (typeof COMMERCIAL_MAP_SEGMENT_IDS)['automotive' | 'industry' | 'exporural'];
export const sectorName = (s: Sector) => getCommercialMapSegment(s)!.name;
export type Stock = CommercialStatus | 'UNKNOWN';
interface Lot {
  id: string;
  sector: Sector;
  born: string;
  retired: string | null;
  current: CommercialStatus | null;
  conflict: boolean | null;
}
export interface Shape {
  lot: string;
  since: string;
  until: string | null;
  rings: Coordinate[][];
  height: number;
}
type Kind = 'open' | 'registered' | 'legacy' | 'signed' | 'completed' | 'revision' | 'cancelled';
export interface Movement {
  lot: string;
  order: string;
  company: string | null;
  name: string | null;
  kind: Kind;
  at: string;
}
export interface TimelineData {
  asOf: string;
  firstAt: string | null;
  undatedSales: number;
  unverifiedCompletions: number;
  lots: Lot[];
  states: { lot: string; at: string; status: Stock }[];
  events: Movement[];
  shapes: Shape[];
}
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export const civilDay = (instant: string) => dayFormat.format(new Date(instant));
const DAY = 86400000;
const ordinal = (day: string) => Date.parse(day + 'T00:00:00Z') / DAY;
const dateOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const formatDay = (day: string, short = false) =>
  new Date(day + 'T12:00:00Z').toLocaleDateString(
    'pt-BR',
    short
      ? { day: 'numeric', month: 'short', timeZone: 'UTC' }
      : { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
  );

function append<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
function summarize(events: Movement[], sectors: Map<string, Sector>) {
  const groups = new Map<string, Movement[]>();
  for (const e of events) append(groups, e.company ?? 'unknown:' + e.order, e);
  const distinct = (rows: Movement[], kind: Kind, field: 'order' | 'lot') =>
    new Set(rows.filter((e) => e.kind === kind).map((e) => e[field])).size;
  const cards = Array.from(groups, ([id, rows]) => ({
    id,
    name: rows.find((e) => e.name)?.name ?? 'Empresa não identificada',
    sectors: [...new Set(rows.map((e) => sectors.get(e.lot)!))],
    // A milestone covers the whole original order, including lots signed on an earlier day.
    lots: [...new Set(rows.map((e) => e.lot))],
    orders: new Set(rows.map((e) => e.order)).size,
    kinds: new Set(rows.map((e) => e.kind)),
    completed: distinct(rows, 'completed', 'order'),
  })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id));
  return {
    cards,
    completed: distinct(events, 'completed', 'order'),
    covered: distinct(events, 'completed', 'lot'),
    opened: distinct(events, 'open', 'order'),
    signed: distinct(events, 'signed', 'lot'),
  };
}

export function indexTimeline(data: TimelineData) {
  const today = ordinal(civilDay(data.asOf));
  const start = data.firstAt ? ordinal(civilDay(data.firstAt)) - 1 : today;
  const offset = (at: string) => ordinal(civilDay(at)) - start;
  const states = new Map<string, { day: number; status: Stock }[]>();
  const movements = new Map<number, Movement[]>();
  const activity = new Map<number, Set<string>>();
  const mark = (day: number, lot: string) => {
    if (!activity.has(day)) activity.set(day, new Set());
    activity.get(day)!.add(lot);
  };
  // The RPC orders instants in PostgreSQL, retaining microsecond precision.
  for (const s of data.states) {
    const day = offset(s.at);
    append(states, s.lot, { day, status: s.status });
    mark(day, s.lot);
  }
  for (const e of data.events) {
    const day = offset(e.at);
    append(movements, day, e);
    if (e.kind !== 'completed') mark(day, e.lot);
    else if (!activity.has(day)) activity.set(day, new Set());
  }
  const shapes = new Map<string, { from: number; to: number; shape: Shape }[]>();
  for (const shape of data.shapes)
    append(shapes, shape.lot, {
      from: offset(shape.since),
      to: shape.until ? offset(shape.until) : Infinity,
      shape,
    });
  const lots = data.lots.map((lot) => ({
    ...lot,
    from: offset(lot.born),
    to: lot.retired ? offset(lot.retired) : Infinity,
  }));
  const sectors = new Map(lots.map((lot) => [lot.id, lot.sector]));
  const summary = new Map([...movements].map(([day, events]) => [day, summarize(events, sectors)]));
  const empty = summarize([], sectors);
  const last = today - start;
  return {
    last,
    data,
    dayLabel: (day: number) => dateOf(start + day),
    summary,
    activity,
    frame(day: number) {
      const present = day === last;
      const polygons: { shape: Shape; status: Stock; sector: Sector }[] = [];
      let unknown = 0,
        missingShapes = 0,
        conflicts = 0,
        unmatched = 0,
        sold = 0;
      for (const lot of lots) {
        if (day < lot.from || day >= lot.to || (present && !lot.current)) continue;
        const trail = states.get(lot.id);
        let historical: Stock = 'UNKNOWN';
        for (let i = (trail?.length ?? 0) - 1; i >= 0; i--) {
          if (trail[i].day <= day) {
            historical = trail[i].status;
            break;
          }
        }
        const status = present ? lot.current! : historical;
        if (present && (lot.conflict || (historical !== 'UNKNOWN' && historical !== status))) conflicts++;
        if (present && historical === 'UNKNOWN') unmatched++;
        if (status === 'UNKNOWN') unknown++;
        if (status === 'SOLD') sold++;
        const valid = shapes.get(lot.id)?.filter((s) => s.from <= day && day < s.to);
        if (valid?.length === 1) polygons.push({ shape: valid[0].shape, status, sector: lot.sector });
        else missingShapes++;
      }
      return {
        day,
        date: dateOf(start + day),
        polygons,
        unknown,
        missingShapes,
        conflicts,
        unmatched,
        sold,
        changed: activity.get(day) ?? new Set<string>(),
        ...(summary.get(day) ?? empty),
      };
    },
  };
}
export type ReplayIndex = ReturnType<typeof indexTimeline>;
export type ReplayFrame = ReturnType<ReplayIndex['frame']>;
