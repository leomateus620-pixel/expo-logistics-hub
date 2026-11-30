import type { PublicMapLabelLayout } from '../../components/canvas/publicMapLabelLayout';
import { parkingConvexHull } from '../../utils/parkingGeometry';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Warehouse } from 'lucide-react';
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import type { OrbitControls } from 'three-stdlib';
import { CommercialMapCanvas } from '../../components/canvas/CommercialMapCanvas';
import { pavilionSalesProgressAnchor } from '../../components/canvas/pavilionSalesProgress';
import { useSalesStore } from '../../sales/useSalesSelection';
import { useCommercialMapStore } from '../../state/useCommercialMapStore';
import type { MapEntity } from '../../types';
import { exporuralPavilion5ExteriorLift } from '../../utils/exporuralLandscape';
import { claimCommercialMapBootVisit, releaseCommercialMapBootVisit } from '../../utils/performanceDiagnostics';
import { buildPavilionModuleCommercialIndex } from '../../utils/pavilionModuleCommercial';
import { toCanvasLot } from '../publicCanvasLot';
import type { PublicNavigation } from '../publicNavigation';
import { publicFocusBounds, type PublicExternalScenePolicy } from '../publicScenePolicy';
import { getPublicSoldCompanies } from '../publicSoldCompanies';
import { usePublicMapRenderState } from '../usePublicMapRenderState';
import { scopeName, sectorNames, type ParkLot, type ParkShape } from './parkData';

const EMPTY_MATCHES = new Set<string>();
type PoseRef = MutableRefObject<PublicNavigation | null>;
interface Props {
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
  onReady: () => void;
  onFailure: () => void;
}
interface Anchor {
  slug: string;
  position: Vector3;
  entrance: boolean;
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
  anchors: Anchor[];
  nodes: MutableRefObject<Map<string, HTMLElement>>;
  cameraRef: PoseRef;
  origin: string | null;
  focusOrigin: MutableRefObject<boolean>;
  onPresented: () => void;
}) {
  const projected = useMemo(() => new Vector3(), []);
  const presented = useRef(false);
  const camera = useThree((state) => state.camera);
  useLayoutEffect(() => {
    if (!layout) return;
    // Measure once at rest. Reading 8–10 offsetWidths between DOM writes
    // during each orbit forces synchronous layout on modest mobile devices.
    const widths = new WeakMap<HTMLElement, number>();
    const observer = new ResizeObserver((changes) => {
      for (const change of changes) {
        const node = change.target as HTMLElement;
        widths.set(node, change.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth);
      }
      layout.invalidate();
    });
    for (const node of nodes.current.values()) {
      widths.set(node, node.offsetWidth);
      observer.observe(node);
    }
    const unregister = layout.register('entrances', (frame) => {
      const size = { width: frame.width, height: frame.height };
      for (const anchor of anchors) {
        const node = nodes.current.get(anchor.slug);
        if (!node) continue;
        projected.copy(anchor.position).project(camera);
        const x = ((projected.x + 1) * size.width) / 2;
        const y = ((1 - projected.y) * size.height) / 2 - (anchor.entrance ? 23 : 0);
        const width = widths.get(node) || (anchor.entrance ? 85 : 108);
        const height = anchor.entrance ? 44 : 20;
        const inFrame =
          projected.z > -1 &&
          projected.z < 1 &&
          x > width / 2 &&
          x < size.width - width / 2 &&
          y > height / 2 &&
          y < size.height - height / 2;
        const rect = { x0: x - width / 2, y0: y - height / 2, x1: x + width / 2, y1: y + height / 2 };
        const visible = inFrame && !frame.isOccupied(rect);
        node.style.visibility = visible ? 'visible' : 'hidden';
        if (visible) {
          node.style.transform = 'translate(' + Math.round(x - width / 2) + 'px,' + Math.round(y - height / 2) + 'px)';
          frame.reserve(rect);
          if (anchor.entrance && focusOrigin.current && origin === anchor.slug) {
            node.focus({ preventScroll: true });
            focusOrigin.current = false;
          }
        }
      }
    });
    return () => {
      observer.disconnect();
      unregister();
    };
  }, [anchors, camera, focusOrigin, layout, nodes, origin, projected]);
  useFrame(({ camera, controls, gl }) => {
    if (gl.domElement.dataset.commercialMapReady !== 'true' || !controls) return;
    const target = (controls as OrbitControls).target;
    const pose = cameraRef.current;
    if (!pose?.position || !pose.target) {
      cameraRef.current = {
        savedAt: Date.now(),
        position: camera.position.toArray(),
        target: target.toArray(),
        zoom: camera.zoom,
      };
    } else if (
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
      pose.savedAt = Date.now();
    }
    if (!presented.current && !useCommercialMapStore.getState().cameraNavigating) {
      presented.current = true;
      onPresented();
    }
  });
  return null;
}

