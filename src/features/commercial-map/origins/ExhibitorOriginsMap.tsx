import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { Compass, Minus, Plus, Route as RouteIcon, Share2 } from 'lucide-react';
import {
  BRAZIL_STATE_MESHES,
  IBGE_CARTOGRAPHY_METADATA,
  WORLD_LAND_CONTEXT_PATH,
} from './data/brazilCartography';
import {
  buildGeodesicArcPath,
  buildRoadRoutePath,
  clampViewBox,
  clusterProjectedMunicipalities,
  computeMarkerRadiusPx,
  computePresetViewBox,
  FENASOJA_PARK_COORDS,
  projectLngLat,
  selectEditorialLabels,
  viewBoxFromGeoBounds,
  type MapViewBox,
  type MunicipalityCluster,
  type ProjectedMunicipalityNode,
} from './projection';
import type {
  MunicipalityOriginSummary,
  OriginRoadRoutesPayload,
  OriginsConnectionMethod,
  OriginsFramePreset,
  OriginsHeadquarters,
  OriginsReadingMode,
  OriginsRoadCoverage,
} from './types';

export interface ExhibitorOriginsMapProps {
  municipalities: readonly MunicipalityOriginSummary[];
  headquarters: OriginsHeadquarters;
  mode: OriginsReadingMode;
  connectionMethod: OriginsConnectionMethod;
  onConnectionMethodChange: (method: OriginsConnectionMethod) => void;
  selectedIbgeCode: string | null;
  hoveredIbgeCode: string | null;
  selectedUf: string;
  onSelectMunicipality: (ibgeCode: string | null) => void;
  onHoverMunicipality: (ibgeCode: string | null) => void;
  frameRequest: { preset: OriginsFramePreset; nonce: number };
  onPresetClick: (preset: OriginsFramePreset) => void;
  roadRoutes?: OriginRoadRoutesPayload | null;
  roadRoutesLoading?: boolean;
  roadRoutesError?: string | null;
  roadCoverage: OriginsRoadCoverage;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function formatKm(km: number | null | undefined): string {
  if (km === null || km === undefined || !Number.isFinite(km)) return '—';
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(km)} km`;
}

function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return null;
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} min`;
  return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
}

