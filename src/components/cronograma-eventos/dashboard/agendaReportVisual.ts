import { getEventPeriod } from "@/lib/cronograma-event-period";
import { splitEventResponsibles } from "../eventRelations";
import {
  displayText,
  reportSummary,
  type ReportFilters,
  type ReportIndex,
} from "./agendaReport";

type Row = ReportIndex["rows"][number];
type Bar = { label: string; count: number };
const compare = new Intl.Collator("pt-BR", { numeric: true }).compare;
const monthNames = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

// Calendar ordinals, not instants: the agenda stores local wall-clock minutes.
const dayNumber = (key: string) => Date.parse(key + "T00:00:00Z") / 86400000;
const keyOf = (day: number) =>
  new Date(day * 86400000).toISOString().slice(0, 10);
const shortDate = (day: number) =>
  keyOf(day).slice(5).split("-").reverse().join("/");
function minuteOfDay(value?: string) {
  const parts = /^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?$/.exec(value?.trim() ?? "");
  return parts && +parts[1] < 24 ? +parts[1] * 60 + +parts[2] : null;
}

function increment<K>(counts: Map<K, number>, key: K, amount = 1) {
  counts.set(key, (counts.get(key) ?? 0) + amount);
}

function rank(counts: Map<string, number>) {
  return [...counts]
    .map(([label, count]) => ({ label: displayText(label), count }))
    .sort((a, b) => b.count - a.count || compare(a.label, b.label));
}

// Sweep boundaries instead of expanding a multi-year event into thousands of rows.
function activity(edges: Map<number, number>) {
  let days = 0,
    previous = 0,
    active = 0;
  let peak: { date: string; count: number } | null = null;
  for (const [day, change] of [...edges].sort(([a], [b]) => a - b)) {
    if (active > 0) days += day - previous;
    active += change;
    if (active > (peak?.count ?? 0)) peak = { date: keyOf(day), count: active };
    previous = day;
  }
  return { days, peak };
}

function durations(intervals: [number, number][]) {
  const timed = intervals.length;
  if (!timed) return { timed, minutes: null, occupied: null, average: null };
  let minutes = 0,
    occupied = 0,
    last = -Infinity;
  for (const [start, end] of intervals.sort(([a], [b]) => a - b)) {
    minutes += end - start;
    occupied += Math.max(0, end - Math.max(start, last));
    last = Math.max(last, end);
  }
  return { timed, minutes, occupied, average: Math.round(minutes / timed) };
}

type Timeline = {
  unit: "hour" | "day" | "week" | "month" | "quarter" | "year" | "undated";
  bars: Bar[];
  step: number;
};
function timeline(
  dates: number[],
  hours: number[],
  from: number,
  to: number,
): Timeline {
  if (!dates.length) return { unit: "undated", bars: [], step: 1 };
  const span = to - from + 1;
  // Include empty periods between the selected bounds, with a hard limit of 14 columns.
  const series = (
    unit: Timeline["unit"],
    n: number,
    label: (i: number) => string,
    positions: number[],
    step = 1,
  ) => {
    const bars = Array.from({ length: n }, (_, i) => ({
      label: label(i),
      count: 0,
    }));
    for (const position of positions) bars[position].count++;
    return { unit, bars, step };
  };
  if (span === 1)
    return series(
      "hour",
      8,
      (i) => String(i * 3).padStart(2, "0") + "h",
      hours.map((h) => Math.floor(h / 180)),
      3,
    );
  if (span <= 98) {
    const step = span <= 14 ? 1 : 7;
    return series(
      step === 1 ? "day" : "week",
      Math.ceil(span / step),
      (i) => shortDate(from + i * step),
      dates.map((d) => Math.floor((d - from) / step)),
      step,
    );
  }
  const monthIndex = (day: number) => {
    const key = keyOf(day);
    return +key.slice(0, 4) * 12 + +key.slice(5, 7) - 1;
  };
  const start = monthIndex(from),
    end = monthIndex(to);
  if (end - start < 14) {
    const crossesYear = Math.floor(start / 12) !== Math.floor(end / 12);
    return series(
      "month",
      end - start + 1,
      (i) =>
        monthNames[(start + i) % 12] +
        (crossesYear
          ? "/" + String(Math.floor((start + i) / 12)).slice(-2)
          : ""),
      dates.map((d) => monthIndex(d) - start),
    );
  }
  const quarter = Math.floor(start / 3),
    quarters = Math.floor(end / 3) - quarter + 1;
  if (quarters <= 14)
    return series(
      "quarter",
      quarters,
      (i) =>
        1 +
        ((quarter + i) % 4) +
        "T/" +
        String(Math.floor((quarter + i) / 4)).slice(-2),
      dates.map((d) => Math.floor(monthIndex(d) / 3) - quarter),
      3,
    );
  const year = Math.floor(start / 12),
    years = Math.floor(end / 12) - year + 1;
  const step = Math.ceil(years / 14);
  return series(
    "year",
    Math.ceil(years / step),
    (i) => String(year + i * step),
    dates.map((d) =>
      Math.floor((Math.floor(monthIndex(d) / 12) - year) / step),
    ),
    step,
  );
}