function SectorBorders({ shapes, lots }: Pick<Props, 'shapes' | 'lots'>) {
  const blocks = JSON.stringify(lots.map((l) => [l.entityId, l.scope, l.block]));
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
  onReady,
  onFailure,
}: Props) {
  const entities = useMemo(() => entitiesForScene(shapes), [shapes]);
  const roof = inside ? shapes.find((s) => s.roof === scope) : undefined;
  const pavilion = useMemo(() => entities.find((e) => e.id === roof?.id), [entities, roof?.id]);
  const [initialized, setInitialized] = useState(false);
  const [presented, setPresented] = useState(false);
  const markPresented = useCallback(() => setPresented(true), []);
  const [initialView] = useState(() => camera.current && structuredClone(camera.current));
  const nodes = useRef(new Map<string, HTMLElement>());
  const renderState = usePublicMapRenderState(initialized);
  const ready = presented && renderState === 'ready';
  const sent = useRef(false);
  useEffect(() => {
    if (ready && !sent.current) {
      sent.current = true;
      onReady();
    }
    if (renderState === 'failed' || (inside && !pavilion)) onFailure();
  }, [inside, onFailure, onReady, pavilion, ready, renderState]);
  useLayoutEffect(() => {
    const owner = {};
    claimCommercialMapBootVisit(owner);
    const previous = useCommercialMapStore.getState();
    const previousSales = useSalesStore.getState().salesModeActive;
    previous.activateScope('public:parque-completo/' + (roof?.id ?? ''), null);
    useSalesStore.setState({ salesModeActive: false });
    useCommercialMapStore.setState({
      treesVisible: true,
      labelsVisible: true,
      sunrisePhase: 'complete',
      salesPresentationActive: false,
    });
    if (roof) useCommercialMapStore.getState().enterInterior(roof.id);
    setInitialized(true);
    return () => {
      useCommercialMapStore.setState(previous);
      useSalesStore.setState({ salesModeActive: previousSales });
      releaseCommercialMapBootVisit(owner);
    };
  }, [roof?.id]);

  const canvasLots = useMemo(() => lots.map((l) => toCanvasLot(l, inside)), [lots, inside]);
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
    if (!inside && (wasFit.current.scope !== scope || wasFit.current.refit !== refit))
      useCommercialMapStore.getState().clearSegmentFocus();
    wasFit.current = { scope, refit };
  }, [inside, refit, scope]);

  // Geometry and admission stay stable during availability-only revisions.
  const membership = JSON.stringify(lots.map((l) => [l.entityId, l.id, l.scope]));
  const members = useMemo(() => JSON.parse(membership) as [string, string, string][], [membership]);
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
          ...group,
          key: slug + '/' + group.key,
        })),
      ),
    [lots],
  );
  const anchors = useMemo<Anchor[]>(() => {
    if (inside) return [];
    const byId = new Map(entities.map((e) => [e.id, e]));
    const lift = exporuralPavilion5ExteriorLift(entities);
    const entries: Anchor[] = [];
    for (const shape of shapes) {
      if (!shape.roof) continue;
      const anchor = pavilionSalesProgressAnchor(
        byId.get(shape.id)!,
        { sold: 0, total: 0 },
        shape.code === 'B8' ? lift : 0,
      );
      if (anchor) entries.push({ slug: shape.roof, position: new Vector3(...anchor.position), entrance: true });
    }
    entries.sort(
      (a, b) =>
        Number(b.slug === origin) - Number(a.slug === origin) ||
        a.slug.localeCompare(b.slug, 'pt-BR', { numeric: true }),
    );
    for (const slug of Object.keys(sectorNames)) {
      const parcels = members.filter(([, , s]) => s === slug).flatMap(([id]) => byId.get(id) ?? []);
      if (!parcels.length) continue;
      const bounds = publicFocusBounds(parcels);
      entries.push({
        slug,
        position: new Vector3(bounds.centerX, bounds.maxHeight + 0.12, bounds.minZ),
        entrance: false,
      });
    }
    return entries;
  }, [entities, inside, members, origin, shapes]);
  const overlay = (layout?: PublicMapLabelLayout) => (
    <>
      {!inside && <SectorBorders shapes={shapes} lots={lots} />}
      <OverlayProjection
        layout={layout}
        cameraRef={camera}
        anchors={anchors}
        nodes={nodes}
        origin={origin}
        focusOrigin={focusOrigin}
        onPresented={markPresented}
      />
    </>
  );
  return (
    <div className="park-scene public-map-canvas" data-ready={ready}>
      {initialized && (
        <CommercialMapCanvas
          entities={entities}
          lots={canvasLots}
          calibration={null}
          matchingEntityIds={EMPTY_MATCHES}
          filtersActive={false}
          sceneSegmentId={null}
          isolatedArea={null}
          sceneInteriorEntityId={pavilion?.id ?? null}
          interactiveEntityIds={policy.interactiveEntityIds}
          publicViewer
          publicScenePolicy={policy}
          publicParkOverlay={overlay}
          initialPublicView={initialView}
          publicFocusEntityIds={focus}
          publicCompanyGroups={inside ? undefined : companies}
          publicLotNumberInventory={inside ? undefined : numberInventory}
        />
      )}
      {anchors.map(({ slug, entrance }) => {
        const bind = (el: HTMLElement | null) => {
          if (el) nodes.current.set(slug, el);
          else nodes.current.delete(slug);
        };
        return entrance ? (
          <button
            type="button"
            key={slug}
            ref={bind}
            data-park-entrance={slug}
            className="park-pin"
            aria-label={'Acessar ' + scopeName(slug)}
            onClick={(event) => {
              event.stopPropagation();
              onEnter(slug);
            }}
          >
            <Warehouse aria-hidden="true" />
            {scopeName(slug)}
          </button>
        ) : (
          <span key={slug} ref={bind} className="park-sector-name" data-sector={slug}>
            {scopeName(slug)}
          </span>
        );
      })}
      {!ready && (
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
