import { useDeferredValue, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  Download,
  FileSearch,
  FileText,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { Finder } from "../Finder";
import { useRead, useScope } from "../scope";
import { Empty, Modal, Pager, Resource } from "../ui";
import { number, services, stamp, type Filters } from "../domain";
import {
  cellText,
  contextFor,
  focusTrigger,
  isService,
  label,
  lineParams,
  periodLabel,
  scopeLabel,
  subsets,
  type Slice,
  type Kind,
  type Extract,
  type Row,
  type Report,
  type WindowFilter,
} from "./model";
import { cutoff } from "./series";

function targets(kind: Kind, subset?: string): number[] {
  switch (kind) {
    case "portfolio":
      return [1, 4, 5, 6, 8];
    case "milestones":
      return [2, 3, 7, 12];
    case "procurement":
      return [1, 4, 7, 8];
    case "finance":
      return subset === "committed"
        ? [1, 2, 5]
        : subset
          ? [1, 2, 3]
          : [2, 3, 4, 7];
    case "stock":
      return [1, 4, 9, 19];
    case "loans":
      return [3, 8, 11, 12];
    case "power":
      return [2, 4, 6, 10];
    case "entries":
      return [1, 2, 5, 6];
    case "meters":
      return [2, 3, 4, 5, 7];
    case "readings":
      return [4, 6, 7];
    case "networks":
      return [1, 2, 3, 4];
    case "prevention":
      return [2, 3, 4];
    case "office":
      return [2, 3, 5, 6];
    case "received":
    case "pending":
    case "cohort_done":
    case "completed":
    case "total":
      return [2, 3, 4, kind === "pending" ? 8 : kind === "received" ? 5 : 6];
    case "consolidated":
      return [1, 2, 3, 4];
    case "peak_queue":
    case "queue":
    case "initial_queue":
    case "waiting":
      return [2, 3, 5, 7];
    case "exhibitor":
    case "internal":
      return [2, 3, 6];
    case "shifts":
      return [1, 2, 4, 5, 6];
    default:
      return [2, 3, 4, 7, 8];
  }
}
function RecordLine({
  row: r,
  d,
  x,
  filters,
  preserve,
}: {
  row: Row;
  d: Extract;
  x: Slice;
  filters: Filters;
  preserve: () => void;
}) {
  const s = useScope();
  const cols = targets(x.section, x.subset),
    opts = contextFor(x.section, r.id);
  const href = r.link
    ? s.href(r.link, {
        ...filters,
        id: undefined,
        ...opts,
        origem: "relatorios",
      })
    : undefined;
  return (
    <details className="ir-record">
      <summary style={{ "--columns": cols.length } as React.CSSProperties}>
        <span className="ir-key">
          <FileText size={17} />
          <strong>{r.cells[0]}</strong>
        </span>
        {cols.map((i) => (
          <span key={i}>
            <small>{d.columns[i]}</small>
            {cellText(r.cells[i], d.columns[i])}
          </span>
        ))}
        <ChevronDown size={17} />
      </summary>
      <div className="ir-record-detail">
        <dl>
          {d.columns.map((title, i) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{cellText(r.cells[i], title)}</dd>
            </div>
          ))}
        </dl>
        {href && (
          <Link
            className="if-btn"
            to={href}
            onClick={preserve}
            state={{ infraOrigin: "relatorios" }}
          >
            Abrir origem
            <ArrowUpRight size={16} />
          </Link>
        )}
      </div>
    </details>
  );
}
export function Details({
  x,
  filters,
  v,
  period,
  close,
  onExport,
}: {
  x: Slice;
  filters: Filters;
  v: Report;
  period: WindowFilter;
  close: () => void;
  onExport: (x: Slice) => void;
}) {
  const s = useScope();
  const limit = 12;
  const key = JSON.stringify([
    s.id,
    filters.estado,
    filters.servico,
    filters.setor,
    filters.de,
    filters.ate,
    filters.causa,
  ]);
  const [saved] = useState(() =>
    s.reports.key === key ? { ...s.reports } : undefined,
  );
  const [offset, page] = useState(saved ? (saved.page - 1) * limit : 0),
    [search, set] = useState(saved?.q ?? ""),
    [subset, part] = useState(saved ? saved.subset : x.subset),
    [unit, choose] = useState(saved ? saved.unit : x.unit);
  const [kind, change] = useState(
    saved ? saved.service : (x.service ?? period.service),
  );
  const q = useDeferredValue(search.trim()),
    list = useRef<HTMLDivElement>(null);
  const source: Slice = {
    ...x,
    q: q || undefined,
    team: saved?.team ?? x.team,
    hour: saved?.hour ?? x.hour,
    unit,
    subset,
    service: isService(x.section)
      ? ((kind ?? "") as Slice["service"])
      : undefined,
  };
  const params = lineParams(period, source);
  function preserve() {
    Object.assign(s.reports, {
      key,
      page: 1 + offset / limit,
      q,
      unit,
      subset,
      service: kind,
      hour: source.hour,
      team: source.team,
    });
  }
  const query = useRead<Extract>("report_lines", { ...params, offset, limit });
  const title = label(source),
    filter = scopeLabel({ ...source, q: undefined });
  const searchable = x.section !== "finance" && x.section !== "office";
  const service = isService(x.section);
  const family = subsets[x.section],
    columns = targets(x.section, subset);
  useEffect(() => {
    if (query.value && offset && offset >= query.value.total) page(0);
  }, [query.value, offset]);
  return (
    <Modal
      title={title}
      open
      onOpenChange={(visible) => {
        if (!visible) close();
      }}
      wide
    >
      <div className="ir-details">
        <div className="ir-filter-row">
          <button type="button" className="ir-more" onClick={close}>
            <ArrowLeft size={17} />
            Voltar ao relatório
          </button>
          <button
            type="button"
            className="if-primary"
            disabled={
              s.stale ||
              !!query.error ||
              query.isFetching ||
              q !== search.trim()
            }
            onClick={(e) => {
              focusTrigger(e);
              onExport(source);
            }}
          >
            <Download size={17} />
            Exportar extrato
          </button>
        </div>
        <div className="ir-provenance">
          <FileSearch size={20} />
          <div>
            <strong>
              {periodLabel(params)} · {s.filters.setor || "Todos os setores"}
            </strong>
            {filter && <small>{filter}</small>}
            <small>{query.value?.clock}</small>
          </div>
        </div>
        <div className="ir-detail-filters">
          {searchable && (
            <Finder
              value={search}
              onChange={(value) => {
                page(0);
                set(value);
              }}
              label="Buscar no extrato"
              placeholder="Buscar no extrato"
              busy={query.isFetching && !!q}
            />
          )}
          {service && (
            <select
              aria-label="Serviço do extrato"
              value={kind ?? ""}
              onChange={(e) => {
                page(0);
                change(e.target.value || undefined);
              }}
            >
              <option value="">Todos os serviços</option>
              {Object.entries(services).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          )}
          {family && (
            <select
              aria-label="Recorte do extrato"
              value={subset ?? ""}
              onChange={(e) => {
                page(0);
                part(e.target.value || undefined);
              }}
            >
              <option value="">{label({ section: x.section })}</option>
              {Object.entries(family).map(([k, t]) => (
                <option value={k} key={k}>
                  {t}
                </option>
              ))}
            </select>
          )}
          {x.section === "stock" && (
            <select
              aria-label="Unidade do extrato"
              value={unit ?? ""}
              onChange={(e) => {
                page(0);
                choose(e.target.value || undefined);
              }}
            >
              <option value="">Todas as unidades</option>
              {v.stock?.by_unit.map((u) => (
                <option key={u.unit}>{u.unit}</option>
              ))}
            </select>
          )}
        </div>
        <div ref={list} tabIndex={-1}>
          <Resource query={query}>
            {(d) => (
              <>
                <div className="ir-filter-row ir-line-count">
                  <strong role="status">
                    {number(d.total)} {d.total === 1 ? "registro" : "registros"}
                  </strong>
                  <small>
                    {d.units} · Corte exclusivo em{" "}
                    {stamp(cutoff(params, query.data!.server_at))}
                  </small>
                </div>
                {d.total ? (
                  <div
                    className="ir-table"
                    key={JSON.stringify([params, offset])}
                  >
                    <div
                      className="ir-record-heading"
                      style={
                        { "--columns": columns.length } as React.CSSProperties
                      }
                      aria-hidden
                    >
                      {[0, ...columns].map((i) => (
                        <span key={i}>{d.columns[i]}</span>
                      ))}
                    </div>
                    {d.rows.map((r, i) => (
                      <RecordLine
                        key={r.id + i}
                        row={r}
                        d={d}
                        x={source}
                        filters={filters}
                        preserve={preserve}
                      />
                    ))}
                  </div>
                ) : (
                  <Empty
                    title="Nenhum resultado neste recorte"
                    action={
                      <button
                        type="button"
                        onClick={() => {
                          page(0);
                          part(undefined);
                          choose(undefined);
                          set("");
                          change(undefined);
                          if (!(subset || unit || search || kind)) close();
                        }}
                      >
                        {subset || unit || search || kind
                          ? "Limpar filtros"
                          : "Voltar ao relatório"}
                      </button>
                    }
                  />
                )}
                {x.section === "stock" && (
                  <small>
                    Reposição a avaliar é a falta menos o que está por receber e
                    o saldo livre, com mínimo zero por variante. A contagem
                    parcial exige conferência.
                  </small>
                )}
                <Pager
                  offset={offset}
                  limit={limit}
                  total={d.total}
                  set={(n) => {
                    page(n);
                    list.current?.focus();
                    list.current?.scrollIntoView({ block: "start" });
                  }}
                />
              </>
            )}
          </Resource>
        </div>
      </div>
    </Modal>
  );
}
