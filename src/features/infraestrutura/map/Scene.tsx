import { roadPreparation } from "@/features/commercial-map/utils/territoryRoadPreparation";
import { preloadCommercialMapCanvas } from "@/features/commercial-map/utils/preloadCanvas";
import {
  Component,
  memo,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Map, RefreshCw } from "lucide-react";
import { CommercialMapBootLoader } from "@/features/commercial-map/components/CommercialMapBootLoader";
import { useCommercialMapBootVisit } from "@/features/commercial-map/hooks/useCommercialMapBootVisit";
import {
  markCommercialMapStage,
  beginCommercialMapBoot,
} from "@/features/commercial-map/utils/performanceDiagnostics";
import {
  ParkStoreContext,
  type ParkStore,
} from "@/features/commercial-map/state/useCommercialMapStore";
import type { PublicNavigation } from "@/features/commercial-map/public/publicNavigation";
import type { MapEntity } from "@/features/commercial-map/types";
import {
  color,
  physicalLot,
  type Draft,
  type Located,
  type MapMemory,
  type ParkData,
  type XZ,
} from "./model";
import type { ParkGrid } from "@/features/commercial-map/utils/electricalInfrastructure";
import Objects from "./Objects";
import { parkModule } from "./parkModule";

const Renderer = parkModule(async () => {
  const renderer = await preloadCommercialMapCanvas();
  // Wait before mounting siblings so a late road result cannot replay the scene.
  await roadPreparation.wait();
  return renderer;
});
class WebGLGuard extends Component<
  { children: ReactNode; onFail: () => void },
  { error: boolean }