type Person = { name: string; count: number; primary: number };
type Roster = Map<string, Person>;
const sortedPeople = (roster: Roster) =>
  [...roster.values()].sort(
    (a, b) => b.count - a.count || compare(a.name, b.name),
  );
const linksOf = (row: Row) => [row.event, ...row.subevents.map((s) => s.event)];

// Prefer a registered person. Only bridge a user to a person when that link
// is unambiguous within the selection. A name or relationship ID alone is not identity.
function peopleSummary(rows: Row[], months: (string | null)[]) {
  const users = new Map<string, string | null>();
  for (const row of rows)
    for (const event of linksOf(row)) {
      for (const { personId, userId } of event.responsiblesRel ?? []) {
        if (!userId || !personId) continue;
        const key = "person:" + personId;
        users.set(
          userId,
          users.has(userId) && users.get(userId) !== key ? null : key,
        );
      }
    }
  const all: Roster = new Map();
  const monthly = new Map<
    string,
    { events: number; identified: number; people: Roster }
  >();
  let identified = 0;
  rows.forEach((row, i) => {
    const month = months[i];
    const bucket = month
      ? (monthly.get(month) ?? { events: 0, identified: 0, people: new Map() })
      : null;
    if (bucket && month) {
      bucket.events++;
      monthly.set(month, bucket);
    }
    const participants = new Map<string, { name: string; primary: boolean }>();
    for (const event of linksOf(row)) {
      const keys = new Set(
        (event.responsiblesRel ?? []).map((link) =>
          link.personId ? "person:" + link.personId : link.userId,
        ),
      );
      const { responsibles } = splitEventResponsibles(event);
      responsibles.forEach((person) => {
        if (!keys.has(person.key)) return;
        // The drawer can show a first contact even when an old event has only
        // guests. A ranking requires a recorded role or the named owner.
        const co = person.hint === "Corresponsável";
        const primary =
          person.isPrimary || (!co && person.label === event.owner?.trim());
        if (!primary && !co) return;
        const key = users.get(person.key) ?? person.key;
        const name = displayText(person.label);
        if (name === "Responsável" || name === "Não informado") return;
        if (!participants.has(key) || primary)
          participants.set(key, { name, primary });
      });
    }
    if (participants.size) {
      identified++;
      if (bucket) bucket.identified++;
    }
    for (const [key, { name, primary }] of participants) {
      for (const roster of bucket ? [all, bucket.people] : [all]) {
        const person = roster.get(key) ?? { name, count: 0, primary: 0 };
        person.count++;
        if (primary) person.primary++;
        roster.set(key, person);
      }
    }
  });
  const byMonth = [...monthly]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-36)
    .map(([month, { events, identified, people }]) => {
      const ranked = sortedPeople(people);
      const winners = ranked.filter(
        (person) => person.count === ranked[0].count,
      );
      return {
        month,
        events,
        identified,
        tie: winners.length,
        leaders: winners.slice(0, 2),
      };
    });
  return {
    identified,
    distinct: all.size,
    top: sortedPeople(all).slice(
      0,
      monthly.size <= 2 ? 10 : monthly.size <= 4 ? 7 : 5,
    ),
    months: byMonth,
    monthCount: monthly.size,
  };
}

