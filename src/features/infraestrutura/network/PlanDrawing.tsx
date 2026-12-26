import {
  lazy,
  memo,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Scan, Minus, Plus } from "lucide-react";
import { HYDROLOGICAL_PRESENTATION_PALETTE as palette } from "@/features/commercial-map/data/hydrologicalPresentation";
import { number } from "../domain";
import type { WaterRoute } from "../map/atlas";
import {
  clampCenter,
  drawingBounds,
  type PlanFeature,
  type PlanStation,
  type PlanOutline,
} from "./networkSheet";
import { PlanSymbols } from "./PlanSymbols";

const PowerLines = lazy(() => import("./PlanPowerLines"));
const Underlay = memo(function Underlay({ frame }: { frame?: PlanOutline[] }) {
  return (
    <g className="if-plan-base" pointerEvents="none" fillRule="evenodd">
      {frame?.map(({ type, rings }, i) => (
        <path
          key={i}
          data-type={type}
          d={rings
            .filter((r) => r.length)
            .map((r) => "M" + r.map((p) => p.join(",")).join("L") + "Z")
            .join(" ")}
        />
      ))}
    </g>
  );
});
const Geometry = memo(function Geometry({
  points,
  routes,
  id,
}: {
  points: PlanStation[];
  routes: WaterRoute[];
  id: string;
}) {
  return (
    <>
      <PlanSymbols id={id} />
      {routes.map((r) => {
        const path = r.path.map((p) => p.join(",")).join(" ");
        return (
          <g
            key={r.code}
            data-code={r.code}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points={path} stroke="transparent" strokeWidth="2.7" />
            <polyline
              points={path}
              stroke={
                r.network === "hydrant_supply"
                  ? palette.pipes.hydrantSupply
                  : palette.pipes.distribution
              }
              strokeWidth=".54"
            />
          </g>
        );
      })}
      {points.map((p) => (
        <g
          key={p.code}
          data-code={p.code}
          transform={"translate(" + p.xz.join(" ") + ")"}
        >
          <g className="if-plan-station">
            <circle
              r={p.kind === "pole" || p.kind === "connection" ? 1.16 : 2.35}
              fill="transparent"
            />
            <use href={"#" + id + (p.historical ? "legacy" : p.kind)} />
          </g>
        </g>
      ))}
    </>
  );
});
const getCode = (target: EventTarget | null) =>
  target instanceof Element
    ? (target.closest("[data-code]")?.getAttribute("data-code") ?? null)
    : null;
