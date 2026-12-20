import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { sessionIdentity } from "@/features/portal-auth/session";
import { useAuth } from "@/hooks/useAuth";
import type { useCronogramaEventos } from "@/hooks/useCronogramaEventos";
import type { useCurrentOrg } from "@/hooks/useCurrentOrg";
import { supabase } from "@/integrations/supabase/client";
import type { CronogramaAgendaMode } from "@/lib/cronograma-agenda-mode";
import type { CronogramaEvent } from "../types";
import {
  emptyReportFilters,
  indexAgendaReport,
  reportDocument,
  reportFilename,
  selectAgendaReport,
  type ReportDocument,
  type ReportFilters,
} from "./agendaReport";

type Source = Pick<
  ReturnType<typeof useCronogramaEventos>,
  | "isLoading"
  | "isRefreshing"
  | "isDatasetApplied"
  | "isSeedFallback"
  | "listRefreshFailed"
  | "relationshipSyncUnavailable"
  | "pendingRelationshipCount"
  | "failedRelationshipCount"
  | "isSyncingRelationships"
  | "retryRelationships"
  | "refetch"
>;

export interface AgendaReportCardProps {
  events: CronogramaEvent[];
  mode: CronogramaAgendaMode;
  source: Source;
  org: Pick<
    ReturnType<typeof useCurrentOrg>,
    "orgId" | "myRole" | "isLoading" | "isError" | "retryVerification"
  >;
}

export function AgendaReportCard({
  events,
  mode,
  source,
  org,
}: AgendaReportCardProps) {
  const { session, user, loading, verificationError } = useAuth();
  const identity = sessionIdentity(session);
  if (
    loading ||
    verificationError ||
    !identity ||
    !user?.id ||
    user.id !== session?.user.id ||
    !org.orgId ||
    org.myRole !== "admin" ||
    org.isLoading ||
    org.isError
  )
    return null;

  async function verifyAccess() {
    const result = await org.retryVerification();
    if (
      !result.isSuccess ||
      result.data?.org_id !== org.orgId ||
      result.data?.role !== "admin"
    )
      return false;
    const { data, error } = await supabase.auth.getSession();
    return (
      !error &&
      data.session?.user.id === user?.id &&
      sessionIdentity(data.session) === identity
    );
  }
  return (
    <ReportForm
      key={[identity, user.id, org.orgId, mode].join(":")}
      events={events}
      source={source}
      verifyAccess={verifyAccess}
    />
  );
}

async function generate(report: ReportDocument, signal: AbortSignal) {
  // A new worker also gets a new module cache after a failed import.
  const worker = new Worker(
    new URL("./agendaReportPdf.worker.ts", import.meta.url),
    { type: "module" },
  );
  try {
    return await new Promise<ArrayBuffer>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
      worker.onerror = (event) => {
        event.preventDefault();
        reject(new Error());
      };
      worker.onmessageerror = () => reject(new Error());
      worker.onmessage = ({ data }) =>
        data?.byteLength ? resolve(data) : reject(new Error());
      worker.postMessage(report);
    });
  } finally {
    worker.terminate();
  }
}

