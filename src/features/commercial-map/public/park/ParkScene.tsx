import type { PublicMapLabelLayout } from '../../components/canvas/publicMapLabelLayout';
import { parkingConvexHull } from '../../utils/parkingGeometry';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ArrowUpRight, CarFront, Factory, Sprout, Warehouse } from 'lucide-react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { OrbitControls } from 'three-stdlib';
import { CommercialMapCanvas } from '../../components/canvas/CommercialMapCanvas';
import { useSalesStore } from '../../sales/useSalesSelection';
import { useCommercialMapStore } from '../../state/useCommercialMapStore';
import type { MapEntity } from '../../types';
import { claimCommercialMapBootVisit, releaseCommercialMapBootVisit } from '../../utils/performanceDiagnostics';
import { buildPavilionModuleCommercialIndex } from '../../utils/pavilionModuleCommercial';
import { toCanvasLot } from '../publicCanvasLot';
import type { PublicNavigation } from '../publicNavigation';
import { publicFocusBounds, type PublicExternalScenePolicy } from '../publicScenePolicy';
import { getPublicSoldCompanies } from '../publicSoldCompanies';
import { usePublicMapRenderState } from '../usePublicMapRenderState';
import { parkNumberOrder, scopeName, sectorNames, type ParkLot, type ParkShape } from './parkData';
import { parkAnchors, type ParkAnchor } from './parkWayfinding';
import { resolveLotIdentity } from '../../utils/lotIdentity';
import { formatAreaSqmLabel } from '../../utils/lotPricing2028';
import { publicAvailabilityLabel } from '../publicAvailability';

const EMPTY_MATCHES = new Set<string>();
const zoneLabels = {
  exporural: { Icon: Sprout, short: 'Exporural' },
  'industria-comercio-servicos-externo': { Icon: Factory, short: 'Indústria' },
  'espaco-automovel': { Icon: CarFront, short: 'Automóvel' },
};
const PAVILION_CAPTION_WIDTH = 94;
const PAVILION_CAPTION_HEIGHT = 26;
const ZONE_WIDTH = 162;
const ZONE_HEIGHT = 38;
const ZONE_CHIP_WIDTH = 96;
const ZONE_CHIP_HEIGHT = 14;
type PoseRef = MutableRefObject<PublicNavigation | null>;
interface Props {
  active: boolean;
  preparing: boolean;
  exterior: { shapes: ParkShape[]; lots: ParkLot[] } | null;
  shapes: ParkShape[];
  lots: ParkLot[];
  inside: boolean;
  scope: string | null;
  selected: string | null;
  camera: PoseRef;
  origin: string | null;
  focusOrigin: MutableRefObject<boolean>;
  refit: number;
  onSelect: (lot: ParkLot) => void;
  onEnter: (slug: string) => void;
  onExplore: (slug: string) => void;
  onReady: () => void;
  onFailure: () => void;
}
// The canvas consumes its ordinary cadastral entity type. Decorative bodies
// have only a cartographic identity, a silhouette and native material/model keys.
function entitiesForScene(shapes: ParkShape[]): MapEntity[] {
  return shapes.map((shape) => ({
    segmentId:
      shape.scope === 'industria-comercio-servicos-externo'
        ? 'industria-comercio-servicos'
        : shape.scope && shape.kind === 'SELLABLE_LOT'
          ? shape.scope
          : null,
    segmentSource: 'database',
    id: shape.id,
    projectId: 'public-park',
    layerId: shape.kind,
    parentEntityId: shape.parent ?? null,
    publicIdentifier: shape.code,
    name: shape.label ?? (shape.roof ? scopeName(shape.roof) : shape.code),
    description: null,
    classification: shape.kind,
    verificationStatus: 'VERIFIED',
    isArchived: false,
    isSellable: shape.kind === 'SELLABLE_LOT' || shape.kind === 'INTERNAL_STAND',
    metadata: {
      ...(shape.anchor && { labelAnchor: shape.anchor }),
      ...(shape.outline && { renderMode: 'outline' }),
      ...(shape.cadGrid && { cartographicAreaOnly: true }),
      ...(shape.rural && { areaCode: 'EXPORURAL' }),
      ...(shape.revised && { geometryRevision: '2028-exporural-public' }),
      ...(shape.kind === 'INTERNAL_STAND' && { pavilionPublicIdentifier: shape.code.split('-M')[0] }),
    },
    geometry: {
      id: null,
      type: 'Polygon',
      coordinates: shape.rings,
      elevation: shape.elevation ?? 0,
      extrusionHeight: shape.height ?? 0,
      rotation: shape.rotation ?? 0,
      geometryVersion: 1,
      calibrationVersion: null,
    },
  }));
}

