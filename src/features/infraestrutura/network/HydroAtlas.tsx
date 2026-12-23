import {
  useId,
  useMemo,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import {
  ArrowUpRight,
  Layers3,
  MapPinned,
  RefreshCw,
  Route,
  UtilityPole,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { HYDROLOGICAL_PRESENTATION_PALETTE as palette } from "@/features/commercial-map/data/hydrologicalPresentation";
import { mapPath, number, type Filters } from "../domain";
import { useRead, useScope } from "../scope";
import { type Atlas, type Station, type WaterRoute } from "../map/atlas";
import { type Source } from "./model";
import {
  assetIcon,
  networkPath,
  networkLayer,
  planTarget,
  type NetworkView,
} from "./HydroView";

type Feature = Station | WaterRoute;
type Kind = Station["kind"] | "pipe";
const colorOf = (r: WaterRoute) =>
  r.network === "hydrant_supply"
    ? palette.pipes.hydrantSupply
    : palette.pipes.distribution;

// Origin, all bends and endpoints are from the same registered XZ projection.
// No snapping to other equipment and no interpolated wires or pipe connections.
function viewBoxOf(points: Station[], routes: WaterRoute[], focus?: Feature) {
  const coords = focus
    ? "path" in focus
      ? focus.path
      : [focus.xz]
    : [...points.map((p) => p.xz), ...routes.flatMap((r) => r.path)];
  const x = coords.map((p) => p[0]),
    y = coords.map((p) => p[1]);
  const [x0, x1, y0, y1] = [
    Math.min(...x),
    Math.max(...x),
    Math.min(...y),
    Math.max(...y),
  ];
  const width = Math.max(focus ? 36 : 60, x1 - x0 + 9),
    height = Math.max(focus ? 24 : 40, y1 - y0 + 8);
  return [(x0 + x1 - width) / 2, (y0 + y1 - height) / 2, width, height].join(
    " ",
  );
}
function Symbols({ id }: { id: string }) {
  return (
    <defs>
      <g
        id={id + "hydrant"}
        stroke="#fff"
        strokeWidth=".32"
        fill={palette.nodes.HYDRANT.top}
      >
        <path d="M-1.4 1.9H1.4M-.95 1.8v-3.05a1 1 0 0 1 1.9 0V1.8M-1.35-1.1h2.7M-1 .5h-1v-1h1M1-.5h1v1H1" />
        <circle r=".46" fill={palette.nodes.HYDRANT.body} />
      </g>
      <g id={id + "well"}>
        <circle r="1.95" fill="#0c3450" stroke="#e2f5ff" strokeWidth=".4" />
        <circle
          r="1"
          fill="#8eeaff"
          stroke={palette.nodes.WELL.ring}
          strokeWidth=".25"
        />
      </g>
      <g
        id={id + "reservoir"}
        stroke="#eaf8ff"
        strokeWidth=".31"
        fill={palette.nodes.RESERVOIR.body}
      >
        <path d="M-1.7-1.25Q0-2.5 1.7-1.25V.7Q0 1.7-1.7.7ZM-1 1v1m2-1v1" />
        <path d="M-1.7-1.25Q0-.25 1.7-1.25" fill="none" />
      </g>
      <g
        id={id + "irrigation"}
        stroke="#83edd6"
        strokeWidth=".3"
        fill="none"
        strokeLinecap="round"
      >
        <path d="M0 1V0m0-.4-.7-.9m.7.9.7-.9M0-.85v-1" />
        <circle r=".45" fill="#0c5364" />
      </g>
      <path
        id={id + "supply"}
        d="M0-1.8 1.8 0 0 1.8-1.8 0Z"
        fill={palette.nodes.SUPPLY_ENTRY.body}
        stroke="#e8f7fb"
        strokeWidth=".42"
      />
      <circle
        id={id + "tap"}
        r=".67"
        fill="#83dbff"
        stroke="#0a344e"
        strokeWidth=".2"
      />
      <path
        id={id + "valve"}
        d="M-1 1V-1l2 2v-2Z"
        fill={palette.nodes.VALVE.body}
        stroke="#fff0ce"
        strokeWidth=".19"
      />
      <circle
        id={id + "connection"}
        r=".46"
        fill="#eaf7ff"
        stroke="#034c73"
        strokeWidth=".16"
      />
      <circle id={id + "other"} r=".8" fill="#e4edf2" />
      <g id={id + "transformer"}>
        <circle r="2.14" fill="#ffdc88" stroke="#092343" strokeWidth=".35" />
        <path d="M.3-1.6-1 .15h.82L-.35 1.6 1-.2H.13Z" fill="#153458" />
      </g>
      <g
        id={id + "pole"}
        stroke="#ade3ff"
        strokeWidth=".29"
        strokeLinecap="round"
      >
        <path d="M-.71-.48H.71M0-.9V.75M-.47.75H.47" />
      </g>
    </defs>
  );
}
function Drawing({
  points,
  routes,
  focus,
  open,
  selected,
}: {
  points: Station[];
  routes: WaterRoute[];
  focus?: Feature;
  open: (code: string) => void;
  selected?: string;
}) {
  const id = useId(),
    [peek, set] = useState(""),
    [index, step] = useState<number>();
  const items = useMemo(() => [...points, ...routes], [points, routes]);
  const hot =
    items.find((p) => p.code === peek) ??
    (index != null ? items[index] : undefined) ??
    focus;
  const center = focus && index != null ? items[index] : focus;
  const viewBox = useMemo(
    () => viewBoxOf(points, routes, center),
    [points, routes, center],
  );
  const target = (e: MouseEvent) =>
    e.target instanceof Element
      ? (e.target.closest("[data-code]")?.getAttribute("data-code") ?? "")
      : "";
  function keys(e: KeyboardEvent) {
    if (e.key === "Escape") {
      set("");
      step(undefined);
      return;
    }
    const d =
      e.key === "ArrowLeft" || e.key === "ArrowUp"
        ? -1
        : e.key === "ArrowRight" || e.key === "ArrowDown"
          ? 1
          : 0;
    if (!d) return;
    e.preventDefault();
    set("");
    step(((index ?? (d > 0 ? -1 : 0)) + d + items.length) % items.length);
  }
  const active = hot?.code ?? selected;
  const current =
    hot && "kind" in hot && hot.kind === "connection"
      ? hot.label + " · " + hot.code
      : hot?.label;
  const title =
    number(points.length) +
    " pontos e " +
    number(routes.length) +
    " trechos. Use as setas para explorar e Enter para abrir a referência.";
  return (
    <div className="if-h-plot">
      <button
        type="button"
        aria-label={"Prévia da planta. " + title}
        aria-describedby={id + "caption"}
        onPointerMove={(e) => set(target(e))}
        onPointerLeave={() => set("")}
        onKeyDown={keys}
        onBlur={() => {
          set("");
          step(undefined);
        }}
        onClick={(e) => {
          const hit =
            target(e) || (e.detail === 0 ? (hot ?? items[0])?.code : undefined);
          if (hit) open(hit);
        }}
      >
        <svg
          viewBox={viewBox}
          aria-hidden="true"
          preserveAspectRatio="xMidYMid meet"
        >
          <Symbols id={id} />
          {routes.map((r) => (
            <g
              key={r.code}
              data-code={r.code}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline
                points={r.path.map((x) => x.join(",")).join(" ")}
                stroke="transparent"
                strokeWidth="2.7"
              />
              <polyline
                points={r.path.map((x) => x.join(",")).join(" ")}
                stroke={active === r.code ? "#fff" : colorOf(r)}
                strokeWidth={active === r.code ? 0.94 : 0.54}
              />
            </g>
          ))}
          {points.map((p) => (
            <g
              key={p.code}
              data-code={p.code}
              transform={"translate(" + p.xz.join(" ") + ")"}
            >
              {active === p.code && (
                <circle
                  r="3.35"
                  fill="#d9f5ff30"
                  stroke="#fff"
                  strokeWidth=".4"
                  strokeDasharray=".8 .42"
                />
              )}
              <circle
                r={p.kind === "pole" || p.kind === "connection" ? 1.16 : 2.35}
                fill="transparent"
              />
              <use href={"#" + id + p.kind} />
            </g>
          ))}
        </svg>
      </button>
      <span aria-live="polite" id={id + "caption"}>
        {current ?? ""}
      </span>
    </div>
  );
}
type Layer = { kind: Kind; label: string; icon?: LucideIcon };
const main: Layer[] = [
  { kind: "hydrant", label: "Hidrantes" },
  { kind: "well", label: "Poços" },
  { kind: "reservoir", label: "Reservatórios" },
  { kind: "irrigation", label: "Irrigação" },
  { kind: "pipe", label: "Trechos", icon: Route },
];
const secondary: Layer[] = [
  { kind: "tap", label: "Torneiras" },
  { kind: "valve", label: "Registros" },
  { kind: "connection", label: "Conexões" },
  { kind: "pipe", label: "Trechos", icon: Route },
];
const electric: Layer[] = [
  { kind: "transformer", label: "Transformadores", icon: Zap },
  { kind: "pole", label: "Postes", icon: UtilityPole },
];

export function HydroAtlas({
  power = false,
  view: v,
  source,
}: {
  power?: boolean;
  view?: NetworkView;
  source?: Source;
}) {
  const s = useScope(),
    small = !!source;
  const sheet = source?.drawing === "A2" || v?.drawing === "A2" ? "A2" : "A0";
  const q = useRead<Atlas>("atlas", { drawing: sheet });
  const { points, routes } = useMemo(() => {
    const pts =
      q.value?.points.filter((p) => (p.network === "power") === power) ?? [];
    return { points: pts, routes: power ? [] : (q.value?.routes ?? []) };
  }, [q.value, power]);
  const active = source?.code ?? v?.expanded;
  const focus = source
    ? [...points, ...routes].find((x) => x.code === source.code)
    : undefined;
  const layers = power ? electric : sheet === "A2" ? secondary : main;
  const shown = v?.plan && layers.find((l) => l.kind === v.kind);
  const visible = shown ? points.filter((p) => p.kind === shown.kind) : points;
  const path = networkPath(power);
  const layer: Filters["camada"] = power
    ? "power"
    : sheet === "A2"
      ? "secondary"
      : "water";
  const target: Filters = source
    ? planTarget(source)
    : {
        origem: path,
        camada: shown
          ? networkLayer({
              kind: shown.kind,
              network: power
                ? "power"
                : shown.kind === "hydrant"
                  ? "hydrant_supply"
                  : "distribution",
              drawing: sheet,
            })
          : layer,
      };
  const open = (code: string) => {
    v?.returnTo("plan");
    s.navigate(
      s.href(path, {
        tipo: "planta",
        estado: "net",
        fonte: code,
        origem: s.filters.origem === "mapa" ? "mapa" : undefined,
      }),
    );
  };
  const unavailable = !points.length && !routes.length;
  const empty = (!visible.length && !routes.length) || (!!source && !focus);
  const current = power ? "A0 + A3" : sheet;
  return (
    <section
      className="if-h-atlas"
      data-compact={small}
      aria-label={"Planta " + current}
    >
      <div className="if-h-atlas-body">
        <div className="if-h-atlas-title">
          <h2>
            <Layers3 size={18} />
            {small
              ? "Localização"
              : power
                ? "Rede elétrica"
                : "Rede hidráulica"}
          </h2>
          {!power && v ? (
            <div
              className="if-h-sheet"
              role="group"
              aria-label="Referência da planta"
            >
              {(["A0", "A2"] as const).map((k) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={sheet === k}
                  onClick={() => v.reset(true, { drawing: k })}
                  title={
                    k === "A0" ? "Planta principal" : "Hidráulica complementar"
                  }
                >
                  {k}
                </button>
              ))}
            </div>
          ) : (
            <span>{source?.drawing ?? current}</span>
          )}
        </div>
        <div className="if-h-drawing">
          {q.error && !q.value ? (
            <div className="if-h-no-drawing" role="status">
              Planta indisponível
              <button type="button" onClick={() => q.refetch()}>
                <RefreshCw size={16} />
                Tentar novamente
              </button>
            </div>
          ) : q.isPending ? (
            <div className="if-h-no-drawing" role="status" aria-busy="true">
              Carregando planta…
            </div>
          ) : empty ? (
            <div className="if-h-no-drawing">Sem referência nesta planta</div>
          ) : (
            <Drawing
              key={current + (shown ? shown.kind : "")}
              points={visible}
              routes={routes}
              focus={focus}
              selected={active}
              open={open}
            />
          )}
          {v && q.value && !unavailable && (
            <div
              className="if-h-layers"
              role="group"
              aria-label="Camadas da planta"
              data-items={layers.length}
            >
              {layers.map(({ kind, label, icon: Icon = assetIcon(kind) }) => {
                const count =
                  kind === "pipe"
                    ? routes.length
                    : points.filter((p) => p.kind === kind).length;
                const active = shown && shown.kind === kind;
                return (
                  <button
                    type="button"
                    key={kind}
                    aria-pressed={!!active}
                    onClick={() =>
                      v.reset(true, {
                        drawing: power ? undefined : sheet,
                        kind: active ? undefined : kind,
                      })
                    }
                  >
                    <Icon size={16} />
                    <span>
                      {kind === "reservoir" ? (
                        <>
                          <span className="if-h-full">Reservatórios</span>
                          <span className="if-h-short">Caixas</span>
                        </>
                      ) : (
                        label
                      )}
                    </span>
                    <b>{number(count)}</b>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <footer>
          {power ? (
            <span>Referência visual</span>
          ) : routes.length ? (
            <div className="if-h-legend">
              <span>
                <i style={{ background: palette.pipes.distribution }} />
                Água
              </span>
              <span>
                <i style={{ background: palette.pipes.hydrantSupply }} />
                Hidrantes
              </span>
            </div>
          ) : (
            <span>Conferir em campo</span>
          )}
          <Link
            id={v ? "if-h-plan" : undefined}
            className="if-btn"
            onClick={() => v?.returnTo("plan")}
            to={s.href(mapPath, target)}
          >
            <MapPinned size={16} />
            Ver mapa
            <ArrowUpRight size={14} />
          </Link>
        </footer>
      </div>
    </section>
  );
}