/** Shared by the live card and the PDF. No roster or label formatting here. */
export function reportActivity(rows: Row[], filters: ReportFilters) {
  const shifts = [0, 0, 0, 0, 0],
    dates: number[] = [],
    hours: number[] = [];
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  const months: (string | null)[] = [];
  const edges = new Map<number, number>(),
    intervals: [number, number][] = [];
  const from = filters.from ? dayNumber(filters.from) : -Infinity;
  const to = filters.to ? dayNumber(filters.to) : Infinity;
  let multiDay = 0;
  let min = Infinity,
    max = -Infinity;
  for (const row of rows) {
    const period = getEventPeriod(row.event);
    const start = minuteOfDay(period.startTime),
      end = minuteOfDay(period.endTime);
    shifts[start === null ? 4 : Math.floor(start / 360)]++;
    const a = period.start ? dayNumber(period.start) : NaN;
    const b = period.end ? dayNumber(period.end) : NaN;
    const first = Math.max(a, from),
      last = Math.min(b, to);
    if (!Number.isFinite(first) || !Number.isFinite(last) || first > last) {
      months.push(null);
      continue;
    }
    months.push(keyOf(first).slice(0, 7));
    if (start !== null) hours.push(start);
    dates.push(first);
    weekdays[(new Date(first * 86400000).getUTCDay() + 6) % 7]++;
    min = Math.min(first, min);
    max = Math.max(last, max);
    increment(edges, first);
    increment(edges, last + 1, -1);
    // Respect the event form's ordering rule. Never infer an overnight stay
    // or duration from a missing time or an end date alone.
    if (
      !row.event.date ||
      start === null ||
      end === null ||
      (row.event.endDate && row.event.endDate < row.event.date)
    )
      continue;
    const begin = Math.max(a * 1440 + start, from * 1440);
    const finish = Math.min(b * 1440 + end, (to + 1) * 1440);
    if (finish > begin) {
      intervals.push([begin, finish]);
      if (b > a) multiDay++;
    }
  }
  return {
    months,
    dated: dates.length,
    ...durations(intervals),
    ...activity(edges),
    shifts,
    weekdays,
    multiDay,
    timeline: timeline(
      dates,
      hours,
      filters.from ? from : min,
      filters.to ? to : max,
    ),
  };
}

/** Only the selected rows are counted. No source objects, private fields or IDs leave this function. */
export function visualReport(
  index: ReportIndex,
  rows: Row[],
  filters: ReportFilters,
) {
  const commissions = new Map<string, number>(),
    locations = new Map<string, number>();
  const groups = new Map<string, string>();
  const places = new Map(
    index.locations.map((option) => [option.key, option.label]),
  );
  for (const option of index.commissions)
    for (const key of option.keys) groups.set(key, option.label);
  let joint = 0,
    noLocation = 0,
    noCommission = 0;
  for (const row of rows) {
    const areas = new Set(
      row.areas
        .filter((area) => area.key !== "none")
        .map((area) => groups.get(area.key) ?? area.label),
    );
    if (!areas.size) noCommission++;
    if (areas.size > 1) joint++;
    for (const area of areas) increment(commissions, area);
    if (row.location.key === "none") noLocation++;
    else
      increment(locations, places.get(row.location.key) ?? row.location.label);
  }
  const { months, ...stats } = reportActivity(rows, filters);
  return {
    kind: "visual" as const,
    summary: reportSummary(index, filters),
    count: rows.length,
    ...stats,
    joint,
    noLocation,
    noCommission,
    locations: rank(locations),
    commissions: rank(commissions),
    people: peopleSummary(rows, months),
  };
}
export type VisualReport = ReturnType<typeof visualReport>;