function OverlayProjection({
  anchors,
  nodes,
  cameraRef,
  origin,
  focusOrigin,
  onPresented,
  layout,
}: {
  layout?: PublicMapLabelLayout;
  anchors: ParkAnchor[];
  nodes: MutableRefObject<Map<string, HTMLElement>>;
  cameraRef: PoseRef;
  origin: string | null;
  focusOrigin: MutableRefObject<boolean>;
  onPresented: () => void;
}) {
  const presented = useRef<PoseRef | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    if (!layout) return;
    const unregister = layout.register('entrances', (frame) => {
      for (const anchor of anchors) {
        const node = nodes.current.get(anchor.slug);
        if (!node) continue;
        const screen = anchor.fit(anchor.position, frame.projection, frame.width, frame.height);
        const restoreFocus = anchor.entrance && focusOrigin.current && origin === anchor.slug;
        if (!screen || screen.clearance < (anchor.entrance ? 7 : 4)) {
          node.dataset.fit = 'hidden';
          if (restoreFocus) {
            node.focus({ preventScroll: true });
            focusOrigin.current = false;
          }
          continue;
        }
        const { x, y, clearance } = screen;
        const diameter = Math.floor(Math.min(anchor.entrance ? 38 : 22, clearance * 1.73));
        const tapSize = Math.floor(Math.min(44, clearance * 1.85));
        const caption = anchor.entrance && screen.fitsBox(PAVILION_CAPTION_WIDTH / 2, PAVILION_CAPTION_HEIGHT / 2);
        const card = !anchor.entrance && screen.fitsBox(ZONE_WIDTH / 2, ZONE_HEIGHT / 2);
        const chip = !anchor.entrance && !card && screen.fitsBox(ZONE_CHIP_WIDTH / 2, ZONE_CHIP_HEIGHT / 2);
        const width = caption ? PAVILION_CAPTION_WIDTH : card ? ZONE_WIDTH : chip ? ZONE_CHIP_WIDTH : diameter;
        const height = caption ? PAVILION_CAPTION_HEIGHT : card ? ZONE_HEIGHT : chip ? ZONE_CHIP_HEIGHT : diameter;
        const rect = { x0: x - width / 2, y0: y - height / 2, x1: x + width / 2, y1: y + height / 2 };
        const occupied = frame.isOccupied(rect);
        node.dataset.fit = occupied ? 'hidden' : caption ? 'caption' : card ? 'card' : chip ? 'chip' : 'marker';
        node.style.setProperty('--pin-size', diameter + 'px');
        node.style.setProperty('--pin-target', Math.max(diameter, tapSize) + 'px');
        node.style.setProperty('--pin-x', Math.round(x) + 'px');
        node.style.setProperty('--pin-y', Math.round(y) + 'px');
        if (!occupied) frame.reserve(rect);
        if (restoreFocus) {
          node.focus({ preventScroll: true });
          focusOrigin.current = false;
        }
      }
    });
    invalidate();
    return unregister;
  }, [anchors, focusOrigin, invalidate, layout, nodes, origin]);
  useFrame(({ camera, controls, gl }) => {
    if (gl.domElement.dataset.commercialMapReady !== 'true' || !controls) return;
    const host = gl.domElement.closest('.park-scene');
    if (!host || Math.abs(host.clientHeight - gl.domElement.clientHeight) > 1 || Math.abs(host.clientWidth - gl.domElement.clientWidth) > 1) {
      invalidate();
      return;
    }
    const target = (controls as OrbitControls).target;
    const pose = cameraRef.current;
    if (!pose?.position || !pose.target) {
      cameraRef.current = {
        savedAt: Date.now(),
        position: camera.position.toArray(),
        target: target.toArray(),
        zoom: camera.zoom,
        fov: 'fov' in camera ? camera.fov : undefined,
      };
    } else if (
      ('fov' in camera && pose.fov !== camera.fov) ||
      pose.zoom !== camera.zoom ||
      pose.position[0] !== camera.position.x ||
      pose.position[1] !== camera.position.y ||
      pose.position[2] !== camera.position.z ||
      pose.target[0] !== target.x ||
      pose.target[1] !== target.y ||
      pose.target[2] !== target.z
    ) {
      camera.position.toArray(pose.position);
      target.toArray(pose.target);
      pose.zoom = camera.zoom;
      if ('fov' in camera) pose.fov = camera.fov;
      pose.savedAt = Date.now();
    }
    if (presented.current !== cameraRef && (controls as OrbitControls).enabled && !useCommercialMapStore.getState().cameraNavigating) {
      presented.current = cameraRef;
      onPresented();
    }
  });
  return null;
}

