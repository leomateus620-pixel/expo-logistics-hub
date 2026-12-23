import { money, number, stamp, period, type Scope } from "../domain";
import type { HistoryList } from "./historyFile";
import { daysBetween, shiftDay } from "./series";
import { periodLabel, type Report, type WindowFilter } from "./model";

export interface Reference {
  type: "records" | "history";
  edition: number;
  scope: Scope;
}
export interface Choice {
  mode: "civil" | "relative";
  left: string;
  right: string;
  start: string;
  end: string;
  from: string;
  to: string;
}
export function windows(choice: Choice, filter: WindowFilter) {
  const { mode, left, right, start, end, from, to } = choice;
  if (mode === "civil") {
    if (from && to && from > to) return;
    return {
      a: filter,
      b: period({
        setor: filter.sector,
        de: from || undefined,
        ate: to || undefined,
      }),
      label: "Datas civis",
    };
  }
  if (
    !left ||
    !right ||
    !start ||
    !end ||
    !Number.isInteger(Number(start)) ||
    !Number.isInteger(Number(end)) ||
    +end < +start ||
    Math.max(Math.abs(+start), Math.abs(+end)) > 730
  )
    return;
  const window = (d: string) =>
    period({
      setor: filter.sector,
      de: shiftDay(d, +start),
      ate: shiftDay(d, +end),
    });
  return {
    a: window(left),
    b: window(right),
    label: [
      offset(+start) + " a " + offset(+end),
      "Aberturas em " + stamp(left) + " e " + stamp(right),
    ].join(" · "),
  };
}
export type Windows = NonNullable<ReturnType<typeof windows>>;
export function offset(k: number) {
  return "D" + (k > 0 ? "+" : "") + k;
}
export function comparableDates(x: Windows) {
  const days = (f: WindowFilter) =>
    f.from && f.to ? daysBetween(f.from, f.to) : undefined;
  return (
    (days(x.a) === days(x.b) && days(x.a) != null) ||
    (!x.a.from && !x.a.to && !x.b.from && !x.b.to)
  );
}
export type Measure = {
  key: string;
  name: string;
  unit: string;
  value: number | null;
  hint?: string;
};
const metricNames: Record<string, string> = {
  budget: "Orçamento aprovado",
  expense: "Gasto reconhecido",
  commitment: "Compromissos abertos",
  consumed: "Consumo definitivo",
  recovered: "Material recolhido",
  lost: "Material perdido",
  received: "Pedidos recebidos",
  completed: "Conclusões",
  visits: "Visitas",
  returns: "Pedidos com retorno",
  queue: "Fila no corte",
  pending: "Pendências",
  first: "Até a primeira visita · mediana",
  total: "Até a conclusão · mediana",
  works: "Obras críticas",
  progress: "Avanço físico médio",
  planned: "Quantidade prevista",
  applied: "Quantidade aplicada",
  power: "Potência declarada",
  energy: "Consumo medido",
  meters: "Medidores faltantes",
};
function measure(
  id: string,
  unit: string,
  value: number | null,
  hint?: string,
): Measure {
  return {
    key: id + "/" + unit,
    name: metricNames[id] ?? id,
    unit,
    value,
    hint,
  };
}
export function operational(v: Report) {
  const items = [
    measure("received", "un", v.received),
    measure("completed", "un", v.completed),
    measure("visits", "un", v.visits),
    measure("returns", "un", v.returns),
    measure("pending", "un", v.pending),
    measure("queue", "un", v.queue),
    measure("first", "s", v.first.median),
    measure("total", "s", v.total.median),
    measure("works", "un", v.portfolio.critical),
    measure("progress", "%", v.portfolio.progress),
  ];
  if (v.finance)
    items.push(
      measure("budget", "BRL", v.finance.approved),
      measure("expense", "BRL", v.finance.executed),
      measure("commitment", "BRL", v.finance.committed),
    );
  if (v.power) items.push(measure("meters", "un", v.power.shortage));
  if (v.declared !== undefined)
    items.push(
      measure(
        "power",
        "W",
        v.declared,
        "Potências informadas nos pontos vigentes",
      ),
    );
  if (v.measured !== undefined)
    items.push(
      measure(
        "energy",
        "kWh",
        v.measured,
        "Intervalos válidos das entradas principais",
      ),
    );
  v.paint?.forEach((x) =>
    items.push(
      measure("planned", x.unit, x.planned, "Trechos de pintura"),
      measure("applied", x.unit, x.applied, "Trechos de pintura"),
    ),
  );
  v.stock?.by_unit.forEach((x) =>
    items.push(
      measure("consumed", x.unit, x.consumed),
      measure("recovered", x.unit, x.collected),
      measure("lost", x.unit, x.lost, "Saldo no corte"),
    ),
  );
  return items;
}
export function historical(data: HistoryList) {
  return data.totals.map((t) =>
    measure(
      t.metric,
      t.unit,
      t.total,
      t.partial
        ? "Parcial · " + format(t.remaining, t.unit) + " sem detalhe"
        : t.groups + " coberturas detalhadas",
    ),
  );
}
export const format = (v: number | null, unit: string) =>
  v == null
    ? "Sem base"
    : unit === "BRL"
      ? money(v)
      : number(v, 3) + (unit === "un" ? "" : " " + unit);
export function paired(left: Measure[], right: Measure[]) {
  const first = new Map(left.map((m) => [m.key, m]));
  const second = new Map(right.map((m) => [m.key, m]));
  return [...new Set([...first.keys(), ...second.keys()])].map((k) => {
    const a = first.get(k),
      b = second.get(k),
      m = (a ?? b)!;
    return {
      ...m,
      a: a?.value ?? null,
      b: b?.value ?? null,
      hint: [...new Set([a?.hint, b?.hint].filter(Boolean))].join(" · "),
      diff:
        a?.value != null && b?.value != null
          ? Math.round((a.value - b.value) * 1e6) / 1e6
          : null,
    };
  });
}
export type Comparison = {
  rows: ReturnType<typeof paired>;
  active: number;
  source: number;
  reference: string;
  periods: Windows;
  notes: string[];
};
export function contrast(
  v: Report,
  other: Report | HistoryList,
  periods: Windows,
  active: number,
  source: number,
): Comparison {
  const imported = "totals" in other;
  const left = operational(v),
    right = imported ? historical(other) : operational(other);
  const visible = imported
    ? left.filter((a) => right.some((b) => a.key === b.key))
    : left;
  const notes = [
    periods.label,
    active + " · " + periodLabel(periods.a),
    source + " · " + periodLabel(periods.b),
  ];
  if (!comparableDates(periods))
    notes.push(
      "As janelas têm durações diferentes. Compare os totais com cautela.",
    );
  if (imported) {
    notes.push(
      "Usa apenas as coberturas vigentes da importação. A ausência de histórico não equivale a zero.",
    );
    if (other.excluded)
      notes.push(
        other.excluded +
          " coberturas excluídas por falta de detalhe para as datas escolhidas.",
      );
    if (other.totals.some((x) => x.partial))
      notes.push("Histórico parcial. Há valores sem detalhamento.");
  } else
    notes.push(
      "Cada edição considera os registros e as permissões vigentes no próprio contexto.",
    );
  return {
    active,
    source,
    periods,
    reference: imported ? "Histórico importado" : "Registros da edição",
    rows: paired(visible, right),
    notes,
  };
}
