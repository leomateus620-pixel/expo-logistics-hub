import {
  COMMERCIAL_ELECTRICAL_NODES as stock,
  COMMERCIAL_ELECTRICAL_CONNECTIONS as spans,
  ELECTRICAL_INFRASTRUCTURE_REFERENCE as electric,
  type CommercialElectricalNode as Model,
  type CommercialElectricalConnection as Span,
} from "@/features/commercial-map/data/electricalInfrastructure";
import { hasPhotoTransformer, photoTransformer } from "./photoTransformer";
import {
  buildElectricalPoleCrossarmLayouts,
  groundElevationAtPosition,
  indexElectricalSurfaces,
  type ParkGrid,
  type ResolvedElectricalNodePlacement as Placement,
} from "@/features/commercial-map/utils/electricalInfrastructure";
import type { Coordinate, MapEntity } from "@/features/commercial-map/types";
import {
  confirmedMount,
  type Station,
  type Atlas,
  type Linkage,
} from "./atlas";

const scale = electric.sceneScale.worldUnitsPerMeter;
const models = new Map(stock.map((n) => [n.sourceMarkerId, n]));
const pole = stock.find(
  (n) => n.type === "POLE" && n.mountMode === "GROUND_POLE",
)!;
function instance(p: Station): Model {
  const shape = models.get(p.code) ?? pole;
  if (p.kind === "transformer") return { ...shape, position: p.xz };
  const [u, v] = p.uv!;
  return {
    ...shape,
    id: "electrical-" + p.code,
    sourceMarkerId: p.code,
    sourceLayer: "INFRA-ELÉTRICA-SIMPLIFICADA",
    sourcePagePosition: [u, v],
    sourceBoundsPdfPoints: [u, v, u, v],
    sourceOfficialReferencePosition: p.xz,
    sourceVectorPathCount: 1,
    position: p.xz,
    surfaceEntityIdentifier: p.lot ?? null,
    verificationStatus: "REGISTERED_DRAWING",
    notes: "A0 · haste e marcador na mesma posição registrada em XZ.",
  };
}
// Passing undefined selects the commercial defaults, including the old A3
// interpretation. Keep the Infrastructure scene isolated even while loading.
export const emptyParkGrid: ParkGrid = {
  nodes: [],
  connections: [],
  layout: { placements: [], crossarms: [] },
};

export interface Grid extends ParkGrid {
  positions: Map<string, Placement>;
}
function step(origin: Coordinate, angle: number, r: number): Coordinate {
  return [origin[0] + Math.sin(angle) * r, origin[1] + Math.cos(angle) * r];
}
// Broad phase only. Bands keep source order (including overlapping surfaces),
// and the shared solvers still decide all clearances, ties and elevations.
// Unusual or unbounded extents fall back to the complete list.
function bands<T>(
  items: readonly T[],
  limits: (item: T) => readonly [number, number],
  padding: number,
) {
  const rows = new Map<number, T[]>();
  const band = (z: number) => Math.floor(z / 4);
  for (const item of items) {
    const [low, high] = limits(item);
    const start = band(low - padding);
    const end = band(high + padding);
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      end - start > 256
    )
      return () => items;
    for (let i = start; i <= end; i++) {
      const row = rows.get(i);
      if (row) row.push(item);
      else rows.set(i, [item]);
    }
  }
  return ([, z]: Coordinate) => rows.get(band(z)) ?? [];
}

// Use A0 controls first. The old scene's bespoke offsets and pole/lot overlay
// are about a different CAD revision and must not move these anchors.
export function electricalGrid(
  atlas: Atlas,
  links: Linkage[],
  entities: MapEntity[],
): Grid {
  return linkElectricalGrid(prepareElectricalGrid(atlas, entities), links);
}