function SectorBorders({ shapes, lots }: Pick<Props, 'shapes' | 'lots'>) {
  const blocks = useMemo(() => JSON.stringify(lots.map((l) => [l.entityId, l.scope, l.block])), [lots]);
  const geometry = useMemo(() => {
    const byId = new Map(shapes.map((s) => [s.id, s]));
    const groups = new Map<string, { scope: string; points: [number, number][]; height: number }>();
    for (const [id, scope, block] of JSON.parse(blocks) as [string, string, string][]) {
      const shape = byId.get(id);
      if (!shape?.rings[0]) continue;
      const key = scope + '/' + block;
      const group = groups.get(key) ?? { scope, points: [], height: 0 };
      group.points.push(...shape.rings[0]);
      group.height = Math.max(group.height, (shape.elevation ?? 0) + (shape.height ?? 0));
      groups.set(key, group);
    }
    const pos: number[] = [],
      col: number[] = [];
    for (const group of groups.values()) {
      const hull = parkingConvexHull(group.points);
      const rgb =
        group.scope === 'exporural'
          ? [0.29, 0.38, 0.17]
          : group.scope === 'espaco-automovel'
            ? [0.48, 0.32, 0.16]
            : [0.18, 0.32, 0.43];
      hull.forEach(([x, z], i) => {
        const next = hull[(i + 1) % hull.length];
        pos.push(x, group.height + 0.035, z, next[0], group.height + 0.035, next[1]);
        col.push(...rgb, ...rgb);
      });
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    return g;
  }, [blocks, shapes]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry} raycast={() => undefined}>
      <lineBasicMaterial vertexColors transparent opacity={0.64} depthWrite={false} />
    </lineSegments>
  );
}

