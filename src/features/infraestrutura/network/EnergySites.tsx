import { useDeferredValue, useId, type ReactNode } from "react";
import {
  ArrowRight,
  Cable,
  Check,
  ChevronDown,
  CircleAlert,
  FileText,
  Gauge,
  History,
  LayoutGrid,
  List,
  MapPin,
  MapPinned,
  PlugZap,
  Search,
  TriangleAlert,
  UserRoundCheck,
  X,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { mapPath, number, stamp, textLabel } from "../domain";
import { useRead, useScope } from "../scope";
import { Empty, Pager, Resource } from "../ui";
import { Templates } from "../documents/Templates";
import type { EnergyPage, Site, Point, Occupancy } from "./model";
import { power, loadStates } from "./load";
import { CheckLot, Occupant } from "./EnergyAccess";
import { EnergyOverview } from "./EnergyOverview";
import {
  useEnergyReturn,
  useLastPage,
  type EnergyView,
  countOf,
} from "./energyView";

interface Row extends Site {
  external: boolean;
  divergent: boolean;
  map_target?: string;
  at_structure?: boolean;
}
type Page = Omit<EnergyPage, "rows"> & { rows: Row[]; divergent: number };
const filters = {
  divergent: "Divergência em campo",
  plan: "Sem plano",
  entries: "Com entrada",
  analysis: "Entrada em análise",
  metered: "Medição exigida",
  missing: "Medidor por instalar",
  installed: "Com instalação",
  undeclared: "Declaração pendente",
  complete: "Declaração completa",
  conflict: "Conferir responsável",
  pending: "Sem declaração",
  prepared: "Convite preparado",
  manual: "Compartilhado",
  viewed: "Formulário aberto",
  submitted: "Devolvida",
  review: "Em revisão",
  rectify: "Retificar",
  accepted: "Aceita",
  draft: "Rascunho",
  stale: "Vínculo anterior",
};
const limit = 24;

function Inspection({ site: x }: { site: Row }) {
  const s = useScope();
  const point = useRead<Point>("point", { id: x.point_id }, !!x.point_id);
  const lot = useRead<Occupancy | null>(
    "point",
    { lot_id: x.lot_id },
    !x.point_id && !!x.lot_id && s.can("technical"),
  );
  if (x.point_id)
    return (
      <Resource query={point}>
        {(p) => (
          <div className="if-e-quick">
            <div>
              <UserRoundCheck size={17} />
              <span>{p.operator}</span>
            </div>
            {p.entries.map((e) => {
              const m = e.meters.find((m) => !m.released_at);
              return (
                <div key={e.id}>
                  <Cable size={16} />
                  <b>{e.code}</b>
                  <span>
                    {m
                      ? m.code +
                        (m.installed_at ? " · Instalado" : " · Reservado")
                      : e.requires_meter
                        ? e.meter_type + " · Sem medidor"
                        : "Dispensa registrada"}{" "}
                    · {e.technician}
                  </span>
                </div>
              );
            })}
            {!p.entries.length && (
              <p>
                {p.default_metering
                  ? "O ponto exige medição. Registre uma entrada para planejar a instalação."
                  : "Não há entrada planejada neste ponto."}
              </p>
            )}
            {p.declarations[0] && (
              <small>
                Última declaração · Versão {p.declarations[0].version} de{" "}
                {stamp(p.declarations[0].at)}
              </small>
            )}
          </div>
        )}
      </Resource>
    );
  if (!s.can("technical"))
    return (
      <small>A equipe técnica precisa conferir o responsável pelo ponto.</small>
    );
  return (
    <Resource query={lot}>
      {(p) =>
        p ? <Occupant site={p} /> : <p>Local indisponível na planta atual.</p>
      }
    </Resource>
  );
}

function Status({ site: x }: { site: Row }) {
  const issue =
    x.stale || x.conflict || x.divergent || x.load_state === "rectify";
  const label = x.stale
    ? "Vínculo anterior"
    : x.conflict
      ? "Conferir responsável"
      : x.divergent
        ? "Divergência"
        : x.partial
          ? "Incompleta"
          : textLabel(loadStates, x.load_state);
  const Icon = issue
    ? TriangleAlert
    : x.load_state === "accepted"
      ? Check
      : x.load_state === "pending"
        ? CircleAlert
        : FileText;
  return (
    <span
      className="if-e-status"
      data-tone={
        issue
          ? "attention"
          : x.load_state === "accepted"
            ? "ok"
            : x.load_state === "pending" || x.partial
              ? "waiting"
              : "active"
      }
    >
      <Icon size={15} />
      {label}
    </span>
  );
}
function Place({ item: x, view: v }: { item: Row; view: EnergyView }) {
  const s = useScope(),
    id = useId(),
    expanded = v.expanded === x.id;
  const remember = (target: string) => ({
    id: "if-energy-" + target + x.id,
    onClick: () => v.restore(target + x.id),
  });
  const plan = x.needs_plan
    ? "Sem plano"
    : !x.entries
      ? "Sem entradas"
      : x.approved === x.entries
        ? countOf(x.entries, "aprovada", "aprovadas")
        : number(x.approved) +
          " de " +
          countOf(x.entries, "aprovada", "aprovadas");
  const toFit = x.required_meters - x.installed;
  const meters = !x.entries
    ? "A definir"
    : !x.required_meters
      ? "Dispensa registrada"
      : toFit
        ? number(toFit) + " a instalar"
        : countOf(x.installed, "instalado", "instalados");
  const point = s.href("energia", {
    tipo: "ponto",
    id: x.point_id,
    estado: s.filters.estado,
    origem: "energia",
  });
  const load =
    x.watts != null ? power(x.watts) : x.partial ? "Pendente" : "Não informada";
  return (
    <article
      className="if-e-card"
      data-expanded={expanded}
      data-ready={!!x.point_id}
      aria-labelledby={id + "-title"}
      onKeyDown={(event) => {
        if (
          expanded &&
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !document.querySelector("[role=dialog]")
        ) {
          event.preventDefault();
          v.update({ expanded: undefined });
          document
            .getElementById("if-energy-" + x.id)
            ?.focus({ preventScroll: true });
        }
      }}
    >
      <header>
        <span className="if-e-symbol">
          {x.stale ? <History size={22} /> : <PlugZap size={23} />}
        </span>
        <div>
          <h3 id={id + "-title"}>
            {x.label}
            {x.code !== x.label && <span>{x.code}</span>}
          </h3>
          <small>
            <MapPin size={14} />
            {x.sector === "A conferir" ? "Setor a conferir" : x.sector} ·{" "}
            {x.external ? "Externo" : "Interno"}
          </small>
        </div>
        <Status site={x} />
      </header>
      <dl className="if-e-data">
        <div>
          <dt>
            <FileText size={15} />
            {x.partial ? "Carga parcial" : "Carga declarada"}
          </dt>
          <dd>
            {x.latest_id ? (
              <Link
                aria-label={"Abrir declaração de " + x.label + " · " + load}
                to={s.href("energia/declaracoes/" + x.latest_id, {
                  origem: "energia",
                  estado: s.filters.estado,
                })}
                {...remember("load-")}
              >
                {load}
                <ArrowRight size={15} />
              </Link>
            ) : (
              load
            )}
          </dd>
        </div>
        <div>
          <dt>
            <Cable size={16} />
            Entradas
          </dt>
          <dd>{plan}</dd>
        </div>
        <div>
          <dt>
            <Gauge size={16} />
            Medidores
          </dt>
          <dd>{meters}</dd>
        </div>
      </dl>
      <div className="if-e-reveal" hidden={!expanded} id={id}>
        {expanded && <Inspection site={x} />}
      </div>
      <footer>
        <button
          id={"if-energy-" + x.id}
          className="if-e-more"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => v.update({ expanded: expanded ? undefined : x.id })}
        >
          <Search size={16} />
          Detalhes
          <ChevronDown size={16} />
        </button>
        {x.map_target && (
          <Link
            to={s.href(mapPath, {
              id: x.map_target,
              tipo: "ponto",
              origem: "energia",
              estado: s.filters.estado,
            })}
            {...remember("map-")}
            className="if-btn if-e-map"
            aria-label={
              x.at_structure ? "Mapa da estrutura" : "Localizar no mapa"
            }
            title={x.at_structure ? "Mapa da estrutura" : "Localizar no mapa"}
          >
            <MapPinned size={17} />
            <span>{x.at_structure ? "Mapa da estrutura" : "Mapa"}</span>
          </Link>
        )}
        {x.point_id && (
          <Link className="if-btn if-e-link" to={point} {...remember("point-")}>
            {x.stale ? "Histórico" : "Abrir ponto"}
            <ArrowRight size={16} />
          </Link>
        )}
        {x.lot_id && (!x.point_id || x.stale) && (
          <CheckLot
            id={x.lot_id}
            external={x.external}
            label={
              x.stale
                ? "Rever vínculo"
                : x.conflict
                  ? "Conferir responsável"
                  : "Preparar ponto"
            }
            onFinish={() => v.restore(x.id)}
          />
        )}
      </footer>
    </article>
  );
}