export function prepareElectricalGrid(atlas: Atlas, entities: MapEntity[]) {
  const byId = new Map(entities.map((e) => [e.publicIdentifier, e]));
  const surfaces = indexElectricalSurfaces(entities).filter(
    (s) =>
      s.entity.geometry.extrusionHeight < 0.3 ||
      ["QUADRA", "SELLABLE_LOT"].includes(s.entity.classification),
  );
  const nearSurfaces = bands(
    surfaces,
    (s) => [s.bounds.minZ, s.bounds.maxZ],
    2,
  );
  const positions = new Map<string, Placement>();
  const poleNodes = atlas.points.filter((p) => p.kind === "pole");
  for (const p of poleNodes) {
    const node = instance(p);
    positions.set(p.code, {
      node,
      renderPosition: p.xz,
      groundElevation: groundElevationAtPosition(
        node,
        p.xz,
        nearSurfaces(p.xz),
      ),
      rotationRadians: node.rotationRadians,
      sourceAnchorPreserved: true,
      placementStatus: "DIRECT",
    });
  }
  const active = new Set(Array.from(positions.values(), (p) => p.node.id));
  const main = spans.filter(
    (s) =>
      s.kind === "PRIMARY_ALIGNMENT" &&
      active.has(s.fromNodeId) &&
      active.has(s.toNodeId),
  );
  const poles = Array.from(positions.values());
  const crossarms = buildElectricalPoleCrossarmLayouts(
    poles.map((v) => v.node),
    main,
    poles,
  );
  const transformers = atlas.points.filter((p) => p.kind === "transformer");
  return {
    byId,
    surfaces,
    positions,
    main,
    crossarms,
    transformers,
  };
}

// Reviews change supports on the same sheet. Share the immutable pole layout
// while deriving fresh transformer placements and service drops for each read.
export function linkElectricalGrid(
  base: ReturnType<typeof prepareElectricalGrid>,
  links: Linkage[],
): Grid {
  const { byId, surfaces, main, crossarms, transformers } = base;
  const positions = new Map(base.positions);
  const drops: Span[] = [];
  const bound = new Map(links.map((v) => [v.code, v]));
  for (const p of transformers) {
    const link = bound.get(p.code);
    const m = link?.mount;
    if (!link || link.stale || !confirmedMount(m)) continue;
    const node = instance(p);
    if (m.mode !== "pole") {
      const pos = m.position ?? p.xz;
      positions.set(p.code, {
        node,
        rotationRadians: node.rotationRadians,
        sourceAnchorPreserved: true,
        placementStatus: "DIRECT",
        renderPosition: pos,
        groundElevation: groundElevationAtPosition(node, pos, surfaces),
      });
      continue;
    }
    const linked = positions.get(m.pole!);
    if (!linked || linked.node.type !== "POLE") continue;
    const angle = linked.rotationRadians + (m.rotation! * Math.PI) / 180;
    const offset = m.offset! * scale;
    const pivot = linked.renderPosition;
    const floor = linked.groundElevation;
    positions.set(p.code, {
      node,
      renderPosition: step(pivot, angle, offset),
      groundElevation: floor + m.height! * scale,
      rotationRadians: angle,
      sourceAnchorPreserved: true,
      placementStatus: "PROJECTED_CLEARANCE",
      bracket: {
        axis: pivot,
        ground: floor,
        integrated: false,
        host: linked.node.sourceMarkerId,
      },
    });
    const drop = spans.find(
      (s) => s.kind === "TRANSFORMER_SERVICE_DROP" && s.toNodeId === node.id,
    );
    const chain = crossarms.find((a) => a.nodeId === linked.node.id);
    drops.push({
      id: "infra-support-" + p.code,
      circuitId: drop?.circuitId ?? "local-" + p.code,
      fromNodeId: linked.node.id,
      toNodeId: node.id,
      kind: "TRANSFORMER_SERVICE_DROP",
      conductorCount: 3,
      sourceAlignmentChainId: chain?.sourceAlignmentChainId ?? null,
      topologyEvidence: "TRANSFORMER_PROXIMITY",
      source: "INFERRED_FROM_OFFICIAL_MARKER_ALIGNMENT",
      sag: Math.min(0.043, 0.12 * offset),
      notes:
        "Ligação local do modelo ao suporte. Sem alteração da topologia técnica.",
    });
  }
  const r34 = photoTransformer;
  const parcel = byId.get(r34.lotIdentifier);
  const placed = hasPhotoTransformer(parcel?.geometry.coordinates[0]);
  const independentAssemblyY = placed
    ? groundElevationAtPosition(pole, r34.position, surfaces)
    : undefined;
  const placements = Array.from(positions.values());
  return {
    nodes: placements.map((p) => p.node),
    connections: [...main, ...drops],
    positions,
    layout: { placements, crossarms, independentAssemblyY },
  };
}