export default function ParkScene({
  active,
  preparing,
  exterior,
  shapes,
  lots,
  inside,
  scope,
  selected,
  camera,
  origin,
  refit,
  focusOrigin,
  onSelect,
  onEnter,
  onExplore,
  onReady,
  onFailure,
}: Props) {
  // The exterior arrays keep their identity even while the active inventory
  // belongs to a different publication. Only the interior receives its modules.
  const baseShapes = exterior?.shapes ?? shapes;
  const baseLots = exterior?.lots ?? lots;
  const baseEntities = useMemo(() => entitiesForScene(baseShapes), [baseShapes]);
  const entities = useMemo(() => baseShapes === shapes ? baseEntities : entitiesForScene(shapes), [baseEntities, baseShapes, shapes]);
  const roof = inside ? shapes.find((s) => s.roof === scope) : undefined;
  const pavilion = useMemo(() => entities.find((e) => e.id === roof?.id), [entities, roof?.id]);
  const [initialized, setInitialized] = useState(false);
  const [presented, setPresented] = useState<PoseRef | null>(null);
  const markPresented = useCallback(() => setPresented(camera), [camera]);
  const initialView = useMemo(() => camera.current && structuredClone(camera.current), [camera, refit]);
  const nodes = useRef(new Map<string, HTMLElement>());
  const canvasHost = useRef<HTMLDivElement>(null);
  const renderState = usePublicMapRenderState(canvasHost, initialized, 0, !active);
  const ready = active && presented === camera && renderState === 'ready';
  const sent = useRef<PoseRef | null>(null);
  useEffect(() => {
    if (ready && sent.current !== camera) {
      sent.current = camera;
      onReady();
    }
    if (renderState === 'failed' || (inside && !pavilion)) onFailure();
  }, [camera, inside, onFailure, onReady, pavilion, ready, renderState]);
  useLayoutEffect(() => {
    const owner = {};
    claimCommercialMapBootVisit(owner);
    const previous = useCommercialMapStore.getState();
    const previousSales = useSalesStore.getState().salesModeActive;
    previous.activateScope('public:parque-completo', null);
    useSalesStore.setState({ salesModeActive: false });
    useCommercialMapStore.setState({
      treesVisible: true,
      labelsVisible: true,
      sunrisePhase: 'complete',
      salesPresentationActive: false,
    });

    setInitialized(true);
    return () => {
      if (useCommercialMapStore.getState().activeScopeKey === 'public:parque-completo') {
        useCommercialMapStore.setState(previous);
        useSalesStore.setState({ salesModeActive: previousSales });
      }
      releaseCommercialMapBootVisit(owner);
    };
  }, []);
  useLayoutEffect(() => {
    const state = useCommercialMapStore.getState();
    if (roof) {
      if (!state.interiorEntityId) state.enterInterior(roof.id);
      else if (state.interiorEntityId !== roof.id) state.switchInterior(roof.id);
    } else if (state.interiorEntityId) {
      state.exitInterior();
      if (!camera.current) state.setInteriorReturnView(null);
      state.clearLotInspection();
    }
  }, [roof?.id, camera]);

  const baseCanvasLots = useMemo(() => baseLots.map(toCanvasLot), [baseLots]);
  const canvasLots = useMemo(() => baseLots === lots ? baseCanvasLots : lots.map(toCanvasLot), [baseCanvasLots, baseLots, lots]);
  const lotsByEntity = useMemo(() => new Map(lots.map((l) => [l.entityId, l])), [lots]);
  const moduleIndex = useMemo(
    () => (pavilion ? buildPavilionModuleCommercialIndex(pavilion, entities, canvasLots) : null),
    [canvasLots, entities, pavilion],
  );
  const onPick = useRef(onSelect);
  onPick.current = onSelect;
  useEffect(
    () =>
      useCommercialMapStore.subscribe((next, previous) => {
        if (next.selectedEntityId === previous.selectedEntityId && next.selectedModuleId === previous.selectedModuleId)
          return;
        const id = next.selectedModuleId ? moduleIndex?.get(next.selectedModuleId)?.entity.id : next.selectedEntityId;
        const lot = id && lotsByEntity.get(id);
        if (lot) onPick.current(lot);
      }),
    [lotsByEntity, moduleIndex],
  );
  useEffect(() => {
    if (!selected) useCommercialMapStore.getState().clearLotInspection();
  }, [selected]);
  const wasFit = useRef({ scope, refit });
  useLayoutEffect(() => {
    if (!inside && !initialView && (wasFit.current.scope !== scope || wasFit.current.refit !== refit))
      useCommercialMapStore.getState().clearSegmentFocus();
    wasFit.current = { scope, refit };
  }, [inside, refit, scope, initialView]);

  // Geometry and admission stay stable during availability-only revisions.
  const membership = useMemo(() => JSON.stringify(lots.map((l) => [l.entityId, l.id, l.scope])), [lots]);
  const members = useMemo(() => JSON.parse(membership) as [string, string, string][], [membership]);
  const baseMembership = useMemo(() => JSON.stringify(baseLots.map(l => [l.entityId, l.id])), [baseLots]);
  const exteriorPolicy = useMemo<PublicExternalScenePolicy>(() => {
    const rows = JSON.parse(baseMembership) as [string, string][];
    const ids = new Set(rows.map(([id]) => id));
    return {
      mode: 'public-park', vegetationEnabled: true, contextAppearance: 'natural',
      activeScope: ids, interactiveEntityIds: ids, interactiveLotIds: new Set(rows.map(([, lot]) => lot)),
      focusBounds: publicFocusBounds(baseEntities),
    };
  }, [baseEntities, baseMembership]);
  const policy = useMemo<PublicExternalScenePolicy>(() => {
    const ids = new Set(members.map(([id]) => id));
    return {
      mode: 'public-park',
      vegetationEnabled: true,
      contextAppearance: 'natural',
      activeScope: ids,
      interactiveEntityIds: ids,
      interactiveLotIds: new Set(members.map(([, lot]) => lot)),
      focusBounds: publicFocusBounds(entities),
    };
  }, [entities, members]);
  const focus = useMemo(
    () =>
      !scope || inside
        ? null
        : new Set(
            scope === 'pavilhoes'
              ? shapes.filter((s) => s.roof).map((s) => s.id)
              : members.filter(([, , slug]) => slug === scope).map(([id]) => id),
          ),
    [inside, members, scope, shapes],
  );
  const numberInventory = useMemo(() => ({ entities, lots }), [entities, lots]);
  const companies = useMemo(
    () =>
      Object.keys(sectorNames).flatMap((slug) =>
        getPublicSoldCompanies(lots.filter((l) => l.scope === slug)).groups.map((group) => ({
          entityIds: group.entityIds,
          key: slug + '/' + group.key,
        })),
      ),
    [lots],
  );
  const anchors = useMemo(
    () => inside ? [] : parkAnchors(shapes, entities, new Set(members.map(([, , slug]) => slug)), origin),
    [entities, inside, members, origin, shapes],
  );
  const focusableLots = useMemo(() => lots.filter((lot) => !scope || scope === 'pavilhoes' || lot.scope === scope)
    .sort((a, b) => parkNumberOrder.compare(a.publicIdentifier, b.publicIdentifier)), [lots, scope]);
  const [keyboardIndex, setKeyboardIndex] = useState(0);
  const [keyboardActive, setKeyboardActive] = useState(false);
  const focusedLot = focusableLots[keyboardIndex] ?? focusableLots[0];
  const chooseLot = (index: number) => {
    const next = Math.max(0, Math.min(index, focusableLots.length - 1));
    setKeyboardActive(true);
    setKeyboardIndex(next);
    useCommercialMapStore.getState().setHoveredEntityId(focusableLots[next]?.entityId ?? null);
  };
  const overlay = (layout?: PublicMapLabelLayout) => (
    <>
      {exterior && <group visible={!inside}><SectorBorders shapes={baseShapes} lots={baseLots} /></group>}
      {active && <OverlayProjection
        layout={layout}
        cameraRef={camera}
        anchors={anchors}
        nodes={nodes}
        origin={origin}
        focusOrigin={focusOrigin}
        onPresented={markPresented}
      />}
    </>
  );
  return (
    <div ref={canvasHost} className="park-scene public-map-canvas" data-ready={ready}
      inert={!active} aria-hidden={!active}
      style={active ? (presented && presented !== camera ? { opacity: 0, pointerEvents: 'none' } : undefined) : { position: 'absolute', inset: 0, visibility: preparing ? 'visible' : 'hidden', pointerEvents: 'none' }}
      tabIndex={ready && focusableLots.length ? 0 : -1}
      role="region" aria-label="Mapa de lotes. Use as setas para percorrer e Enter para abrir a ficha."
      onFocus={(event) => { if (event.target === event.currentTarget && ready) chooseLot(keyboardIndex); }}
      onBlur={(event) => {
        if (event.target !== event.currentTarget) return;
        setKeyboardActive(false);
        useCommercialMapStore.getState().setHoveredEntityId(null);
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || !focusedLot) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(focusedLot);
        } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          chooseLot(event.key === 'Home' ? 0 : event.key === 'End' ? focusableLots.length - 1
            : keyboardIndex + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1));
        }
      }}>
      <span className="sr-only" aria-live="polite">
        {keyboardActive && focusedLot && [
          resolveLotIdentity(focusedLot, null, null, scopeName(focusedLot.scope)).full,
          formatAreaSqmLabel(focusedLot.officialAreaSqm) ?? 'Metragem não informada',
          publicAvailabilityLabel(focusedLot),
        ].join(', ')}
      </span>
      {initialized && (
        <CommercialMapCanvas
          entities={baseEntities}
          lots={baseCanvasLots}
          active={active}
          presentationVisible={active}
          parkInterior={inside && exterior ? { entities, lots: canvasLots, policy } : undefined}
          calibration={null}
          matchingEntityIds={EMPTY_MATCHES}
          filtersActive={false}
          sceneSegmentId={null}
          isolatedArea={null}
          sceneInteriorEntityId={pavilion?.id ?? null}
          interactiveEntityIds={exteriorPolicy.interactiveEntityIds}
          publicViewer
          publicScenePolicy={exteriorPolicy}
          publicParkOverlay={overlay}
          initialPublicView={initialView}
          publicFocusEntityIds={focus}
          publicCompanyGroups={inside ? undefined : companies}
          publicLotNumberInventory={inside ? undefined : numberInventory}
        />
      )}
      {anchors.map(({ slug, entrance }) => {
        const name = scopeName(slug);
        const zone = zoneLabels[slug as keyof typeof zoneLabels];
        return (
          <button type="button" key={slug} tabIndex={ready ? 0 : -1}
            ref={(el) => { if (el) nodes.current.set(slug, el); else nodes.current.delete(slug); }}
            data-park-entrance={entrance ? slug : undefined} data-sector={entrance ? undefined : slug}
            className={entrance ? 'park-pin' : 'park-zone'}
            aria-label={entrance ? 'Acessar ' + name : 'Explorar área · ' + name}
            title={entrance ? 'Acessar ' + name : 'Explorar área · ' + name}
            onClick={() => { if (entrance) onEnter(slug); else onExplore(slug); }}>
            {entrance ? <>
              <span className="park-pin-number">{slug.split('-').at(-1)}</span>
              <span className="park-pin-caption"><Warehouse aria-hidden="true" />{name}</span>
            </> : <><span className="park-zone-glyph"><zone.Icon aria-hidden="true" /></span>
                <span className="park-zone-short">{zone.short}</span><span className="park-zone-description"><strong>{name}</strong><small>Explorar área <ArrowUpRight aria-hidden="true" /></small></span></>}
          </button>
        );
      })}
      {!ready && active && !presented && (
        <div className="public-map-stage" role="status">
          <span className="public-map-stage__spinner" />
          <strong>
            {renderState === 'slow'
              ? 'O mapa está demorando para carregar.'
              : inside
                ? 'Preparando a planta do pavilhão…'
                : 'Preparando o parque…'}
          </strong>
        </div>
      )}
    </div>
  );
}
