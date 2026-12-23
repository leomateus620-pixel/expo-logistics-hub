import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
} from "lucide-react";
import { errorText } from "../api";
import { useScope } from "../scope";
import { Modal } from "../ui";
import { bookNames, type Mode } from "./book";
import type { CompareRequest } from "./ComparePanel";
import {
  label,
  lineParams,
  periodLabel,
  scopeLabel,
  serviceText,
  type Area,
  type Slice,
  type WindowFilter,
} from "./model";
import type { Plan } from "./series";
export type Request = {
  area: Area;
  slice?: Slice;
  comparison?: CompareRequest;
};
export function ExportDialog({
  request,
  filter,
  close,
  plan,
}: {
  request: Request;
  filter: WindowFilter;
  close: () => void;
  plan?: Plan;
}) {
  const s = useScope();
  const [mode, pick] = useState<Mode>(request.area);
  const [format, select] = useState<"pdf" | "csv">("pdf");
  const [message, show] = useState(""),
    [error, warn] = useState(""),
    [done, finish] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const busy = !!message;
  const { slice, area, comparison } = request;
  const current: WindowFilter = slice
    ? lineParams(filter, slice)
    : (comparison?.periods.a ?? filter);
  const name = slice ? label(slice) : bookNames[mode];
  useLayoutEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (s.stale) controller.current?.abort();
  }, [s.stale]);
  async function save() {
    if (controller.current || s.stale) return;
    const job = new AbortController();
    controller.current = job;
    finish(false);
    warn("");
    show("Consultando registros…");
    try {
      const { exportReport } = await import("./export");
      job.signal.throwIfAborted();
      await exportReport({
        scope: s,
        mode,
        format,
        filter,
        slice,
        comparison,
        plan,
        signal: job.signal,
        progress: show,
      });
      finish(true);
    } catch (e) {
      if (!job.signal.aborted) warn(errorText(e));
    } finally {
      controller.current = null;
      show("");
    }
  }
  return (
    <Modal
      title="Exportar relatório"
      open
      onOpenChange={(visible) => {
        if (!visible) close();
      }}
    >
      <div className="ir-export">
        {slice || comparison ? (
          <h3>{name}</h3>
        ) : (
          <label>
            Conteúdo
            <select
              value={mode}
              disabled={busy}
              onChange={(e) => {
                pick(e.target.value as Mode);
                finish(false);
              }}
            >
              {[...new Set<Mode>([area, "resumo", "final"])].map((k) => (
                <option value={k} key={k}>
                  {bookNames[k]}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="ir-provenance">
          <FileText size={20} />
          <div>
            <strong>
              Edição {s.edition} · {periodLabel(current)}
            </strong>
            <small>
              {current.sector || "Todos os setores"}
              {!slice &&
                current.service &&
                " · " + serviceText(current.service)}
              {slice && scopeLabel(slice) && " · " + scopeLabel(slice)}
            </small>
            {comparison && (
              <small>
                Referência {comparison.source.edition} ·{" "}
                {periodLabel(comparison.periods.b)}
              </small>
            )}
            <small>
              {slice
                ? "Inclui todas as páginas deste extrato."
                : mode === "resumo"
                  ? "Indicadores e ações sugeridas para a coordenação."
                  : mode === "final"
                    ? "Indicadores, pendências e extratos de todas as áreas autorizadas."
                    : "Indicadores e registros do recorte selecionado."}
            </small>
          </div>
        </div>
        <div className="ir-formats" role="group" aria-label="Formato de saída">
          {(["pdf", "csv"] as const).map((k) => (
            <button
              type="button"
              key={k}
              disabled={busy}
              aria-pressed={format === k}
              onClick={() => {
                select(k);
                finish(false);
                warn("");
              }}
            >
              {k === "pdf" ? (
                <FileText size={22} />
              ) : (
                <FileSpreadsheet size={22} />
              )}
              <span>
                {k.toUpperCase()}
                <small>
                  {k === "pdf" ? "Para impressão" : "Para planilhas"}
                </small>
              </span>
            </button>
          ))}
        </div>
        {message && (
          <div className="if-feedback" role="status">
            <LoaderCircle size={18} className="if-spin" />
            {message}
          </div>
        )}
        {done && (
          <div role="status" className="ir-done">
            <CheckCircle2 size={19} />
            Arquivo preparado para download.
          </div>
        )}
        {(error || s.stale) && (
          <div role="alert" className="if-feedback if-negative">
            {s.stale ? "Atualize a conexão antes de exportar." : error}
          </div>
        )}
        <div className="if-actions">
          <button type="button" onClick={close}>
            {busy ? "Cancelar" : "Voltar"}
          </button>
          <button
            type="button"
            disabled={s.stale || busy}
            className="if-primary"
            onClick={save}
          >
            <Download size={17} />
            Baixar {format.toUpperCase()}
          </button>
        </div>
      </div>
    </Modal>
  );
}
