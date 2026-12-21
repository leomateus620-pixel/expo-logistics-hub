import { getEventPeriod } from "@/lib/cronograma-event-period";
import type { ReportFilters, ReportIndex } from "./agendaReport";

export type ReportRange = Pick<ReportFilters, "from" | "to">;

const months = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];
const monthNumber = (date: string) =>
  Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
const monthKey = (month: number) =>
  String(Math.floor(month / 12)).padStart(4, "0") +
  "-" +
  String((month % 12) + 1).padStart(2, "0");
const pad = (day: number) => String(day).padStart(2, "0");

// Each shortcut counts the events that actually overlap its dates. A meeting
// spanning a boundary is selectable on either side, as with manual dates.
export function reportPeriods(rows: ReportIndex["rows"], filter: ReportRange) {
  let from = "",
    to = "";
  const intervals: ReportRange[] = [];
  for (const { event } of rows) {
    const { start, end } = getEventPeriod(event);
    if (!start || !end) continue;
    const a = start < filter.from ? filter.from : start;
    const b = filter.to && end > filter.to ? filter.to : end;
    if (a > b) continue;
    intervals.push({ from: a, to: b });
    if (!from || a < from) from = a;
    if (b > to) to = b;
  }
  if (!from || from === to) return null;
  const bars: (ReportRange & { label: string; count: number })[] = [];
  function range(start: string, end: string, label: string) {
    const from = start < filter.from ? filter.from : start;
    const to = filter.to && end > filter.to ? filter.to : end;
    bars.push({
      from,
      to,
      label,
      count: intervals.filter((row) => row.from <= to && row.to >= from).length,
    });
  }
  const first = monthNumber(from),
    last = monthNumber(to);
  if (first === last) {
    const a = Number(from.slice(-2)),
      b = Number(to.slice(-2));
    const size = b - a < 6 ? 1 : 7;
    const prefix = from.slice(0, 8);
    for (let day = a; day <= b; day += size) {
      const end = Math.min(day + size - 1, b);
      range(
        prefix + pad(day),
        prefix + pad(end),
        day === end ? pad(day) : pad(day) + "–" + pad(end),
      );
    }
    return {
      unit: "data",
      context: months[first % 12] + "/" + from.slice(0, 4),
      bars,
    };
  }
  const size =
    [1, 3, 6, 12].find(
      (s) => Math.floor(last / s) - Math.floor(first / s) < 6,
    ) ??
    12 * Math.ceil((Math.floor(last / 12) - Math.floor(first / 12) + 1) / 5);
  const sameYear = Math.floor(first / 12) === Math.floor(last / 12);
  for (let month = first - (first % size); month <= last; month += size) {
    const year = Math.floor(month / 12);
    const label =
      size === 1
        ? months[month % 12]
        : size === 3
          ? 1 + (month % 12) / 3 + "ºT"
          : size === 6
            ? 1 + (month % 12) / 6 + "ºS"
            : String(year);
    const endMonth = Math.min(month + size - 1, 119999);
    const endDay = new Date(
      Date.UTC(Math.floor(endMonth / 12), (endMonth % 12) + 1, 0),
    ).getUTCDate();
    range(
      monthKey(month) + "-01",
      monthKey(endMonth) + "-" + pad(endDay),
      size > 12
        ? year + "–" + String(Math.floor(endMonth / 12)).slice(-2)
        : !sameYear && size < 12
          ? label + "/" + String(year).slice(-2)
          : label,
    );
  }
  return {
    unit:
      size === 1
        ? "mês"
        : size === 3
          ? "trimestre"
          : size === 6
            ? "semestre"
            : size === 12
              ? "ano"
              : "período",
    context: sameYear ? from.slice(0, 4) : "",
    bars,
  };
}