export function EnergySelect({
  label,
  value,
  options,
  change,
  icon,
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  change: (v: string) => void;
  icon?: ReactNode;
}) {
  return (
    <label className="if-e-select">
      {icon}
      <span>{options[value]}</span>
      <ChevronDown size={16} />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Sites({
  view: v,
  switchTo,
}: {
  view: EnergyView;
  switchTo: (tab: string) => void;
}) {
  const s = useScope(),
    q = useDeferredValue(v.q.trim());
  const allowed = Object.fromEntries(
    Object.entries(filters).filter(
      ([k]) => k !== "stale" || s.can("technical"),
    ),
  );
  const state =
    s.filters.estado && Object.hasOwn(allowed, s.filters.estado)
      ? s.filters.estado
      : undefined;
  const result = useRead<Page>("energy", {
    ...s.period,
    q: q || undefined,
    offset: v.offset,
    limit,
    state,
  });
  const data = result.value;
  useLastPage(v, data?.total, limit);
  useEnergyReturn(v, !!data);
  const filtered =
    q || state || s.filters.setor || s.filters.de || s.filters.ate;
  function filter(value?: string) {
    if (value === "meters") {
      switchTo("meters");
      return;
    }
    v.move(0);
    v.journey.state = value || undefined;
    s.update({ estado: value || undefined });
  }
  function clear() {
    v.search("");
    v.journey.state = undefined;
    s.update({
      estado: undefined,
      setor: undefined,
      de: undefined,
      ate: undefined,
    });
  }
  return (
    <>
      {data && data.eligible > 0 && (
        <EnergyOverview data={data} state={state} filter={filter} />
      )}
      <div className="if-e-result-head">
        <h2 tabIndex={-1} id="if-energy-results">
          Pontos de atendimento
          {data && <b aria-live="polite">{number(data.total)}</b>}
        </h2>
        <div>
          {!!data?.divergent && (
            <button
              type="button"
              className="if-e-conflict"
              aria-pressed={state === "divergent"}
              onClick={() =>
                filter(state === "divergent" ? undefined : "divergent")
              }
            >
              <TriangleAlert size={17} />
              {countOf(
                data.divergent,
                "ponto divergente",
                "pontos divergentes",
              )}
            </button>
          )}
          {!!data?.conflicts && (
            <button
              className="if-e-conflict"
              aria-pressed={state === "conflict"}
              onClick={() =>
                filter(state === "conflict" ? undefined : "conflict")
              }
            >
              <TriangleAlert size={17} />
              Conferir responsável · {data.conflicts}
            </button>
          )}
          {state && (
            <button
              type="button"
              className="if-icon"
              aria-label="Limpar situação"
              onClick={() => filter()}
            >
              <X size={17} />
            </button>
          )}
          <EnergySelect
            label="Situação"
            value={state ?? ""}
            change={filter}
            options={{ "": "Todas as situações", ...allowed }}
          />
          <div
            className="if-e-view"
            role="group"
            aria-label="Visualização dos pontos"
          >
            <button
              className="if-icon"
              aria-pressed={!v.compact}
              aria-label="Cartões"
              title="Cartões"
              onClick={() => v.update({ compact: false })}
            >
              <LayoutGrid size={18} />
            </button>
            <button
              className="if-icon"
              aria-pressed={v.compact}
              aria-label="Lista compacta"
              title="Lista compacta"
              onClick={() => v.update({ compact: true })}
            >
              <List size={19} />
            </button>
          </div>
        </div>
      </div>
      <Resource query={result}>
        {(list) =>
          list.total ? (
            <>
              <section
                className="if-e-grid"
                data-compact={v.compact}
                aria-label="Locais de atendimento"
              >
                {list.rows.map((x) => (
                  <Place item={x} key={x.id} view={v} />
                ))}
              </section>
              <Pager
                total={list.total}
                offset={v.offset}
                limit={limit}
                set={v.page}
              />
            </>
          ) : filtered ? (
            <Empty
              title="Nenhum resultado neste filtro"
              action={<button onClick={clear}>Limpar filtros</button>}
            />
          ) : (
            <Empty
              title="Sem pontos para acompanhar"
              action={
                s.can("technical") ? (
                  <button onClick={() => switchTo("food")}>
                    Conferir alimentação
                    <ArrowRight size={16} />
                  </button>
                ) : undefined
              }
            >
              {s.can("technical")
                ? "Use Novo ponto para cadastrar um local ou confira os pontos de alimentação."
                : "Aguarde a atribuição da central."}
            </Empty>
          )
        }
      </Resource>
      <Templates kind="load" />
    </>
  );
}