function download(bytes: ArrayBuffer, filename: string) {
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/pdf" }),
  );
  const anchor = document.createElement("a");
  try {
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    // Give mobile browsers time to start consuming the blob.
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

function unavailableReason(source: Source) {
  if (source.isLoading || source.isRefreshing || source.isSyncingRelationships)
    return "Atualizando a Agenda…";
  if (source.isSeedFallback)
    return "A Agenda está usando dados locais. Atualize a lista antes de baixar.";
  if (source.listRefreshFailed)
    return "A atualização da Agenda falhou. Atualize a lista antes de baixar.";
  if (source.failedRelationshipCount)
    return "A sincronização dos vínculos falhou. Tente sincronizar novamente.";
  if (source.pendingRelationshipCount)
    return "Há vínculos pendentes. Sincronize a Agenda antes de baixar.";
  if (source.relationshipSyncUnavailable)
    return "Sincronização indisponível. Confira a conexão e atualize a Agenda.";
  if (!source.isDatasetApplied) return "Atualizando a Agenda…";
  return "";
}

function ReportForm({
  events,
  source,
  verifyAccess,
}: Pick<AgendaReportCardProps, "events" | "source"> & {
  verifyAccess: () => Promise<boolean>;
}) {
  const [filters, setFilters] = useState(emptyReportFilters);
  const index = useMemo(() => indexAgendaReport(events), [events]);
  const { rows, invalid } = useMemo(
    () => selectAgendaReport(index, filters),
    [index, filters],
  );
  const [status, setStatus] = useState<"idle" | "busy" | "done" | "error">(
    "idle",
  );
  const pending = useRef<AbortController | null>(null);
  const busy = status === "busy";
  const blocked = unavailableReason(source);
  const refreshing =
    source.isLoading || source.isRefreshing || source.isSyncingRelationships;
  const error = invalid
    ? "A data final deve ser igual ou posterior à inicial"
    : status === "error"
      ? "Não foi possível baixar o PDF. Confira a conexão e tente novamente."
      : "";

  // A change of session, role, organization or agenda mode unmounts this form.
  useLayoutEffect(() => {
    if (blocked) setStatus("idle");
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [blocked]);

  function update(changes: Partial<ReportFilters>) {
    setFilters((current) => ({ ...current, ...changes }));
    setStatus("idle");
  }
  async function exportSelection() {
    if (pending.current || blocked || invalid || !rows.length) return;
    const controller = new AbortController();
    pending.current = controller;
    setStatus("busy");
    try {
      const bytes = await generate(
        reportDocument(index, rows, filters),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (!(await verifyAccess())) throw new Error();
      if (controller.signal.aborted) return;
      download(bytes, reportFilename(filters));
      setStatus("done");
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  function selector(
    name: "commission" | "location",
    label: string,
    all: string,
    options: typeof index.locations,
  ) {
    return (
      <label>
        {label}
        <span className="relative block min-w-0">
          <select
            aria-label={label}
            value={filters[name]}
            onChange={(e) => update({ [name]: e.target.value })}
          >
            <option value="">{all}</option>
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-3.5 size-4"
          />
        </span>
      </label>
    );
  }

  function dateField(name: "from" | "to", label: string) {
    const showError = name === "to" && invalid;
    return (
      <label>
        {label}
        <span className="relative block min-w-0">
          <input
            type="date"
            aria-label={label}
            value={filters[name]}
            aria-invalid={showError}
            aria-describedby={showError ? "agenda-report-error" : undefined}
            onChange={(e) => update({ [name]: e.target.value })}
          />
          {!filters[name] && (
            <span aria-hidden="true" className="agenda-report-date-hint">
              dd/mm/aaaa
            </span>
          )}
        </span>
      </label>
    );
  }

  return (
    <section
      className="cronograma-dashboard-panel agenda-report"
      aria-labelledby="agenda-report-title"
    >
      <header className="flex items-start gap-3">
        <span className="agenda-report-icon">
          <FileText aria-hidden="true" size={21} />
        </span>
        <div>
          <h2 id="agenda-report-title">Relatório de eventos realizados</h2>
          <p>
            Inclui responsáveis, convidados e comissões. Os filtros abaixo valem
            apenas para o PDF.
          </p>
          <p>A busca e os gráficos da Dashboard não alteram o relatório.</p>
        </div>
      </header>
      <fieldset className="agenda-report-fields" disabled={busy}>
        <legend className="sr-only">Filtros do relatório</legend>
        {selector(
          "commission",
          "Comissão",
          "Todas as comissões",
          index.commissions,
        )}
        {selector("location", "Local", "Todos os locais", index.locations)}
        {dateField("from", "Data inicial")}
        {dateField("to", "Data final")}
      </fieldset>
      <footer className="agenda-report-footer">
        <div>
          <strong role="status" aria-live="polite" aria-atomic="true">
            {blocked ||
              (invalid
                ? ""
                : rows.length === 0
                  ? "Nenhum evento concluído para estes filtros"
                  : rows.length === 1
                    ? "1 evento selecionado"
                    : rows.length + " eventos selecionados")}
            {status === "done" && " · Download iniciado"}
          </strong>
          {error && (
            <p id="agenda-report-error" role="alert">
              {error}
            </p>
          )}
        </div>
        {blocked && !refreshing && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (source.pendingRelationshipCount)
                void source
                  .retryRelationships()
                  .catch(() => setStatus("error"));
              else void source.refetch();
            }}
          >
            <RefreshCw aria-hidden="true" />{" "}
            {source.pendingRelationshipCount
              ? "Sincronizar agora"
              : "Atualizar Agenda"}
          </Button>
        )}
        <Button
          type="button"
          disabled={busy}
          variant="ghost"
          onClick={() => update(emptyReportFilters)}
        >
          <RotateCcw aria-hidden="true" /> Limpar filtros
        </Button>
        <Button
          type="button"
          disabled={busy || !!blocked || invalid || !rows.length}
          onClick={exportSelection}
          aria-busy={busy}
        >
          {busy ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Download aria-hidden="true" />
          )}
          {busy ? "Gerando PDF…" : "Baixar PDF"}
        </Button>
      </footer>
    </section>
  );
}
