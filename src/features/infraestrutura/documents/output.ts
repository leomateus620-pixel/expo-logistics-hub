export type Cell = string | number | null | undefined;
export type Contour = {
  points: [number, number][];
  role:
    | "outline"
    | "hole"
    | "distribution"
    | "hydrant_supply"
    | "sewage"
    | "irrigation"
    | "well";
};
export type DocumentKind =
  "power" | "notice" | "quote" | "loan" | "return" | "report";
export interface Fact {
  label: string;
  value: string;
  span?: number;
}
export interface Highlight {
  label: string;
  value: string;
  detail?: string;
  unit?: string;
  secondary?: Fact[];
}
export interface Section {
  title: string;
  text?: string;
  columns?: string[];
  rows?: Cell[][];
  diagram?: Contour[];
  image?: string;
  caption?: string;
  facts?: Fact[];
  style?: "note" | "alert" | "accepted" | "signatures" | "terms" | "caption";
  widths?: number[];
  numeric?: number[];
  emphasize?: number[];
  weights?: number[];
  total?: Cell[];
  bars?: { name: string; value: number; display: string }[];
}
export interface DocumentData {
  title: string;
  edition: number;
  subtitle: string;
  at: string;
  classification?: string;
  kind?: DocumentKind;
  ref?: string;
  highlight?: Highlight;
  facts?: Fact[];
  location?: string;
  state?: string;
  version?: string;
  sections: Section[];
}
export function safeCell(value: Cell) {
  if (typeof value === "number" && Number.isFinite(value))
    return String(value).replace(".", ",");
  const raw = String(value ?? "").replaceAll("\0", "");
  // A quoted CSV field can still be interpreted as a formula by Excel.
  const safe = /^[\s\u200B-\u200F\uFEFF]*[=+@-]|^[\t\r\n]/u.test(raw)
    ? "'" + raw
    : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function csv(rows: Cell[][]) {
  return (
    "\uFEFF" +
    rows.map((row) => row.map(safeCell).join(";")).join("\r\n") +
    "\r\n"
  );
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/[^a-zA-Z0-9_.-]/g, "-");
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export const saveCSV = (rows: Cell[][], name: string) =>
  download(
    new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
    name + ".csv",
  );
export async function savePDF(doc: DocumentData, name: string) {
  const { renderPDF } = await import("./pdf");
  download((await renderPDF(doc)).output("blob"), name + ".pdf");
}
