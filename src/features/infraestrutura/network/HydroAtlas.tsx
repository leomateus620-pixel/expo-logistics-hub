import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Camera,
  Expand,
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
import { Modal } from "../ui";
import { useScope } from "../scope";
import { type Station } from "../map/atlas";
import { photoTransformer } from "../map/photoTransformer";
import { type Source } from "./model";
import {
  assetIcon,
  networkPath,
  networkLayer,
  planTarget,
  type NetworkView,
} from "./HydroView";
import { PlanDrawing } from "./PlanDrawing";
import { placePlanStations } from "./networkSheet";
import { useNetworkSheet } from "./networkSheetQuery";

type Kind = Station["kind"] | "pipe";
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
  const [expanded, setExpanded] = useState(false);
  const requestedHistory = power && !!(v?.historical || source?.historical);
  const q = useNetworkSheet(
    power
      ? { drawing: "A0", network: "power", historical: requestedHistory }
      : { drawing: sheet, network: "water" },
  );
  const historical = q.value?.historical ?? requestedHistory;
  const { points, routes } = useMemo(() => {
    if (!q.value) return { points: [], routes: [] };
    return { points: placePlanStations(q.value), routes: q.value.routes };
  }, [q.value]);
  const active = source?.code ?? v?.expanded;
  const focus = source
    ? [...points, ...routes].find((x) => x.code === source.code)
    : undefined;
  const layers = historical
    ? []
    : power
      ? electric
      : sheet === "A2"
        ? secondary
        : main;
  const shown = v?.plan && layers.find((l) => l.kind === v.kind);
  const visible = useMemo(
    () => (shown ? points.filter((p) => p.kind === shown.kind) : points),
    [points, shown],
  );
  const photo = points.find((p) => p.drawing === "photo");
  const path = networkPath(power);
  const layer: Filters["camada"] = sheet === "A2" ? "secondary" : undefined;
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
          : historical
            ? "legacy"
            : layer,
      };
  const open = (code: string) => {
    setExpanded(false);
    v?.returnTo("plan");
    if (code === photoTransformer.id) {
      s.navigate(
        s.href(mapPath, {
          origem: "energia",
          tipo: "planta",
          fonte: code,
          camada: "transformers",
          estado: "net",
        }),
      );
      return;
    }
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
  const current = historical ? "A3 · histórico" : power ? "A0 + A3" : sheet;
  const title = historical
    ? "Referências antigas · A3"
    : power
      ? "Rede elétrica"
      : "Rede hidráulica";
  const draw = (interactive: boolean) => (
    <PlanDrawing
      key={[current, shown && shown.kind, focus?.code].join("/")}
      points={visible}
      routes={routes}
      frame={q.value?.frame}
      powerStations={power && !historical ? points : undefined}
      focus={focus}
      selected={active}
      open={open}
      expanded={interactive}
    />
  );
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
            {small ? "Localização" : title}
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
            <div className="if-h-no-drawing" role="status">
              {historical
                ? "Nenhuma referência antiga nesta edição."
                : unavailable
                  ? "Planta ainda não vinculada a esta referência."
                  : "Nenhum elemento nesta camada."}
            </div>
          ) : (
            draw(false)
          )}
          {v && layers.length > 0 && q.value && !unavailable && (
            <div
              className="if-h-layers"
              role="group"
              aria-label="Camadas da planta"
              data-items={layers.length + (photo ? 1 : 0)}
            >
              {layers.map(({ kind, label, icon: Icon = assetIcon(kind) }) => {
                const count =
                  kind === "pipe"
                    ? routes.length
                    : points.filter(
                        (p) => p.kind === kind && p.drawing !== "photo",
                      ).length;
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
              {photo && (
                <button
                  type="button"
                  onClick={() => open(photo.code)}
                  aria-label="Localizar transformador da Exporural no mapa 3D"
                >
                  <Camera size={16} />
                  <span>Exporural · foto</span>
                  <ArrowUpRight size={14} />
                </button>
              )}
            </div>
          )}
        </div>
        <footer>
          {power ? (
            <span className="if-h-wire-note">
              {historical
                ? "Origem · camada hidráulica"
                : "Vãos indicativos · A3"}
            </span>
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
          <div className="if-h-plan-actions">
            {!empty && q.value && (
              <Modal
                wide
                open={expanded}
                onOpenChange={setExpanded}
                title={
                  historical
                    ? title
                    : power
                      ? "Planta da rede elétrica"
                      : "Planta da rede hidráulica"
                }
                trigger={
                  <button className="if-btn if-plan-expand" type="button">
                    <Expand size={16} />
                    Expandir planta
                  </button>
                }
              >
                <div className="if-sheet-expanded">
                  <div className="if-sheet-caption">
                    <span>
                      <Layers3 size={16} />
                      {current}
                    </span>
                    <span>
                      {power
                        ? historical
                          ? "Referências antigas · camada hidráulica"
                          : "Vãos indicativos por alinhamento"
                        : "Abastecimento e hidrantes"}
                    </span>
                  </div>
                  {draw(true)}
                  <Link
                    className="if-btn"
                    onClick={() => v?.returnTo("plan")}
                    to={s.href(mapPath, target)}
                  >
                    <MapPinned size={16} /> Abrir no mapa 3D{" "}
                    <ArrowUpRight size={14} />
                  </Link>
                </div>
              </Modal>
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
          </div>
        </footer>
      </div>
    </section>
  );
}
