import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { CalendarDays, Clock3, Undo2, Check } from "lucide-react";
import { animate } from "motion/mini";
import symbol from "@/assets/brand/fenasoja-symbol-144.webp";
import { formatDurationLabel } from "@/lib/cronograma-weekly-summary";
import {
  selectAgendaReport,
  type ReportFilters,
  type ReportFormat,
  type ReportIndex,
} from "./agendaReport";
import { reportPeriods, type ReportRange } from "./agendaReportPeriods";
import { reportActivity } from "./agendaReportVisual";

interface Props {
  index: ReportIndex;
  rows: ReportIndex["rows"];
  filters: ReportFilters;
  original: ReportRange | null;
  applyRange: (range: ReportRange | null) => void;
  format: ReportFormat;
  busy: boolean;
  children: ReactNode;
}

function DocumentMark({ format }: Pick<Props, "format">) {
  const page = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = page.current;
    if (
      !element?.animate ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const motion = animate(
      element,
      {
        transform: [
          "perspective(360px) rotateY(-32deg) rotate(-6deg) translateY(4px)",
          "perspective(360px) rotateY(0deg) rotate(0deg) translateY(0px)",
        ],
      },
      { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
    );
    return () => motion.cancel();
  }, [format]);
  return (
    <span aria-hidden="true" className="agenda-report-paper">
      <span ref={page} className="agenda-report-sheet" data-format={format}>
        <span>
          <img src={symbol} alt="" width={16} height={16} />
          FENASOJA
        </span>
        <i />
        <i />
        <i />
        <span className="agenda-report-print">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="agenda-report-seal">
          <Check strokeWidth={3.5} size={13} />
        </span>
      </span>
    </span>
  );
}

const date = (day: string) => day.split("-").reverse().join("/");
export function AgendaReportPreview({
  index,
  rows,
  filters,
  original,
  applyRange,
  format,
  busy,
  children,
}: Props) {
  const stats = useMemo(() => reportActivity(rows, filters), [rows, filters]);
  const periods = useMemo(() => {
    if (!original) return reportPeriods(rows, filters);
    const prior = { ...filters, ...original };
    return reportPeriods(selectAgendaReport(index, prior).rows, prior);
  }, [index, rows, filters, original]);
  const max = Math.max(1, ...(periods?.bars.map((b) => b.count) ?? []));
  const coverage =
    stats.timed < rows.length
      ? " em " + stats.timed + (stats.timed === 1 ? " evento" : " eventos")
      : "";
  return (
    <>
      <div className="agenda-report-total">
        <DocumentMark format={format} />
        <div>
          <span className="agenda-report-edition">
            {format === "visual" ? "Resumo visual" : "Detalhado"}{" "}
            <span>PDF</span>
          </span>
          {children}
          <span className="agenda-report-metrics">
            <span>
              <CalendarDays aria-hidden="true" />
              {stats.days
                ? stats.days + (stats.days === 1 ? " dia" : " dias")
                : "Sem data"}
            </span>
            <span>
              <Clock3 aria-hidden="true" />
              {stats.minutes === null
                ? "Sem duração"
                : formatDurationLabel(stats.minutes) + coverage}
            </span>
          </span>
        </div>
      </div>
      {(periods || original) && (
        <div
          className="agenda-report-periods"
          role="group"
          aria-label="Atalhos de período do relatório"
        >
          <div>
            <span>
              {periods ? "Filtrar por " + periods.unit : "Período selecionado"}
            </span>
            {original ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => applyRange(null)}
              >
                <Undo2 size={13} aria-hidden="true" />
                Voltar ao período
              </button>
            ) : (
              <span>{periods?.context}</span>
            )}
          </div>
          <div className="agenda-report-bars">
            {periods?.bars.map((bar, i) => {
              const text =
                date(bar.from) +
                (bar.from === bar.to ? "" : " a " + date(bar.to)) +
                " · " +
                bar.count +
                (bar.count === 1 ? " evento" : " eventos");
              const active =
                !!original &&
                filters.from === bar.from &&
                filters.to === bar.to;
              return (
                <button
                  key={bar.from}
                  type="button"
                  disabled={busy || !bar.count}
                  title={text}
                  aria-pressed={active}
                  data-peak={!original && bar.count === max}
                  aria-label={"Filtrar de " + text}
                  onClick={() =>
                    applyRange(active ? null : { from: bar.from, to: bar.to })
                  }
                >
                  <span>{bar.count}</span>
                  <i
                    aria-hidden="true"
                    style={{
                      height: bar.count
                        ? Math.max(3, (26 * bar.count) / max)
                        : 1,
                      animationDelay: i * 30 + "ms",
                    }}
                  />
                  <span>{bar.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