export function PlanDrawing({
  points,
  routes,
  frame,
  focus,
  open,
  selected,
  powerStations,
  expanded,
}: {
  points: PlanStation[];
  routes: WaterRoute[];
  frame?: PlanOutline[];
  focus?: PlanFeature;
  open: (code: string) => void;
  selected?: string;
  powerStations?: PlanStation[];
  expanded: boolean;
}) {
  const id = useId();
  const [hover, setHover] = useState<string | null>(null),
    [index, step] = useState<number>();
  const all = useMemo(() => [...points, ...routes], [points, routes]);
  const current =
    all.find((p) => p.code === hover) ??
    (index != null ? all[index] : undefined) ??
    focus ??
    all.find((p) => p.code === selected);
  const full = useMemo(
    () => drawingBounds(points, routes, focus),
    [points, routes, focus],
  );
  const [camera, setCamera] = useState({ zoom: 1, x: full.cx, y: full.cy });
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = svg.current;
    if (!expanded || !el) return;
    const observer = new ResizeObserver(([entry]) => {
      const rect = entry.contentRect;
      setSize({ w: rect.width, h: rect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded]);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    cx: number;
    cy: number;
    unit: number;
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  const width = full.width / camera.zoom,
    height = full.height / camera.zoom;
  const unitsPerScreenPixel = 1 / Math.min(size.w / width, size.h / height);
  const markerScale =
    expanded && Number.isFinite(unitsPerScreenPixel)
      ? 5 * unitsPerScreenPixel
      : 1;
  function center(x: number, y: number, zoom: number) {
    setCamera({
      x: clampCenter(x, full.cx, full.width, zoom),
      y: clampCenter(y, full.cy, full.height, zoom),
      zoom,
    });
  }
  function magnify(factor: number) {
    center(camera.x, camera.y, Math.max(1, Math.min(16, camera.zoom * factor)));
  }
  function keys(e: KeyboardEvent) {
    if (expanded && ["+", "=", "-", "Home"].includes(e.key)) {
      e.preventDefault();
      if (e.key === "Home") center(full.cx, full.cy, 1);
      else magnify(e.key === "-" ? 0.5 : 2);
      return;
    }
    const dir: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const delta = dir[e.key];
    if (!delta || !all.length) return;
    e.preventDefault();
    if (expanded && e.shiftKey) {
      center(
        camera.x + (delta[0] * width) / 5,
        camera.y + (delta[1] * height) / 5,
        camera.zoom,
      );
      return;
    }
    const advance = delta[0] + delta[1];
    const next =
      ((index ?? (advance > 0 ? -1 : 0)) + advance + all.length) % all.length;
    setHover(null);
    step(next);
    if (expanded && camera.zoom > 1) {
      const feature = all[next],
        anchor =
          "xz" in feature
            ? feature.xz
            : feature.path[Math.floor(feature.path.length / 2)];
      if (anchor) center(anchor[0], anchor[1], camera.zoom);
    }
  }
  function down(e: PointerEvent<HTMLButtonElement>) {
    suppressClick.current = false;
    if (!expanded || camera.zoom === 1 || e.button !== 0 || !e.isPrimary)
      return;
    const matrix = svg.current?.getScreenCTM();
    if (!matrix || !matrix.a) return;
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      cx: camera.x,
      cy: camera.y,
      unit: 1 / matrix.a,
      moved: false,
    };
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    if (!start || start.id !== e.pointerId) {
      if (e.pointerType !== "touch") setHover(getCode(e.target));
      return;
    }
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) <= 4) return;
    if (!start.moved) e.currentTarget.setPointerCapture(e.pointerId);
    start.moved = true;
    suppressClick.current = true;
    setHover(null);
    center(start.cx - dx * start.unit, start.cy - dy * start.unit, camera.zoom);
  }
  function end(e: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
  }
  const description =
    (powerStations
      ? number(points.length) + " equipamentos elétricos."
      : number(points.length) +
        " pontos e " +
        number(routes.length) +
        " trechos.") +
    " Setas selecionam elementos. Enter abre a ficha." +
    (expanded
      ? " Mais e menos ajustam o zoom. Shift e setas deslocam a planta."
      : "");
  return (
    <div className="if-plan-canvas" data-expanded={expanded}>
      <div className="if-h-plot" data-zoomed={expanded && camera.zoom > 1}>
        <button
          type="button"
          aria-label={
            (expanded ? "Planta ampliada. " : "Prévia da planta. ") +
            description
          }
          aria-describedby={id + "caption"}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onLostPointerCapture={(event) => {
            if (event.target === event.currentTarget) end(event);
          }}
          onPointerLeave={() => {
            setHover(null);
            if (!drag.current?.moved) drag.current = null;
          }}
          onKeyDown={keys}
          onBlur={() => {
            setHover(null);
            step(undefined);
          }}
          onClick={(e) => {
            if (suppressClick.current && e.detail !== 0) return;
            const code =
              getCode(e.target) ??
              (e.detail === 0 ? (current ?? all[0])?.code : undefined);
            if (code) open(code);
          }}
        >
          <svg
            ref={svg}
            style={{ "--plan-marker-scale": markerScale } as CSSProperties}
            aria-hidden="true"
            viewBox={[
              camera.x - width / 2,
              camera.y - height / 2,
              width,
              height,
            ].join(" ")}
          >
            <Underlay frame={frame} />
            {powerStations && (
              <Suspense fallback={null}>
                <PowerLines points={powerStations} />
              </Suspense>
            )}
            <Geometry points={points} routes={routes} id={id} />
            {current &&
              ("xz" in current ? (
                <circle
                  cx={current.xz[0]}
                  cy={current.xz[1]}
                  r={3.35 * markerScale}
                  fill="#d9f5ff30"
                  stroke="#fff"
                  strokeWidth=".4"
                  strokeDasharray=".8 .42"
                  pointerEvents="none"
                />
              ) : (
                <polyline
                  points={current.path.map((p) => p.join(",")).join(" ")}
                  stroke="#fff"
                  fill="none"
                  strokeWidth=".9"
                  pointerEvents="none"
                />
              ))}
          </svg>
        </button>
        <span aria-live="polite" id={id + "caption"}>
          {current?.label}
        </span>
      </div>
      {expanded && (
        <div
          className="if-sheet-tools"
          role="group"
          aria-label="Enquadramento da planta"
        >
          <button
            type="button"
            aria-label="Reduzir zoom"
            onClick={() => magnify(0.5)}
            disabled={camera.zoom === 1}
          >
            <Minus size={18} />
          </button>
          <output aria-label="Zoom">{camera.zoom * 100}%</output>
          <button
            type="button"
            aria-label="Aumentar zoom"
            onClick={() => magnify(2)}
            disabled={camera.zoom === 16}
          >
            <Plus size={18} />
          </button>
          <button
            type="button"
            aria-label="Enquadrar planta"
            title="Enquadrar planta"
            onClick={() => center(full.cx, full.cy, 1)}
          >
            <Scan size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
