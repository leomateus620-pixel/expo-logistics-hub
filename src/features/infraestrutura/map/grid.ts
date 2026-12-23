import {
  COMMERCIAL_ELECTRICAL_NODES as stock,
  COMMERCIAL_ELECTRICAL_CONNECTIONS as spans,
  ELECTRICAL_INFRASTRUCTURE_REFERENCE as electric,
  type CommercialElectricalNode as Model,
  type CommercialElectricalConnection as Span,
} from "@/features/commercial-map/data/electricalInfrastructure";
import { EXPORURAL_SCENE_CORRECTIONS as expo } from "@/features/commercial-map/data/exporuralSceneCorrections";
import {
  buildElectricalPoleCrossarmLayouts,
  groundElevationAtPosition,
  indexElectricalSurfaces,
  resolveElectricalNodePlacements,
  type ParkGrid,
  type ResolvedElectricalNodePlacement as Placement,
} from "@/features/commercial-map/utils/electricalInfrastructure";
import {
  buildElectricalPoleConstraints,
  resolveElectricalPoleClearance,
} from "@/features/commercial-map/utils/electricalPolePlacement";
import {
  pointInPolygon,
  SPATIAL_EPSILON,
} from "@/features/commercial-map/utils/spatialSurface";
import type { Coordinate, MapEntity } from "@/features/commercial-map/types";
import type { Station, Atlas, Linkage } from "./atlas";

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
    notes:
      "A0 · posição registrada em XZ. A folga visual não altera o ponto de origem.",
  };
}
export interface Grid extends ParkGrid {
  positions: Map<string, Placement>;
}
// The C1 facade and Rua Uruguai have only 0.06545 scene units of
// intervening verge. Fit just the two visible shafts within that strip. Both
// coordinates are read from the active polygons, not a screen offset.
function facadeSupport(model: Model, surfaces: Map<string, MapEntity>) {
  if (!["pole-ref-321", "pole-ref-322"].includes(model.sourceMarkerId)) return;
  const wall = surfaces.get("C1")?.geometry.coordinates[0];
  const street = surfaces.get("RUA-URUGUAI-LESTE")?.geometry.coordinates[0];
  if (!wall?.length || !street?.length) return;
  const [x, z] = model.position;
  function intersections(path: Coordinate[]) {
    return path.flatMap(([ax, az], i) => {
      const [bx, bz] = path[(i + 1) % path.length];
      if (ax === bx || x < Math.min(ax, bx) || x > Math.max(ax, bx)) return [];
      return [az + ((bz - az) * (x - ax)) / (bx - ax)];
    });
  }
  const from = Math.max(...intersections(wall));
  const to = Math.min(...intersections(street));
  const gap = to - from;
  if (!(gap > 0.046 && gap < 0.15 && Math.abs(z - from) < 0.18)) return;
  return {
    position: [x, (from + to) / 2] as Coordinate,
    radius: Math.min(model.radius, gap / 2 - 0.003),
  };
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
  const obstacles = buildElectricalPoleConstraints(entities, true);
  const surfaces = indexElectricalSurfaces(entities).filter(
    (s) =>
      s.entity.geometry.extrusionHeight < 0.3 ||
      ["QUADRA", "SELLABLE_LOT"].includes(s.entity.classification),
  );
  // The clearance solver checks at most 3.5 units around the anchor and
  // the elevation solver 1.8 around the projected point.
  const nearObstacles = bands(obstacles, (s) => [s.bounds[1], s.bounds[3]], 4);
  const nearSurfaces = bands(
    surfaces,
    (s) => [s.bounds.minZ, s.bounds.maxZ],
    2,
  );
  const lots = Array.from(byId.values()).filter(
    (e) => e.classification === "SELLABLE_LOT",
  );
  const nearLots = bands(
    lots,
    (e) => {
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const [, z] of e.geometry.coordinates[0] ?? []) {
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
      return [minZ, maxZ];
    },
    SPATIAL_EPSILON,
  );
  const positions = new Map<string, Placement>();
  const poleNodes = atlas.points.filter((p) => p.kind === "pole");
  for (const p of poleNodes) {
    const node = instance(p);
    const resolved = resolveElectricalPoleClearance(
      node,
      p.xz,
      p.lot
        ? byId
        : new Map(nearLots(p.xz).map((e) => [e.publicIdentifier, e])),
      nearObstacles(p.xz),
      p.lot ?? null,
    );
    if (!resolved.resolved) {
      const bracket = facadeSupport(node, byId);
      if (
        bracket &&
        obstacles.every((s) => !pointInPolygon(bracket.position, s.polygon))
      ) {
        node.radius = bracket.radius;
        resolved.position = bracket.position;
        resolved.resolved = true;
      }
    }
    const xz = resolved.position;
    positions.set(p.code, {
      node,
      renderPosition: xz,
      groundElevation: groundElevationAtPosition(node, xz, nearSurfaces(xz)),
      rotationRadians: node.rotationRadians,
      sourceAnchorPreserved: true,
      placementStatus: xz === p.xz ? "DIRECT" : "PROJECTED_CLEARANCE",
      poleAudit: {
        sourceLotIdentifier: p.lot ?? null,
        conflicts: resolved.conflicts,
        resolved: resolved.resolved,
      },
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
  const facing = new Map(
    crossarms.map((arm) => [arm.nodeId, arm.rotationRadians]),
  );
  const transformers = atlas.points.filter((p) => p.kind === "transformer");
  const legacy = resolveElectricalNodePlacements(
    transformers.map(instance),
    entities,
    true,
  );
  return {
    byId,
    obstacles,
    surfaces,
    positions,
    main,
    crossarms,
    facing,
    transformers,
    legacy,
  };
}

// Reviews change supports on the same sheet. Share the immutable pole layout
// while deriving fresh transformer placements and service drops for each read.
export function linkElectricalGrid(
  base: ReturnType<typeof prepareElectricalGrid>,
  links: Linkage[],
): Grid {
  const {
    byId,
    obstacles,
    surfaces,
    main,
    crossarms,
    facing,
    transformers,
    legacy,
  } = base;
  const positions = new Map(base.positions);
  const drops: Span[] = [];
  const bound = new Map(links.map((v) => [v.code, v]));
  for (const [i, p] of transformers.entries()) {
    const old = legacy[i],
      node = old.node;
    const m = bound.get(p.code)?.mount;
    // An explicit review supersedes all visual defaults, including a review
    // stating the equipment is on a plinth, facade or has no confirmed support.
    if (m && m.mode !== "pole") {
      const pos =
        m.position ?? (m.mode === "ground" ? p.xz : old.renderPosition);
      positions.set(p.code, {
        ...old,
        renderPosition: pos,
        groundElevation: groundElevationAtPosition(node, pos, surfaces),
      });
      continue;
    }
    const code = m?.pole ?? p.support;
    const linked = code ? positions.get(code) : undefined;
    if (
      m &&
      (!linked || m.rotation == null || m.height == null || m.offset == null)
    )
      continue;
    const arm = linked
      ? (facing.get(linked.node.id) ?? linked.rotationRadians)
      : old.rotationRadians;
    // These two models share one represented mast. The housings occupy
    // opposite faces of its local frame. No physical pairing is inferred.
    const angle = m
      ? linked!.rotationRadians + (m.rotation! * Math.PI) / 180
      : arm + (p.code === "transformer-ref-010" ? Math.PI : 0);
    const offset = m ? m.offset! * scale : node.radius * 0.85 + 0.045;
    const pivot =
      linked?.renderPosition ??
      resolveElectricalPoleClearance(
        { ...pole, position: old.renderPosition },
        old.renderPosition,
        byId,
        obstacles,
        null,
      ).position;
    const floor =
      linked?.groundElevation ??
      groundElevationAtPosition(node, pivot, surfaces);
    const elevation = m
      ? m.height! * scale
      : (linked?.node.height ?? pole.height) - node.height - 0.31;
    const position = step(pivot, angle, offset);
    positions.set(p.code, {
      node,
      renderPosition: position,
      groundElevation: floor + elevation,
      rotationRadians: angle,
      sourceAnchorPreserved: true,
      placementStatus: "PROJECTED_CLEARANCE",
      bracket: {
        axis: pivot,
        ground: floor,
        integrated: !linked,
        host: linked?.node.sourceMarkerId ?? null,
      },
    });
    if (linked) {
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
  }
  const r34 = expo.transformer;
  const parcel = byId.get(r34.lotIdentifier);
  const placed =
    parcel &&
    r34.envelope.every((pt) =>
      pointInPolygon(pt, parcel.geometry.coordinates[0]),
    );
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