> {
  override state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  override componentDidCatch() {
    this.props.onFail();
  }
  override render() {
    return this.state.error ? null : this.props.children;
  }
}
function Support({
  entities,
  markers,
}: {
  entities: MapEntity[];
  markers: Located[];
}) {
  const bounds = useMemo(() => {
    const points = entities.flatMap((e) => e.geometry.coordinates[0] || []);
    if (!points.length) return "-60 -55 120 110";
    const x = points.map((p) => p[0]),
      z = points.map((p) => p[1]);
    return [
      Math.min(...x),
      Math.min(...z),
      Math.max(...x) - Math.min(...x),
      Math.max(...z) - Math.min(...z),
    ].join(" ");
  }, [entities]);
  return (
    <svg
      className="if-support"
      viewBox={bounds}
      role="img"
      aria-label="Planta de apoio em modo limitado. Selecione locais pela busca."
    >
      {entities
        .filter((e) => e.geometry.coordinates.length)
        .map((e) => (
          <path
            key={e.id}
            fillRule="evenodd"
            fill="#dbe5de"
            stroke="#708477"
            strokeWidth=".05"
            d={e.geometry.coordinates
              .map((r) => "M" + r.map((p) => p.join(",")).join("L") + "Z")
              .join(" ")}
          />
        ))}
      {markers
        .filter((m) => m.anchor)
        .map((m) => {
          const key = m.id + "-" + (m.fromEdition ?? "");
          return m.path && m.path.length > 1 ? (
            <path
              key={key}
              fill={m.shape === "area" ? color(m) : "none"}
              fillOpacity={0.16}
              stroke={color(m)}
              strokeWidth="2"
              strokeDasharray={m.layer === "wires" ? "5 2" : undefined}
              vectorEffect="non-scaling-stroke"
              d={
                "M" +
                m.path.map((p) => p.join(",")).join("L") +
                (m.shape === "area" ? "Z" : "")
              }
            />
          ) : (
            <circle
              key={key}
              r={m.layer === "poles" ? ".24" : ".65"}
              cx={m.anchor![0]}
              cy={m.anchor![1]}
              fill={color(m)}
              stroke="white"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
    </svg>
  );
}
export interface SceneProps {
  active?: boolean;
  warmWhenHidden?: boolean;
  grid?: ParkGrid;
  selected?: string;
  store: ParkStore;
  memory: MapMemory;
  data: ParkData;
  pose?: PublicNavigation;
  markers: Located[];
  draft?: Draft;
  pick: (marks: Located[]) => void;
  place: (p: XZ) => void;
  adjust: (i: number) => void;
  limited: boolean;
  onLimited: (limited: boolean) => void;
}
export default memo(function Scene({
  active = true,
  warmWhenHidden = true,
  data,
  grid,
  selected,
  store,
  memory,
  pose,
  markers,
  draft,
  pick,
  place,
  adjust,
  limited,
  onLimited,
}: SceneProps) {
  const holder = useRef<HTMLDivElement>(null);
  const [lost, setLost] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const lots = useMemo(() => data.lots.map(physicalLot), [data.lots]);
  const ids = useMemo(
    () => new Set(data.entities.map((e) => e.id)),
    [data.entities],
  );
  const useStore = store;
  const interior = useStore((s) => s.interiorEntityId);
  const [ready, setReady] = useState(false);
  const fresh = useCommercialMapBootVisit(active && !ready);
  if (fresh) markCommercialMapStage("essential-data:ok");
  useEffect(() => {
    const container = holder.current;
    if (!container || limited) return;
    let timeout: number | undefined;
    const done = () => {
      if (container.querySelector("canvas[data-commercial-map-ready=true]"))
        setReady(true);
    };
    container.addEventListener("commercial-map-ready", done);
    done();
    const lose = (event: Event) => {
      event.preventDefault();
      setLost(true);
      setReady(false);
      clearTimeout(timeout);
      timeout = window.setTimeout(() => onLimited(true), 9000);
    };
    const restore = () => {
      clearTimeout(timeout);
      setLost(false);
    };
    container.addEventListener("webglcontextlost", lose, true);
    container.addEventListener("webglcontextrestored", restore, true);
    return () => {
      clearTimeout(timeout);
      container.removeEventListener("commercial-map-ready", done);
      container.removeEventListener("webglcontextlost", lose, true);
      container.removeEventListener("webglcontextrestored", restore, true);
    };
  }, [limited, onLimited, attempt]);
  const retry = () => {
    beginCommercialMapBoot();
    markCommercialMapStage("essential-data:ok");
    setReady(false);
    setLost(false);
    setAttempt((n) => n + 1);
    onLimited(false);
  };
  const overlay = useMemo(
    () => (
      <Objects
        active={active}
        selected={selected}
        marks={markers}
        memory={memory}
        pick={pick}
        place={place}
        draft={draft}
        adjust={adjust}
      />
    ),
    [active, markers, selected, memory, pick, place, draft, adjust],
  );
  const loader = active && !ready && !lost && (
    <CommercialMapBootLoader
      force
      mapTitle="Mapa da Infraestrutura"
      onRetry={() => onLimited(true)}
    />
  );
  return (
    <div
      ref={holder}
      className="if-park-stage"
      inert={!active}
      aria-hidden={!active}
    >
      {limited ? (
        <>
          <Support entities={data.entities} markers={markers} />
          <div className="if-park-limited if-stack">
            <h2>
              <Map size={20} /> Modo limitado
            </h2>
            <p>
              A cena 3D ficou indisponível. Continue pela busca ou pela ficha.
            </p>
            <button onClick={retry}>
              <RefreshCw size={17} />
              Reabrir o 3D
            </button>
          </div>
        </>
      ) : (
        <WebGLGuard key={attempt} onFail={() => onLimited(true)}>
          <ParkStoreContext.Provider value={store}>
            <Suspense fallback={loader}>
              <Renderer
                active={active}
                // Warm the real frame buffer before suspending the hidden scene.
                presentationVisible={active || (warmWhenHidden && !ready)}
                entities={data.entities}
                lots={lots}
                calibration={data.calibration}
                matchingEntityIds={ids}
                filtersActive={false}
                sceneSegmentId={null}
                sceneInteriorEntityId={interior}
                initialPublicView={pose}
                parkObjects={overlay}
                parkGrid={grid}
              />
              {loader}
            </Suspense>
          </ParkStoreContext.Provider>
          {lost && (
            <div role="alert" className="if-park-limited">
              <p>Recuperando o contexto gráfico…</p>
              <button onClick={() => onLimited(true)}>
                Usar a planta de apoio
              </button>
            </div>
          )}
        </WebGLGuard>
      )}
    </div>
  );
});
