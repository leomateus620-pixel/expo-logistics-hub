import { supabase } from "@/integrations/supabase/client";
import { read } from "../api";
import { download } from "../documents/output";
import type { Scope } from "../domain";
import {
  assemble,
  annexes,
  comparisonBook,
  detailBook,
  documentData,
  extractTables,
  spreadsheet,
  type Book,
  type Context,
  type Mode,
} from "./book";
import type { CompareRequest } from "./ComparePanel";
import { contrast } from "./compare";
import type { HistoryList } from "./historyFile";
import {
  canRead,
  label,
  lineParams,
  type Extract,
  type Report,
  type Slice,
  type WindowFilter,
} from "./model";
import type { Plan } from "./series";

export interface Run {
  scope: Scope & { user: string };
  mode: Mode;
  filter: WindowFilter;
  slice?: Slice;
  comparison?: CompareRequest;
  plan?: Plan;
  format: "csv" | "pdf";
  signal: AbortSignal;
  progress: (message: string) => void;
}
class Changed extends Error {}
const mismatch = () =>
  new Changed(
    "Os registros mudaram durante a leitura. Tente exportar novamente.",
  );
type PageRead = (
  params: WindowFilter & { limit: number; offset: number },
) => Promise<{ data: Extract; revision: number }>;
export async function allRows(
  filter: WindowFilter,
  revision: number,
  fetchPage: PageRead,
  progress: (n: number, total: number) => void,
) {
  let full: Extract | undefined;
  do {
    const next = await fetchPage({
      ...filter,
      limit: 100,
      offset: full?.rows.length ?? 0,
    });
    const page = next.data;
    if (
      next.revision !== revision ||
      (full &&
        (full.total !== page.total ||
          JSON.stringify(page.columns) !== JSON.stringify(full.columns)))
    )
      throw mismatch();
    if (!full) full = { ...page, rows: [] };
    if (
      (page.rows.length === 0 && page.total > full.rows.length) ||
      page.rows.length + full.rows.length > page.total
    )
      throw mismatch();
    full.rows.push(...page.rows);
    progress(full.rows.length, full.total);
  } while (full.rows.length < full.total);
  return full;
}
async function collect(opts: Run) {
  const { scope, mode, filter, progress, slice, comparison, plan, signal } =
    opts;
  const periods = comparison?.periods;
  const selected = slice ? lineParams(filter, slice) : (periods?.a ?? filter);
  const root = await read<string[]>(scope.id, "revision", {}, signal);
  const checkRights = (scope: Scope, rights: string[]) => {
    if (scope.rights.some((r) => !rights.includes(r)))
      throw Error("As permissões mudaram. Reabra o relatório.");
  };
  checkRights(scope, root.data);
  const context: Context = {
    edition: scope.edition,
    filter: selected,
    at: root.server_at,
    revision: root.revision,
  };
  const references: { scope: Scope; revision: number }[] = [
    { scope, revision: root.revision },
  ];
  async function getRows(source: Slice) {
    if (!canRead(scope, source.section))
      throw Error("Extrato indisponível para este perfil.");
    const params = { ...lineParams(filter, source), as_of: root.server_at };
    const name = label(source);
    return await allRows(
      params,
      root.revision,
      async (p) => {
        signal.throwIfAborted();
        return read<Extract>(scope.id, "report_lines", p, signal);
      },
      (n, total) => progress(name + " · " + n + " de " + total),
    );
  }
  let book: Book;
  if (slice) {
    book = detailBook(slice, await getRows(slice));
  } else {
    const active = await read<Report>(
      scope.id,
      "report",
      { ...selected, as_of: root.server_at, comparison: !!comparison },
      signal,
    );
    if (active.revision !== root.revision) throw mismatch();
    if (comparison && periods) {
      const { source } = comparison;
      const ref =
        source.type === "history"
          ? await read<HistoryList>(
              scope.id,
              "history",
              { ...periods.b, edition: source.edition, limit: 1 },
              signal,
            )
          : await read<Report>(
              source.scope.id,
              "report",
              { ...periods.b, as_of: root.server_at, comparison: true },
              signal,
            );
      references.push({ scope: source.scope, revision: ref.revision });
      book = comparisonBook(
        contrast(active.data, ref.data, periods, scope.edition, source.edition),
      );
    } else {
      book = assemble(mode, active.data, plan);
      for (const source of annexes(scope, mode)) {
        signal.throwIfAborted();
        book.tables.push(...extractTables(source, await getRows(source)));
      }
    }
  }
  async function verify() {
    signal.throwIfAborted();
    for (const ref of references) {
      const current = await read<string[]>(
        ref.scope.id,
        "revision",
        {},
        signal,
      );
      checkRights(ref.scope, current.data);
      if (current.revision !== ref.revision) throw mismatch();
    }
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== scope.user)
      throw Error("A sessão mudou. Reabra o relatório.");
    signal.throwIfAborted();
  }
  return { context, book, verify };
}
export async function exportReport(opts: Run) {
  for (let i = 0; i < 2; i++) {
    try {
      opts.progress(
        i
          ? "Os dados mudaram. Reiniciando a leitura…"
          : "Conferindo os registros…",
      );
      const { context, book, verify } = await collect(opts);
      opts.signal.throwIfAborted();
      opts.progress("Preparando " + opts.format.toUpperCase() + "…");
      const blob =
        opts.format === "csv"
          ? new Blob([spreadsheet(context, book)], {
              type: "text/csv;charset=utf-8",
            })
          : (
              await (
                await import("../documents/pdf")
              ).renderPDF(documentData(context, book))
            ).output("blob");
      opts.progress("Confirmando acesso e revisão…");
      await verify();
      download(
        blob,
        "infraestrutura-" +
          opts.scope.edition +
          "-" +
          (opts.slice?.section ?? opts.mode) +
          "." +
          opts.format,
      );
      return;
    } catch (e) {
      if (!(e instanceof Changed) || i) throw e;
    }
  }
}
