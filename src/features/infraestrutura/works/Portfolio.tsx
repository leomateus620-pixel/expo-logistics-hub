import { useDeferredValue, useState } from "react";
import {
  ArrowRight,
  Boxes,
  CalendarClock,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCheck,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  Construction,
  Flag,
  HardHat,
  Layers,
  MapPinned,
  MapPin,
  SlidersHorizontal,
  Timer,
  TriangleAlert,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { Finder } from "../Finder";
import { Link } from "@/lib/app-router";
import { useScope, useRead } from "../scope";
import { dateKey, mapPath, number, stamp, type Filters } from "../domain";
import { Empty, PageHeader, Pager, Resource } from "../ui";
import { modes, pct, workStates, type Work, type WorkList } from "./model";
import { NewWork } from "./Editor";
import { workIdentity } from "./identity";
import { Phase } from "./Progress";
import "./portfolio.css";

const tabs = {
  active: "Em aberto",
  critical: "Críticas",
  overdue: "Em atraso",
  unassigned: "Sem executor",
  ...workStates,
  collection: "Recolhimento",
};
function filters(f: Filters) {
  return {
    disciplina: f.disciplina,
    modo: f.modo,
    estado: f.estado && Object.hasOwn(tabs, f.estado) ? f.estado : undefined,
  };
}
export function Dial({
  value,
  size = 76,
}: {
  value?: number | null;
  size?: number;
}) {
  const digits = pct(value);
  return (
    <div
      className="if-dial"
      style={{ width: size }}
      aria-label={"Avanço físico · " + digits}
      role="img"
      data-complete={value === 100}
    >
      <svg viewBox="0 0 88 88" aria-hidden>
        <circle
          cx="44"
          cy="44"
          r="37"
          stroke="#cfdcee"
          strokeWidth="8"
          fill="none"
        />
        {value != null && value > 0 && (
          <circle
            cx="44"
            cy="44"
            r="37"
            stroke="currentColor"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
            transform="rotate(-90 44 44)"
            pathLength="100"
            strokeDasharray={value + " 100"}
          />
        )}
      </svg>
      <b style={{ fontSize: size / (digits.length > 5 ? 5.4 : 4.05) + "px" }}>
        {value == null ? "—" : digits}
      </b>
    </div>
  );
}

export function WorkMeter({ w }: { w: Work }) {
  const a = w.amounts,
    plan = w.plan;
  const s = useScope();
  const missing = w.progress == null,
    stopped = ["material", "paused", "supplier"].includes(w.state);
  const span = w.due
    ? Math.round(
        (Date.parse(dateKey(new Date(s.serverAt))) - Date.parse(w.due)) /
          86400000,
      )
    : 0;
  const overdue = span > 0 && !["done", "cancelled"].includes(w.state);
  const action =
    w.action_needed ??
    (w.issues.includes("unassigned")
      ? "Definir executor"
      : (w.next_step ??
        (w.state === "planned"
          ? "Preparar início"
          : stopped
            ? "Revisar impedimento"
            : w.state === "running"
              ? "Registrar a primeira medição"
              : workStates[w.state])));
  if (missing)
    return (
      <div
        className="if-meter-card"
        data-warning={w.critical}
        data-complete={w.state === "done"}
      >
        <div className="if-meter-mark">
          {overdue ? (
            <CalendarClock size={30} />
          ) : w.state === "done" ? (
            <CheckCheck size={30} />
          ) : (
            <Flag size={29} />
          )}
        </div>
        <div>
          <b>
            {overdue
              ? span === 1
                ? "1 dia de atraso"
                : span + " dias de atraso"
              : w.state === "done"
                ? "Execução concluída"
                : stopped
                  ? workStates[w.state]
                  : "Próximo passo"}
          </b>
          <span>{action}</span>
          <small>{w.reason || "Sem medição"}</small>
        </div>
      </div>
    );
  return (
    <div className="if-meter-card" data-complete={w.progress === 100}>
      <Dial value={w.progress} />
      <div>
        {a ? (
          <>
            <b>
              {number(a.applied, 3)} de {number(a.planned, 3)} {a.unit}
            </b>
            <span>
              {a.balance > 0
                ? number(a.balance, 3) + " " + a.unit + " restantes"
                : "Quantidade executada"}
            </span>
            <small>
              {a.deferred
                ? a.balance === a.deferred
                  ? "Saldo adiado para revisão"
                  : number(a.deferred, 3) + " " + a.unit + " adiados"
                : a.complete +
                  " de " +
                  a.sections +
                  " " +
                  (a.sections === 1
                    ? "trecho concluído"
                    : "trechos concluídos")}
            </small>
          </>
        ) : (
          <>
            <b>
              {plan
                ? plan.complete + " de " + plan.steps + " etapas concluídas"
                : "Avanço físico"}
            </b>
            <span>
              {w.next_step ?? w.action_needed ?? w.last_step ?? w.discipline}
            </span>
            <small>
              {w.trend?.length
                ? "Medição de " + stamp(w.trend.at(-1)?.[0])
                : w.place}
            </small>
          </>
        )}
      </div>
    </div>
  );
}
function trendData(w: Work) {
  return w.trend?.slice(-8) ?? [];
}
function Trend({ w }: { w: Work }) {
  const data = trendData(w);
  if (!data.length)
    return (
      <div className="if-wk-note">
        <ClipboardCheck size={19} />
        <div>
          <b>Critério de medição</b>
          <small>
            {w.criterion ??
              (w.method === "quantity"
                ? "Quantidade executada"
                : "Peso por etapa")}
          </small>
        </div>
      </div>
    );
  if (data.length < 2)
    return (
      <div className="if-wk-note">
        <ClipboardCheck size={19} />
        <div>
          <b>{data.length ? "Primeira medição" : "Sem medição"}</b>
          <small>
            {data.length
              ? stamp(data[0][0])
              : w.plan?.next_due
                ? "Próximo marco em " + stamp(w.plan.next_due)
                : (w.criterion ??
                  w.next_step ??
                  w.action_needed ??
                  (w.executor ? "Aguardar início" : "Definir executor"))}
          </small>
        </div>
      </div>
    );
  const values = data.map(([, value], i) => [
    8 + (i * 174) / (data.length - 1),
    62 - 0.54 * value,
  ]);
  return (
    <div className="if-trend">
      <svg
        viewBox="0 0 190 70"
        role="img"
        aria-label={data
          .map(([date, v]) => stamp(date) + " · " + pct(v))
          .join(", ")}
      >
        {[8, 35, 62].map((y) => (
          <path
            key={y}
            d={"M8 " + y + "h174"}
            stroke="currentColor"
            strokeDasharray="3 3"
            opacity=".23"
          />
        ))}
        <polygon
          points={
            "8,62 " + values.map(([x, y]) => x + "," + y).join(" ") + " 182,62"
          }
          fill="currentColor"
          opacity=".09"
        />
        <polyline
          points={values.map(([x, y]) => x + "," + y).join(" ")}
          stroke="currentColor"
          fill="none"
          strokeWidth="2.4"
        />
        {values.map(([x, y], i) => (
          <circle
            key={i}
            stroke="currentColor"
            strokeWidth="2"
            fill="white"
            cx={x}
            cy={y}
            r={3}
          >
            <title>
              {stamp(data[i][0])} · {pct(data[i][1])}
            </title>
          </circle>
        ))}
      </svg>
      <small>
        {stamp(data[0][0])} – {stamp(data.at(-1)?.[0])}
      </small>
    </div>
  );
}
function Card({ w, progress }: { w: Work; progress: boolean }) {
  const s = useScope();
  const [Icon, tone] = workIdentity(w),
    located = !!(w.spots || w.entity_id);
  const detail = s.href("obras/" + w.id, {
    ...filters(s.filters),
    origem: progress ? "avanco-fisico" : "obras",
  });
  const link = s.href(mapPath, { tipo: "obra", id: w.id });
  return (
    <article className="if-wk" data-tone={tone} data-progress={progress}>
      <div className="if-wk-main">
        <header>
          <span className="if-wk-icon">
            <Icon size={24} />
          </span>
          <div>
            <small>
              {w.discipline} · {modes[w.mode]}
            </small>
            <h2>
              <Link to={detail}>{w.title}</Link>
            </h2>
          </div>
          <Phase work={w} />
        </header>
        <div className="if-wk-site">
          <MapPin size={16} />
          <span>
            {w.place} · {w.sector}
          </span>
        </div>
        <div className="if-wk-owner">
          <UserRound size={16} />
          <span>{w.owner_name}</span>
          <span className="if-wk-time" data-late={w.issues.includes("overdue")}>
            <CalendarDays size={16} />
            {w.finished_at
              ? "Encerrada em " + stamp(w.finished_at)
              : w.due
                ? "Até " + stamp(w.due)
                : "Sem prazo"}
          </span>
        </div>
      </div>
      <WorkMeter w={w} />
      {progress && <Trend w={w} />}
      <footer>
        <Link to={link} className="if-text">
          <MapPinned size={17} />
          {located
            ? "Ver no mapa"
            : s.can("coord")
              ? "Localizar no mapa"
              : "Consultar mapa"}
        </Link>
        <Link to={detail} className="if-btn">
          {progress ? "Ver medições" : "Abrir obra"}
          <ArrowRight size={16} />
        </Link>
      </footer>
    </article>
  );
}

const options: [keyof WorkList["counts"], string, LucideIcon][] = [
  ["all", "Todas", Layers],
  ["critical", "Críticas", TriangleAlert],
  ["running", "Em execução", HardHat],
  ["material", "Sem material", Boxes],
  ["done", "Concluídas", CheckCheck],
];
function Pick({
  value,
  label,
  options,
  change,
}: {
  value?: string;
  label: string;
  options: Record<string, string>;
  change: (v?: string) => void;
}) {
  return (
    <label className="if-wk-select" data-set={!!value}>
      <span>{value ? options[value] : label}</span>
      <ChevronDown size={16} />
      <select
        aria-label={label}
        value={value ?? ""}
        onChange={(e) => change(e.target.value || undefined)}
      >
        {!("all" in options) && <option value="">Todas · {label}</option>}
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
function Summary({ data: d }: { data: WorkList }) {
  return (
    <section className="if-wk-summary">
      <div>
        <ChartNoAxesCombined size={23} />
        <div>
          <b>{pct(d.average)}</b>
          <span>Média das obras medidas</span>
        </div>
      </div>
      <div>
        <div className="if-wk-rule">
          <b>
            {d.measured} de {d.total}
          </b>
          <span>Obras com medição</span>
        </div>
        <div className="if-measure-scale">
          <span
            style={{
              width: (d.total ? (100 * d.measured) / d.total : 0) + "%",
            }}
          />
        </div>
      </div>
      <div>
        <CircleAlert size={23} />
        <div>
          <b>{d.critical}</b>
          <span>{d.critical === 1 ? "Obra crítica" : "Obras críticas"}</span>
        </div>
      </div>
    </section>
  );
}

export default function Portfolio({
  progress = false,
}: {
  progress?: boolean;
}) {
  const s = useScope(),
    f = filters(s.filters);
  const [q, search] = useState(""),
    [offset, set] = useState(0),
    [expanded, open] = useState(false);
  const needle = useDeferredValue(q.trim());
  const query = useRead<WorkList>("works", {
    ...s.period,
    mode: f.modo,
    state: f.estado,
    discipline_id: f.disciplina,
    q: needle || undefined,
    offset,
    limit: 12,
  });
  const reset = (next: Filters) => {
    set(0);
    s.update(next);
  };
  const hasFilters = !!(
    q ||
    offset ||
    s.filters.de ||
    s.filters.setor ||
    s.filters.ate ||
    f.disciplina ||
    f.modo ||
    f.estado
  );
  const clear = () => {
    search("");
    reset({
      estado: undefined,
      disciplina: undefined,
      modo: undefined,
      setor: undefined,
      de: undefined,
      ate: undefined,
    });
  };
  const map = s.href(mapPath, { tipo: "obra", ...f });
  const choices = Object.fromEntries(
    (query.value?.disciplines ?? []).map((x) => [x.id, x.label]),
  );
  const extras = [f.modo, f.disciplina, f.estado].filter(Boolean).length;
  return (
    <>
      <PageHeader
        title={progress ? "Avanço físico" : "Obras e serviços"}
        styleName="if-wk-heading"
        search={
          <Finder
            label="Buscar obras"
            limit={160}
            value={q}
            placeholder="Obra, local ou responsável"
            compact="Buscar obras"
            onChange={(value) => {
              set(0);
              search(value);
            }}
            shortcut
          />
        }
      >
        <Link className="if-btn" to={map}>
          <MapPinned size={17} />
          Mapa
        </Link>
        <NewWork openInitially={s.filters.estado === "new"} />
      </PageHeader>
      <div className="if-wk-tools">
        <div className="if-wk-state">
          <Pick
            label="Filtrar obras"
            value={f.estado ?? "all"}
            options={Object.fromEntries(
              options
                .map(([key, label]) => [
                  key,
                  label + " · " + (query.value?.counts[key] ?? "–"),
                ])
                .concat(
                  f.estado && !options.some(([k]) => k === f.estado)
                    ? [[f.estado, tabs[f.estado as keyof typeof tabs]]]
                    : [],
                ),
            )}
            change={(v) => reset({ estado: v === "all" ? undefined : v })}
          />
        </div>
        <div className="if-wk-counters">
          {options.map(([key, title, Icon]) => {
            const state = key === "all" ? undefined : key;
            const active = f.estado === state;
            return (
              <button
                key={key}
                data-key={key}
                aria-pressed={active}
                onClick={() => reset({ estado: active ? undefined : state })}
              >
                <Icon size={17} />
                {title}
                <b>{query.value?.counts[key] ?? "–"}</b>
              </button>
            );
          })}
        </div>
        <button
          className="if-wk-more"
          aria-expanded={expanded}
          onClick={() => open(!expanded)}
        >
          <SlidersHorizontal size={16} />
          Refinar{extras > 0 ? " (" + extras + ")" : ""}
          <ChevronDown size={15} />
        </button>
        <div className="if-wk-filters" data-open={expanded}>
          <Pick
            label="Disciplina"
            value={f.disciplina}
            options={choices}
            change={(id) => reset({ disciplina: id })}
          />
          <Pick
            label="Modalidade"
            value={f.modo}
            options={modes}
            change={(v) => reset({ modo: v as Work["mode"] })}
          />
          <Pick
            label="Situação"
            value={f.estado}
            options={tabs}
            change={(v) => reset({ estado: v })}
          />
        </div>
      </div>
      <Resource query={query}>
        {(d) => (
          <>
            {progress && d.total > 0 && <Summary data={d} />}
            <div className="if-wk-line">
              <h2>
                {progress ? <Flag size={19} /> : <Construction size={20} />}
                {progress ? "Medições por frente" : "Carteira de obras"}{" "}
                <span>{d.total}</span>
              </h2>
              {hasFilters ? (
                <button className="if-text" onClick={clear}>
                  <X size={16} />
                  Limpar filtros
                </button>
              ) : (
                <Link
                  className="if-text"
                  to={s.href(progress ? "obras" : "avanco-fisico")}
                >
                  {progress ? "Ver obras" : "Avanço físico"}
                  <ArrowRight size={15} />
                </Link>
              )}
            </div>
            {!d.rows.length ? (
              <Empty
                title={
                  hasFilters
                    ? "Nenhum resultado neste filtro"
                    : "Sem obras cadastradas"
                }
                action={
                  hasFilters ? (
                    <button onClick={clear}>Limpar filtros</button>
                  ) : (
                    <NewWork title="Cadastrar primeira obra" />
                  )
                }
              />
            ) : (
              <div className="if-wk-deck" data-progress={progress}>
                {d.rows.map((w) => (
                  <Card key={w.id} w={w} progress={progress} />
                ))}
              </div>
            )}
            <Pager offset={offset} set={set} limit={12} total={d.total} />
          </>
        )}
      </Resource>
    </>
  );
}