export function ExhibitorOriginsMap({
  municipalities,
  headquarters,
  mode,
  connectionMethod,
  onConnectionMethodChange,
  selectedIbgeCode,
  hoveredIbgeCode,
  selectedUf,
  onSelectMunicipality,
  onHoverMunicipality,
  frameRequest,
  onPresetClick,
  roadRoutes,
  roadRoutesLoading = false,
  roadRoutesError = null,
  roadCoverage,
}: ExhibitorOriginsMapProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 960, height: 640 });
  const aspectRatio = stageSize.width / Math.max(1, stageSize.height);

  const [viewBox, setViewBox] = useState<MapViewBox>(() =>
    computePresetViewBox('sul-sp', municipalities, 960 / 640),
  );
  const viewBoxRef = useRef(viewBox);
  viewBoxRef.current = viewBox;

  const animFrameRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startViewBox: MapViewBox;
    moved: boolean;
  } | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; viewBox: MapViewBox } | null>(null);

  const [isDragging, setIsDragging] = useState(false);

  // Track stage size for exact 1:1 viewBox aspect ratio (zero letterboxing or distortion).
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setStageSize((prev) => {
          if (Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1) return prev;
          return { width: rect.width, height: rect.height };
        });
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keep viewBox aspect ratio synchronized when container resizes (e.g. mobile orientation / window resize).
  useEffect(() => {
    setViewBox((current) => {
      const cx = current.x + current.width / 2;
      const cy = current.y + current.height / 2;
      const nextHeight = current.width / Math.max(0.25, aspectRatio);
      return clampViewBox({ x: cx - current.width / 2, y: cy - nextHeight / 2, width: current.width, height: nextHeight });
    });
  }, [aspectRatio]);

  const animateViewBoxTo = useCallback((target: MapViewBox) => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    const clampedTarget = clampViewBox(target);
    if (prefersReducedMotion()) {
      setViewBox(clampedTarget);
      return;
    }
    const start = viewBoxRef.current;
    const duration = 260;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Cubic ease-out — calm, restrained, zero overshoot.
      const eased = 1 - (1 - t) ** 3;
      setViewBox({
        x: start.x + (clampedTarget.x - start.x) * eased,
        y: start.y + (clampedTarget.y - start.y) * eased,
        width: start.width + (clampedTarget.width - start.width) * eased,
        height: start.height + (clampedTarget.height - start.height) * eased,
      });
      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
      }
    };
    animFrameRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => () => {
    if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current);
  }, []);

  // Apply explicit framing preset requests (initial Sul + SP, RS, Brasil, Enquadrar origens).
  const lastAppliedNonceRef = useRef(-1);
  useEffect(() => {
    if (frameRequest.nonce === lastAppliedNonceRef.current) return;
    lastAppliedNonceRef.current = frameRequest.nonce;
    const target = computePresetViewBox(frameRequest.preset, municipalities, aspectRatio);
    if (frameRequest.nonce === 0) {
      setViewBox(clampViewBox(target));
    } else {
      animateViewBoxTo(target);
    }
  }, [frameRequest, municipalities, aspectRatio, animateViewBoxTo]);

  // Project Santa Rosa Parque de Exposições target point.
  const parkPoint = useMemo(
    () => projectLngLat(headquarters.parkLng || FENASOJA_PARK_COORDS.lng, headquarters.parkLat || FENASOJA_PARK_COORDS.lat),
    [headquarters.parkLat, headquarters.parkLng],
  );

  // Project all municipalities in the active slice.
  const projectedNodes = useMemo<ProjectedMunicipalityNode[]>(() => {
    return municipalities.map((municipality) => {
      const pt = projectLngLat(municipality.lng, municipality.lat);
      const screenX = ((pt.x - viewBox.x) / viewBox.width) * stageSize.width;
      const screenY = ((pt.y - viewBox.y) / viewBox.height) * stageSize.height;
      return {
        municipality,
        x: pt.x,
        y: pt.y,
        screenX,
        screenY,
        radiusPx: computeMarkerRadiusPx(municipality.cnpjCount, municipality.isHeadquarters),
      };
    });
  }, [municipalities, viewBox, stageSize]);

  // Far-zoom clustering (only at distant zoom, never swallowing HQ or selected municipality).
  const { singles, clusters } = useMemo(
    () => clusterProjectedMunicipalities(projectedNodes, viewBox.width, selectedIbgeCode),
    [projectedNodes, viewBox.width, selectedIbgeCode],
  );

  // Deterministic collision-free editorial labels.
  const editorialLabels = useMemo(
    () =>
      selectEditorialLabels(
        singles,
        selectedIbgeCode,
        stageSize.width,
        stageSize.height,
        stageSize.width < 540 ? 4 : 7,
      ),
    [singles, selectedIbgeCode, stageSize.width, stageSize.height],
  );

  // Geodesic arcs for all external municipalities (never a self-route from Santa Rosa).
  const geodesicArcs = useMemo(() => {
    if (mode !== 'connections' || connectionMethod !== 'geodesic') return [];
    return municipalities
      .filter((m) => !m.isHeadquarters)
      .map((m) => {
        const origin = projectLngLat(m.lng, m.lat);
        const { d, approxLength } = buildGeodesicArcPath(origin, parkPoint);
        return { ibgeCode: m.ibgeCode, d, approxLength };
      });
  }, [mode, connectionMethod, municipalities, parkPoint]);

  // Server-cached road polylines filtered to the active municipalities slice.
  const roadPolylines = useMemo(() => {
    if (mode !== 'connections' || connectionMethod !== 'road' || !roadRoutes?.routes?.length) return [];
    const activeSet = new Set(municipalities.filter((m) => !m.isHeadquarters).map((m) => m.ibgeCode));
    return roadRoutes.routes
      .filter((r) => activeSet.has(r.ibgeCode) && r.coordinates.length >= 2)
      .map((r) => {
        const { d, approxLength } = buildRoadRoutePath(r.coordinates);
        return {
          ibgeCode: r.ibgeCode,
          d,
          approxLength,
          distanceKm: r.distanceKm,
          durationSeconds: r.durationSeconds,
        };
      });
  }, [mode, connectionMethod, roadRoutes, municipalities]);

  // Dynamic screen-constant dot pattern sizing so the matte dot grid always looks editorial and crisp.
  const unitsPerPx = viewBox.width / Math.max(320, stageSize.width);
  const dotPitch = Math.max(0.5, unitsPerPx * 5.6);
  const dotRadius = dotPitch * 0.2;
  const worldDotPitch = dotPitch * 1.35;
  const worldDotRadius = worldDotPitch * 0.17;
  const showWorldContext = viewBox.width > 520;
  const showUfLabels = viewBox.width < 1500;

  const focusedIbgeCode = hoveredIbgeCode ?? selectedIbgeCode;
  const hoveredNode = useMemo(
    () => (hoveredIbgeCode ? projectedNodes.find((n) => n.municipality.ibgeCode === hoveredIbgeCode) ?? null : null),
    [hoveredIbgeCode, projectedNodes],
  );

  // Zoom helper anchored at a viewport coordinate (0..1 normalized).
  const zoomAt = useCallback((factor: number, normX = 0.5, normY = 0.5, animate = false) => {
    const current = viewBoxRef.current;
    const nextW = current.width * factor;
    const nextH = current.height * factor;
    const anchorX = current.x + current.width * normX;
    const anchorY = current.y + current.height * normY;
    const target = clampViewBox({
      x: anchorX - nextW * normX,
      y: anchorY - nextH * normY,
      width: nextW,
      height: nextH,
    });
    if (animate) animateViewBoxTo(target);
    else setViewBox(target);
  }, [animateViewBoxTo]);

  const handleWheel = useCallback(
    (event: ReactWheelEvent<HTMLDivElement>) => {
      if (event.ctrlKey) return; // Allow browser zoom smoothly
      event.preventDefault();
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const normX = (event.clientX - rect.left) / rect.width;
      const normY = (event.clientY - rect.top) / rect.height;
      const factor = event.deltaY > 0 ? 1.16 : 0.86;
      zoomAt(factor, normX, normY, false);
    },
    [zoomAt],
  );

  const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as Element)?.closest('button, [data-map-interactive="true"]')) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist: Math.max(10, dist), viewBox: viewBoxRef.current };
      dragStateRef.current = null;
      return;
    }

    dragStateRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startViewBox: viewBoxRef.current,
      moved: false,
    };
  }, []);

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(event.pointerId)) {
      activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const scale = pinchStartRef.current.dist / dist;
      const base = pinchStartRef.current.viewBox;
      const cx = base.x + base.width / 2;
      const cy = base.y + base.height / 2;
      const nextW = base.width * scale;
      const nextH = base.height * scale;
      setViewBox(clampViewBox({ x: cx - nextW / 2, y: cy - nextH / 2, width: nextW, height: nextH }));
      return;
    }

    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dxPx = event.clientX - drag.startClientX;
    const dyPx = event.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dxPx, dyPx) < 4) return;
    drag.moved = true;
    setIsDragging(true);

    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const dxUnits = (dxPx / rect.width) * drag.startViewBox.width;
    const dyUnits = (dyPx / rect.height) * drag.startViewBox.height;
    setViewBox(
      clampViewBox({
        ...drag.startViewBox,
        x: drag.startViewBox.x - dxUnits,
        y: drag.startViewBox.y - dyUnits,
      }),
    );
  }, []);

  const handlePointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(event.pointerId);
    if (activePointersRef.current.size < 2) pinchStartRef.current = null;
    if (dragStateRef.current?.pointerId === event.pointerId) {
      dragStateRef.current = null;
      setIsDragging(false);
    }
  }, []);

  const handleClusterClick = useCallback(
    (cluster: MunicipalityCluster) => {
      const spanLng = Math.max(1.2, cluster.bounds.maxLng - cluster.bounds.minLng);
      const spanLat = Math.max(1.1, cluster.bounds.maxLat - cluster.bounds.minLat);
      const cx = (cluster.bounds.minLng + cluster.bounds.maxLng) / 2;
      const cy = (cluster.bounds.minLat + cluster.bounds.maxLat) / 2;
      const target = viewBoxFromGeoBounds(
        {
          minLng: cx - spanLng / 2,
          maxLng: cx + spanLng / 2,
          minLat: cy - spanLat / 2,
          maxLat: cy + spanLat / 2,
        },
        aspectRatio,
        0.35,
      );
      animateViewBoxTo(target);
    },
    [aspectRatio, animateViewBoxTo],
  );

  const handleMarkerKeyDown = useCallback(
    (event: ReactKeyboardEvent, ibgeCode: string) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelectMunicipality(ibgeCode);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        onSelectMunicipality(null);
      }
    },
    [onSelectMunicipality],
  );

  const activeExternalCount = municipalities.filter((m) => !m.isHeadquarters).length;
  const coveredInSlice =
    roadRoutes?.routes.filter((r) => municipalities.some((m) => !m.isHeadquarters && m.ibgeCode === r.ibgeCode)).length ??
    roadCoverage.coveredExternalMunicipalities;

  return (
    <div
      ref={stageRef}
      className={`origins-map-stage${isDragging ? ' is-dragging' : ''}`}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      data-reading-mode={mode}
      data-connection-method={connectionMethod}
      aria-label="Mapa editorial de origem dos expositores da Fenasoja 2028"
    >
      {/* Layer 1 + 2 + 3: Geographic SVG in exact Web Mercator viewBox */}
      <svg
        className="origins-map-geo-svg"
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          {/* Matte cartographic dot matrix for Brazil (IBGE landmass) */}
          <pattern
            id="origins-br-dot-matrix"
            width={dotPitch}
            height={dotPitch}
            patternUnits="userSpaceOnUse"
          >
            <circle
              cx={dotPitch / 2}
              cy={dotPitch / 2}
              r={dotRadius}
              fill="#466387"
              fillOpacity="0.68"
            />
          </pattern>

          {/* Faint atmospheric dot matrix for surrounding continents at wide zoom */}
          <pattern
            id="origins-world-dot-matrix"
            width={worldDotPitch}
            height={worldDotPitch}
            patternUnits="userSpaceOnUse"
          >
            <circle
              cx={worldDotPitch / 2}
              cy={worldDotPitch / 2}
              r={worldDotRadius}
              fill="#273a54"
              fillOpacity="0.52"
            />
          </pattern>

          <clipPath id="origins-br-clip">
            {BRAZIL_STATE_MESHES.map((st) => (
              <path key={st.uf} d={st.d} />
            ))}
          </clipPath>

          {showWorldContext && (
            <clipPath id="origins-world-clip">
              <path d={WORLD_LAND_CONTEXT_PATH} />
            </clipPath>
          )}
        </defs>

        {/* Subtle world landmass silhouette (contextual only at far zoom) */}
        {showWorldContext && (
          <g className="origins-map-world-layer">
            <path d={WORLD_LAND_CONTEXT_PATH} fill="#071120" fillOpacity="0.55" />
            <rect
              x={viewBox.x}
              y={viewBox.y}
              width={viewBox.width}
              height={viewBox.height}
              fill="url(#origins-world-dot-matrix)"
              clipPath="url(#origins-world-clip)"
            />
          </g>
        )}

        {/* Layer 1: Brazil landmass base + matte regular dot matrix */}
        <g className="origins-map-land-layer">
          {BRAZIL_STATE_MESHES.map((st) => {
            const highlightedUf = selectedUf !== '' && st.uf === selectedUf;
            return (
              <path
                key={st.uf}
                d={st.d}
                fill={highlightedUf ? '#10243d' : '#091527'}
                fillOpacity={highlightedUf ? 0.92 : 0.85}
              />
            );
          })}
          <rect
            x={viewBox.x}
            y={viewBox.y}
            width={viewBox.width}
            height={viewBox.height}
            fill="url(#origins-br-dot-matrix)"
            clipPath="url(#origins-br-clip)"
          />
        </g>

        {/* Layer 2: Subtle IBGE state boundaries */}
        <g className="origins-map-borders-layer">
          {BRAZIL_STATE_MESHES.map((st) => {
            const isActiveUf = selectedUf !== '' && st.uf === selectedUf;
            return (
              <path
                key={st.uf}
                d={st.d}
                fill="none"
                stroke={isActiveUf ? 'rgba(45, 212, 191, 0.55)' : 'rgba(134, 168, 206, 0.22)'}
                strokeWidth={isActiveUf ? 1.35 : 0.85}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </g>

        {/* Layer 3: Connections to Santa Rosa (Geodesic arcs OR server-cached Road Routes) */}
        {mode === 'connections' && connectionMethod === 'geodesic' && (
          <g className="origins-map-connections-layer">
            {geodesicArcs.map((arc) => {
              const isFocused = focusedIbgeCode === arc.ibgeCode;
              const dimmed = Boolean(focusedIbgeCode) && !isFocused;
              return (
                <g key={arc.ibgeCode} className="origins-connection-item">
                  {isFocused && (
                    <path
                      d={arc.d}
                      fill="none"
                      stroke="rgba(45, 212, 191, 0.24)"
                      strokeWidth={6}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  <path
                    d={arc.d}
                    className={`origins-connection-path${isFocused ? ' is-focused' : ''}`}
                    fill="none"
                    stroke={isFocused ? '#2dd4bf' : '#7dd3fc'}
                    strokeOpacity={isFocused ? 0.96 : dimmed ? 0.12 : 0.36}
                    strokeWidth={isFocused ? 2.2 : 1.05}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </g>
        )}

        {mode === 'connections' && connectionMethod === 'road' && (
          <g className="origins-map-connections-layer origins-map-connections-layer--road">
            {roadPolylines.map((route) => {
              const isFocused = focusedIbgeCode === route.ibgeCode;
              const dimmed = Boolean(focusedIbgeCode) && !isFocused;
              return (
                <g key={route.ibgeCode} className="origins-connection-item">
                  {isFocused && (
                    <path
                      d={route.d}
                      fill="none"
                      stroke="rgba(249, 193, 33, 0.24)"
                      strokeWidth={6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  <path
                    d={route.d}
                    className={`origins-connection-path${isFocused ? ' is-focused' : ''}`}
                    fill="none"
                    stroke={isFocused ? '#f9c121' : '#5eead4'}
                    strokeOpacity={isFocused ? 0.98 : dimmed ? 0.12 : 0.42}
                    strokeWidth={isFocused ? 2.35 : 1.15}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </g>
        )}
      </svg>

      {/* Layer 4: Screen-space crisp markers, UF micro-labels, clusters & selective editorial labels */}
      <svg
        className="origins-map-overlay-svg"
        viewBox={`0 0 ${stageSize.width} ${stageSize.height}`}
        width={stageSize.width}
        height={stageSize.height}
        role="group"
        aria-label="Marcadores de municípios expositores"
      >
        {/* Subtle UF codes */}
        {showUfLabels && (
          <g className="origins-uf-labels" aria-hidden="true">
            {BRAZIL_STATE_MESHES.map((st) => {
              const sx = ((st.labelX - viewBox.x) / viewBox.width) * stageSize.width;
              const sy = ((st.labelY - viewBox.y) / viewBox.height) * stageSize.height;
              if (sx < 14 || sx > stageSize.width - 14 || sy < 14 || sy > stageSize.height - 14) return null;
              const active = selectedUf === st.uf;
              return (
                <text
                  key={st.uf}
                  x={sx}
                  y={sy}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={`origins-uf-label${active ? ' is-active' : ''}`}
                >
                  {st.uf}
                </text>
              );
            })}
          </g>
        )}

        {/* Far-zoom clusters (always labeled as municipalities, never as companies) */}
        {clusters.map((cluster) => (
          <g
            key={cluster.id}
            transform={`translate(${cluster.screenX}, ${cluster.screenY})`}
            className="origins-cluster-node"
            data-map-interactive="true"
            role="button"
            tabIndex={0}
            aria-label={`Agrupamento de ${cluster.municipalityCount} municípios (${cluster.cnpjCount} CNPJs). Pressione Enter para ampliar.`}
            onClick={() => handleClusterClick(cluster)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleClusterClick(cluster);
              }
            }}
          >
            <circle r={20} fill="transparent" />
            <polygon
              points="0,-13 11.2,-6.5 11.2,6.5 0,13 -11.2,6.5 -11.2,-6.5"
              fill="#0c1c33"
              stroke="#7dd3c8"
              strokeWidth={1.35}
            />
            <text y={-1} textAnchor="middle" dominantBaseline="central" className="origins-cluster-count">
              {cluster.municipalityCount}
            </text>
            <text y={7.5} textAnchor="middle" className="origins-cluster-sub">
              mun.
            </text>
          </g>
        ))}

        {/* Individual municipality markers (non-selected first, then HQ, then selected on top) */}
        {[...singles]
          .sort((a, b) => {
            const rank = (n: ProjectedMunicipalityNode) =>
              n.municipality.ibgeCode === selectedIbgeCode ? 3 : n.municipality.isHeadquarters ? 2 : 1;
            return rank(a) - rank(b);
          })
          .map((node) => {
            const { municipality, screenX, screenY, radiusPx } = node;
            if (
              screenX < -24 ||
              screenX > stageSize.width + 24 ||
              screenY < -24 ||
              screenY > stageSize.height + 24
            ) {
              return null;
            }
            const isSelected = municipality.ibgeCode === selectedIbgeCode;
            const isHovered = municipality.ibgeCode === hoveredIbgeCode;
            const isHq = municipality.isHeadquarters;
            const missingRoad =
              mode === 'connections' && connectionMethod === 'road' && !isHq && !municipality.hasRoadRoute;

            return (
              <g
                key={municipality.ibgeCode}
                transform={`translate(${screenX}, ${screenY})`}
                className={`origins-marker-node${isHq ? ' is-hq' : ''}${isSelected ? ' is-selected' : ''}${isHovered ? ' is-hovered' : ''}${missingRoad ? ' is-missing-road' : ''}`}
                data-map-interactive="true"
                data-ibge-code={municipality.ibgeCode}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${municipality.name}/${municipality.uf}${isHq ? ' (Sede da Fenasoja)' : ''} — ${municipality.cnpjCount} ${municipality.cnpjCount === 1 ? 'CNPJ' : 'CNPJs'}, ${municipality.lotCount} ${municipality.lotCount === 1 ? 'lote' : 'lotes'}${!isHq ? `, ${formatKm(connectionMethod === 'road' && municipality.roadDistanceKm !== null ? municipality.roadDistanceKm : municipality.geodesicDistanceKm)} até Santa Rosa` : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMunicipality(municipality.ibgeCode);
                }}
                onMouseEnter={() => onHoverMunicipality(municipality.ibgeCode)}
                onMouseLeave={() => onHoverMunicipality(null)}
                onFocus={() => onHoverMunicipality(municipality.ibgeCode)}
                onBlur={() => onHoverMunicipality(null)}
                onKeyDown={(e) => handleMarkerKeyDown(e, municipality.ibgeCode)}
              >
                {/* Comfortable invisible touch/click hit target (>= 36px diameter) */}
                <circle r={Math.max(18, radiusPx + 10)} fill="transparent" />

                {/* Selection reticle (distinct shape + ticks, never color-only) */}
                {isSelected && (
                  <g className="origins-marker-reticle" aria-hidden="true">
                    <circle
                      r={radiusPx + 7}
                      fill="rgba(8, 157, 126, 0.14)"
                      stroke="#2dd4bf"
                      strokeWidth={1.6}
                    />
                    <line x1={0} y1={-(radiusPx + 11)} x2={0} y2={-(radiusPx + 7)} stroke="#2dd4bf" strokeWidth={1.4} />
                    <line x1={0} y1={radiusPx + 7} x2={0} y2={radiusPx + 11} stroke="#2dd4bf" strokeWidth={1.4} />
                    <line x1={-(radiusPx + 11)} y1={0} x2={-(radiusPx + 7)} y2={0} stroke="#2dd4bf" strokeWidth={1.4} />
                    <line x1={radiusPx + 7} y1={0} x2={radiusPx + 11} y2={0} stroke="#2dd4bf" strokeWidth={1.4} />
                  </g>
                )}

                {isHq ? (
                  /* Santa Rosa Headquarters: Gold Fenasoja diamond-octagon emblem */
                  <g aria-hidden="true">
                    <circle
                      r={radiusPx + 5.5}
                      fill="rgba(249, 193, 33, 0.14)"
                      stroke="rgba(249, 193, 33, 0.45)"
                      strokeWidth={1.1}
                    />
                    <polygon
                      points={`0,${-(radiusPx + 1.5)} ${radiusPx + 1.5},0 0,${radiusPx + 1.5} ${-(radiusPx + 1.5)},0`}
                      fill="#f9c121"
                      stroke="#071326"
                      strokeWidth={1.8}
                    />
                    <circle r={2.3} fill="#071326" />
                  </g>
                ) : (
                  /* Data municipality marker: distinct high-contrast ring + core (never confused with matte dots) */
                  <g aria-hidden="true">
                    <circle
                      r={radiusPx + 2.2}
                      fill={isSelected ? 'rgba(45, 212, 191, 0.25)' : 'rgba(232, 242, 250, 0.14)'}
                    />
                    <circle
                      r={radiusPx}
                      fill={isSelected ? '#2dd4bf' : isHovered ? '#ffffff' : '#e6f1f8'}
                      stroke={isSelected ? '#042f2e' : '#081526'}
                      strokeWidth={1.6}
                      strokeDasharray={missingRoad ? '2 1.5' : undefined}
                    />
                    {radiusPx >= 6 && (
                      <circle
                        r={Math.max(1.4, radiusPx * 0.28)}
                        fill={isSelected ? '#042f2e' : '#122640'}
                      />
                    )}
                  </g>
                )}
              </g>
            );
          })}

        {/* Selective editorial labels (collision-free; HQ + selected + top poles) */}
        <g className="origins-editorial-labels" aria-hidden="true">
          {editorialLabels.map((lbl) => {
            const x = lbl.screenX + lbl.offsetX;
            const y = lbl.screenY + lbl.offsetY;
            const text = `${lbl.name}`;
            const countText = String(lbl.cnpjCount);
            const approxW = Math.min(184, Math.max(76, text.length * 6.5 + countText.length * 7 + 26));
            const boxX = lbl.anchor === 'start' ? x : x - approxW;
            const boxY = y - 11.5;

            return (
              <g
                key={lbl.ibgeCode}
                className={`origins-label-pill${lbl.isHeadquarters ? ' is-hq' : ''}${lbl.isSelected ? ' is-selected' : ''}`}
                onClick={() => onSelectMunicipality(lbl.ibgeCode)}
                data-map-interactive="true"
                style={{ cursor: 'pointer' }}
              >
                <line
                  x1={lbl.screenX}
                  y1={lbl.screenY}
                  x2={lbl.anchor === 'start' ? boxX : boxX + approxW}
                  y2={y}
                  stroke={
                    lbl.isSelected
                      ? 'rgba(45, 212, 191, 0.65)'
                      : lbl.isHeadquarters
                        ? 'rgba(249, 193, 33, 0.65)'
                        : 'rgba(182, 206, 232, 0.35)'
                  }
                  strokeWidth={1}
                />
                <rect
                  x={boxX}
                  y={boxY}
                  width={approxW}
                  height={23}
                  rx={6}
                  className="origins-label-pill__bg"
                />
                <text
                  x={boxX + 8}
                  y={y + 0.5}
                  dominantBaseline="central"
                  className="origins-label-pill__name"
                >
                  {text}
                </text>
                <text
                  x={boxX + approxW - 8}
                  y={y + 0.5}
                  textAnchor="end"
                  dominantBaseline="central"
                  className="origins-label-pill__count"
                >
                  {countText}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Hover editorial tooltip for any municipality not already expanded */}
      {hoveredNode && hoveredNode.municipality.ibgeCode !== selectedIbgeCode && (
        <div
          className="origins-map-tooltip"
          style={{
            left: `${Math.min(Math.max(hoveredNode.screenX, 110), stageSize.width - 110)}px`,
            top: `${Math.max(hoveredNode.screenY - 18, 54)}px`,
          }}
          role="presentation"
        >
          <div className="origins-map-tooltip__title">
            <strong>
              {hoveredNode.municipality.name}/{hoveredNode.municipality.uf}
            </strong>
            {hoveredNode.municipality.isHeadquarters && <span className="origins-map-tooltip__hq">Sede</span>}
          </div>
          <div className="origins-map-tooltip__meta">
            <span>
              {hoveredNode.municipality.cnpjCount}{' '}
              {hoveredNode.municipality.cnpjCount === 1 ? 'CNPJ' : 'CNPJs'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {hoveredNode.municipality.lotCount}{' '}
              {hoveredNode.municipality.lotCount === 1 ? 'lote' : 'lotes'}
            </span>
            {!hoveredNode.municipality.isHeadquarters && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {connectionMethod === 'road' && hoveredNode.municipality.roadDistanceKm !== null
                    ? `${formatKm(hoveredNode.municipality.roadDistanceKm)} (rod.)`
                    : `${formatKm(hoveredNode.municipality.geodesicDistanceKm)} (linha reta)`}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Top-left floating mode banner (method switch in Connections mode + honest coverage indicator) */}
      {mode === 'connections' && (
        <div className="origins-map-connections-bar" data-map-interactive="true">
          <div className="origins-map-method-switch" role="group" aria-label="Método das conexões até Santa Rosa">
            <button
              type="button"
              aria-pressed={connectionMethod === 'geodesic'}
              onClick={() => onConnectionMethodChange('geodesic')}
            >
              <Share2 aria-hidden="true" />
              <span>Conexões geográficas</span>
            </button>
            <button
              type="button"
              aria-pressed={connectionMethod === 'road'}
              onClick={() => onConnectionMethodChange('road')}
            >
              <RouteIcon aria-hidden="true" />
              <span>Rotas rodoviárias</span>
            </button>
          </div>
          <p className="origins-map-method-caption" role="status">
            {connectionMethod === 'geodesic' ? (
              <>
                <strong>{activeExternalCount}</strong>{' '}
                {activeExternalCount === 1 ? 'conexão intermunicipal' : 'conexões intermunicipais'} até o Parque de
                Exposições · linha reta geodésica (esquemática, não representa estrada)
              </>
            ) : roadRoutesLoading ? (
              'Carregando geometrias rodoviárias armazenadas no servidor…'
            ) : roadRoutesError ? (
              <>
                Rotas rodoviárias indisponíveis no momento ({roadRoutesError}). As conexões geográficas seguem
                funcionais.
              </>
            ) : coveredInSlice === 0 && activeExternalCount > 0 ? (
              <>
                Cobertura rodoviária: <strong>0 de {activeExternalCount}</strong> origens sincronizadas. Provedor
                rodoviário ainda pendente de sincronização no servidor — sem traçado fictício.
              </>
            ) : (
              <>
                Cobertura rodoviária:{' '}
                <strong>
                  {coveredInSlice} de {activeExternalCount}
                </strong>{' '}
                {activeExternalCount === 1 ? 'origem externa' : 'origens externas'}
                {roadCoverage.provider ? ` · ${roadCoverage.provider}` : ''}
                {coveredInSlice < activeExternalCount
                  ? ` · ${activeExternalCount - coveredInSlice} sem rota${
                      roadRoutes?.missingMunicipalities.length
                        ? ` (${roadRoutes.missingMunicipalities
                            .slice(0, 3)
                            .map((m) => `${m.name}/${m.uf}`)
                            .join(', ')}${roadRoutes.missingMunicipalities.length > 3 ? ', …' : ''}; marcador tracejado, sem arco substituto)`
                        : ' (marcador tracejado, sem arco substituto)'
                    }`
                  : ' · trajetos estimados (perfil carro)'}
                {hoveredNode && !hoveredNode.municipality.isHeadquarters && hoveredNode.municipality.roadDurationSeconds
                  ? ` · ${hoveredNode.municipality.name}: ~${formatDuration(hoveredNode.municipality.roadDurationSeconds)}`
                  : ''}
              </>
            )}
          </p>
        </div>
      )}

      {/* Bottom-left: Framing presets + editorial legend + attribution */}
      <div className="origins-map-bottom-left" data-map-interactive="true">
        <div className="origins-frame-presets" role="group" aria-label="Enquadramentos cartográficos">
          <button type="button" onClick={() => onPresetClick('rs')}>
            RS
          </button>
          <button type="button" onClick={() => onPresetClick('sul-sp')}>
            Sul + SP
          </button>
          <button type="button" onClick={() => onPresetClick('brasil')}>
            Brasil inteiro
          </button>
        </div>
        <div className="origins-map-legend" aria-label="Legenda cartográfica">
          <span className="origins-legend-item">
            <i className="origins-legend-swatch origins-legend-swatch--hq" aria-hidden="true" />
            Sede · Santa Rosa
          </span>
          <span className="origins-legend-item">
            <i className="origins-legend-swatch origins-legend-swatch--city" aria-hidden="true" />
            Município com CNPJ
          </span>
          <span className="origins-legend-item">
            <i className="origins-legend-swatch origins-legend-swatch--selected" aria-hidden="true" />
            Selecionado
          </span>
          {clusters.length > 0 && (
            <span className="origins-legend-item">
              <i className="origins-legend-swatch origins-legend-swatch--cluster" aria-hidden="true" />
              Agrupamento (municípios)
            </span>
          )}
        </div>
        <p className="origins-map-attribution">
          {IBGE_CARTOGRAPHY_METADATA.source}
          {mode === 'connections' && connectionMethod === 'road' && roadCoverage.attribution
            ? ` · ${roadCoverage.attribution}`
            : ''}
        </p>
      </div>

      {/* Bottom-right: Zoom & fit controls */}
      <div className="origins-map-zoom-controls" data-map-interactive="true" role="group" aria-label="Controles de zoom do mapa">
        <button
          type="button"
          onClick={() => zoomAt(0.72, 0.5, 0.5, true)}
          aria-label="Aproximar mapa"
          title="Aproximar"
        >
          <Plus aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => zoomAt(1.38, 0.5, 0.5, true)}
          aria-label="Afastar mapa"
          title="Afastar"
        >
          <Minus aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onPresetClick('origens')}
          aria-label="Enquadrar origens filtradas"
          title="Enquadrar origens"
        >
          <Compass aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
