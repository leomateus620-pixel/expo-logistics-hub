import { localDay, type Slot, type Report, type WindowFilter } from "./model";
import { time } from "../domain";
const dayMs = 86400000;
export const shiftDay = (day: string, n: number) =>
  new Date(Date.parse(day + "T12:00:00Z") + n * dayMs)
    .toISOString()
    .slice(0, 10);
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / dayMs);
export const hourKey = (at: string) =>
  localDay(at) + "T" + time(at).slice(0, 2);
export function cutoff(f: WindowFilter, at: string) {
  return f.to && Date.parse(f.to) < Date.parse(at) ? f.to : at;
}
export interface Level extends Slot {
  start: number;
  end: number;
}
export function ledger(v: Pick<Report, "hours" | "initial_queue">) {
  let balance = v.initial_queue;
  return v.hours.map((x) => {
    const start = balance;
    balance += x.change;
    return { ...x, hour: x.hour.slice(0, 13), start, end: balance };
  });
}
export function timeline(
  v: Pick<Report, "initial_queue" | "hours" | "queue">,
  f: WindowFilter,
  at: string,
) {
  const rows = ledger(v);
  const until = hourKey(new Date(Date.parse(cutoff(f, at)) - 1).toISOString());
  const from = f.from ? hourKey(f.from) : (rows[0]?.hour ?? until);
  // Include quiet hours up to the cutoff for any queue that remains open.
  const last = f.to || v.queue ? until : (rows.at(-1)?.hour ?? until);
  const earliest = from.slice(0, 10),
    latest = last.slice(0, 10);
  const peak = rows.reduce<Level | undefined>(
    (best, x) => (!best || x.peak > best.peak ? x : best),
    undefined,
  );
  function window(start: string, days: number) {
    const hours: (Level | null)[][] = [];
    const before = start + "T00";
    let balance = v.initial_queue,
      index = 0;
    while (index < rows.length && rows[index].hour < before)
      balance = rows[index++].end;
    for (let k = 0; k < days; k++) {
      const day = shiftDay(start, k);
      hours.push(
        Array.from({ length: 24 }, (_, i) => {
          const hour = day + "T" + String(i).padStart(2, "0");
          if (hour > until || (f.from && hour < from)) return null;
          const row = rows[index];
          if (row?.hour === hour) {
            balance = row.end;
            index++;
            return row;
          }
          return {
            hour,
            peak: balance,
            arrivals: 0,
            visits: 0,
            completions: 0,
            change: 0,
            start: balance,
            end: balance,
          };
        }),
      );
    }
    return hours;
  }
  return { earliest, latest, peak, until, window };
}
export interface Plan {
  demand: string;
  minutes: string;
  length: string;
  utilization: string;
  crews: string;
}
export function initialPlan(v: Report): Plan {
  const median = v.service.median;
  return {
    demand: String(v.queue),
    minutes:
      median != null && median > 0 ? String(Math.ceil(median / 6) / 10) : "",
    length: "4",
    utilization: "75",
    crews: "",
  };
}
export function simulate(p: Plan) {
  const demand = Number(p.demand),
    minutes = Number(p.minutes),
    length = Number(p.length),
    use = Number(p.utilization),
    crews = Number(p.crews);
  if (
    ![demand, minutes, length, use, crews].every(Number.isFinite) ||
    !Number.isInteger(demand) ||
    demand <= 0 ||
    demand > 1000000 ||
    minutes <= 0 ||
    minutes > 1440 ||
    length <= 0 ||
    length > 24 ||
    use <= 0 ||
    use > 100 ||
    crews < 0 ||
    crews > 10000 ||
    !Number.isInteger(crews)
  )
    return;
  const effective = (length * 60 * use) / 100;
  const capacity = Math.floor(effective / minutes);
  if (!capacity) return { capacity: 0 };
  const needed = Math.ceil(demand / capacity);
  return {
    capacity,
    needed,
    more: p.crews.trim() ? Math.max(0, needed - crews) : undefined,
  };
}
