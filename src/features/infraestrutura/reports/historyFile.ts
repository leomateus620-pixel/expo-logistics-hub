import { money, number, type Option, type Page } from "../domain";

export const levels = {
  aggregate: "Total agregado",
  partial: "Detalhe parcial",
  detail: "Detalhe integral",
};
export const labels = {
  active: "Vigente",
  superseded: "Substituído",
  reversed: "Revertido",
};
export const printValue = (value: number | null | undefined, unit: string) =>
  value == null
    ? "Sem total"
    : unit === "BRL"
      ? money(value)
      : number(value, 3) + " " + unit;
export interface Dictionary {
  columns: {
    key: string;
    label: string;
    required: boolean;
    description: string;
  }[];
  metrics: (Option & { unit?: string; digits: number })[];
  disciplines: Option[];
  suppliers: Option[];
  max_rows: number;
}
export interface HistoryRow {
  row?: number;
  line_no?: number;
  reference: string;
  label: string;
  date?: string;
  value: number;
  discipline?: string;
  supplier?: string;
  discipline_id?: string;
  supplier_id?: string;
  aggregate?: boolean;
  batch_id?: string;
}
export interface HistorySummary {
  count: number;
  subtotal: number;
  total: number;
  remaining: number;
}
export interface HistoryEntry extends HistorySummary {
  id: string;
  version: number;
  edition: number;
  metric: string;
  unit: string;
  coverage: string;
  start_on: string;
  end_on: string;
  granularity: keyof typeof levels;
  source: string;
  source_key: string;
  file_id: string;
  previous_id?: string;
  state: keyof typeof labels;
  author: string;
  at: string;
  reason?: string;
  reversed_at?: string;
  reversal_reason?: string;
}
export interface HistoryList extends Page<HistoryEntry> {
  totals: {
    edition: number;
    metric: string;
    unit: string;
    total: number;
    groups: number;
    remaining: number;
    partial: boolean;
  }[];
  excluded: number;
}
export interface HistoryBatch extends HistoryEntry {
  rows: HistoryRow[];
  effective: HistoryRow[];
  history: HistoryEntry[];
}
export interface Pending {
  kind: "discipline" | "supplier";
  source: string;
}
export interface Checked extends HistorySummary {
  valid: boolean;
  digest: string;
  unit: string;
  errors: { row: number; field: string; message: string }[];
  rows: HistoryRow[];
  pending: Pending[];
  previous?: Pick<
    HistoryEntry,
    "id" | "version" | "total" | "remaining" | "granularity"
  >;
  duplicate_id?: string;
}
export const mappingName = (x: Pending) => JSON.stringify([x.kind, x.source]);
export const metricLabel = (dictionary: Dictionary, metric: string) =>
  dictionary.metrics.find((m) => m.id === metric)?.label ?? metric;

// Delimiter and column keys come from the template. Quantities remain strings
// until server validation, preserving number precision and leading zeros.
export function parseHistory(
  text: string,
  model: Pick<Dictionary, "columns" | "max_rows">,
) {
  const lines: string[][] = [];
  let cells: string[] = [],
    value = "",
    quoted = false,
    ended = false;
  const content = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (content.includes("\0")) throw Error("Use um CSV em UTF-8.");
  function cell() {
    cells.push(value.trim());
    value = "";
    ended = false;
  }
  function row() {
    cell();
    lines.push(cells);
    cells = [];
    if (lines.length > model.max_rows + 1)
      throw Error(
        "Divida a planilha em lotes de até " + model.max_rows + " linhas.",
      );
  }
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (quoted) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          ended = true;
        }
      } else value += ch;
    } else if (ch === ";") cell();
    else if (ch === "\n") row();
    else if (ch === '"' && value === "" && !ended) quoted = true;
    else if (ch === '"' || (ended && !/\s/.test(ch)))
      throw Error(
        "Linha " + (lines.length + 1) + " · Confira as aspas do campo.",
      );
    else value += ch;
  }
  if (quoted)
    throw Error(
      "Linha " + (lines.length + 1) + " · Campo entre aspas sem fechamento.",
    );
  if (cells.length || value || ended) row();
  const [headers, ...items] = lines;
  if (
    !headers ||
    headers.length !== model.columns.length ||
    !model.columns.every((c, i) => headers[i] === c.key)
  )
    throw Error(
      "Confira o cabeçalho. Use o modelo CSV separado por ponto e vírgula.",
    );
  if (!items.length) throw Error("O arquivo contém apenas o cabeçalho.");
  return items.map((values, i) => {
    if (values.length !== headers.length)
      throw Error(
        "Linha " + (i + 2) + " · São esperadas " + headers.length + " colunas.",
      );
    return Object.fromEntries(
      headers.map((name, k) => [name, values[k]]).filter(([, v]) => v !== ""),
    );
  });
}
