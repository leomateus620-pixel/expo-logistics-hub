/** Run after map-plan.mjs. Never contacts a hosted service. */
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import {
  physicalPresentation,
  type ParkData,
  type Layers,
} from "../../../src/features/infraestrutura/map/model";
import type {
  Atlas,
  Linkage,
} from "../../../src/features/infraestrutura/map/atlas";
import {
  electricalGrid,
  prepareElectricalGrid,
  linkElectricalGrid,
} from "../../../src/features/infraestrutura/map/grid";
import {
  buildElectricalPoleConstraints,
  resolveElectricalPoleClearance,
} from "../../../src/features/commercial-map/utils/electricalPolePlacement";
import {
  buildElectricalWirePositions,
  indexElectricalSurfaces,
  groundElevationAtPosition,
} from "../../../src/features/commercial-map/utils/electricalInfrastructure";
import { pointInPolygon } from "../../../src/features/commercial-map/utils/spatialSurface";
import type {
  MapEntity,
  Coordinate,
} from "../../../src/features/commercial-map/types";

const { base, drawing, rings, before, after } = JSON.parse(
  await readFile(process.argv[2], "utf8"),
) as {
  base: ParkData;
  drawing: Atlas;
  rings: Record<string, { coordinates: Coordinate[][] }>;
  before: Layers & { links: Linkage[] };
  after: Layers & { links: Linkage[] };
};
const current = physicalPresentation(base).entities;
const prototype = current.find((e) => e.classification === "SELLABLE_LOT")!;
const byName = new Map(current.map((e) => [e.publicIdentifier, e]));
const amended: MapEntity[] = [
  ...current
    .filter(
      (e) =>
        e.classification !== "SELLABLE_LOT" &&
        !["RUA-LESTE-EXPORURAL", "RUA-UBIRETAMA-LATERAL-R55"].includes(
          e.publicIdentifier,
        ),
    )
    .map((e) => ({ ...e })),
  ...Object.entries(rings).map(([key, g]) => {
    const ref = byName.get(key) ?? prototype;
    return {
      ...ref,
      publicIdentifier: key,
      geometry: { ...ref.geometry, coordinates: g.coordinates },
    };
  }),
];
if (process.argv[3]) {
  const live = (await readFile(process.argv[3], "utf8"))
    .trim()
    .split("\n")
    .map((row) => JSON.parse(row));
  for (const test of amended) {
    const e = live.find((r) => r.k === test.publicIdentifier);
    if (e) test.geometry = { ...test.geometry, coordinates: e.g.coordinates };
  }
}
function verify(entities: MapEntity[], canonical: boolean) {
  const start = performance.now();
  const snapshot = JSON.stringify(entities);
  const grid = electricalGrid(drawing, before.links, entities);
  const ms = performance.now() - start;
  const rods = grid.layout.placements.filter((p) => p.node.type === "POLE");
  const equipment = grid.layout.placements.filter(
    (p) => p.node.type === "TRANSFORMER",
  );
  const obstacles = buildElectricalPoleConstraints(entities, true);
  const overRoad = grid.layout.placements.filter((p) =>
    obstacles.some(
      (v) => v.road && pointInPolygon(p.renderPosition, v.polygon),
    ),
  );
  if (canonical)
    for (const p of rods.filter((v) => !v.poleAudit?.resolved))
      console.log(
        "unresolved",
        p.node.sourceMarkerId,
        p.node.position,
        p.poleAudit,
      );
  if (canonical)
    console.log(
      "canonical",
      canonical,
      "ms",
      ms.toFixed(0),
      "pole models",
      rods.length,
      "offset",
      rods.filter((p) => p.placementStatus !== "DIRECT").length,
      "road",
      overRoad.map((p) => p.node.sourceMarkerId),
      "unresolved",
      rods
        .filter((p) => !p.poleAudit?.resolved)
        .map((p) => p.node.sourceMarkerId),
    );
  const outside = drawing.points.filter(
    (p) =>
      p.kind === "pole" &&
      p.lot &&
      !pointInPolygon(
        grid.positions.get(p.code)!.renderPosition,
        rings[p.lot].coordinates[0],
      ),
  );
  if (canonical)
    console.log(
      "assembly",
      grid.layout.independentAssemblyY,
      "outside",
      outside.map((v) => [v.code, v.lot]).slice(0, 12),
    );
  if (canonical) {
    assert.equal(outside.length, 0);
    assert.equal(overRoad.length, 0);
    assert(rods.every((p) => p.poleAudit?.resolved));
    assert(grid.layout.independentAssemblyY != null);
  }
  assert.equal(rods.length, 406);
  assert.equal(equipment.length, 20);
  assert.equal(equipment.filter((p) => p.bracket?.integrated).length, 5);
  assert(
    equipment.every(
      (p) => p.bracket && p.groundElevation > p.bracket.ground + 0.8,
    ),
  );
  assert.equal(
    grid.connections.filter((x) => x.kind === "TRANSFORMER_SERVICE_DROP")
      .length,
    15,
  );
  // Cross-check the broad phase against the complete source geometry.
  const byIdentifier = new Map(entities.map((e) => [e.publicIdentifier, e]));
  const surfaces = indexElectricalSurfaces(entities).filter(
    (s) =>
      s.entity.geometry.extrusionHeight < 0.3 ||
      ["QUADRA", "SELLABLE_LOT"].includes(s.entity.classification),
  );
  for (const p of rods) {
    const { node, renderPosition } = p;
    const full = resolveElectricalPoleClearance(
      node,
      node.position,
      byIdentifier,
      obstacles,
      p.poleAudit?.sourceLotIdentifier ?? null,
    );
    assert.equal(
      p.groundElevation,
      groundElevationAtPosition(node, renderPosition, surfaces),
    );
    if (full.resolved) {
      assert.deepEqual(renderPosition, full.position, node.sourceMarkerId);
      assert.deepEqual(
        p.poleAudit?.conflicts,
        full.conflicts,
        node.sourceMarkerId,
      );
    }
  }
  // A support review may replace a transformer and its service drop. No
  // mutation of earlier results or of the original pole layout is allowed.
  const prepared = prepareElectricalGrid(drawing, entities);
  const initial = linkElectricalGrid(prepared, before.links);
  const changed = electricalGrid(drawing, after.links, entities);
  const updated = linkElectricalGrid(prepared, after.links);
  const restored = linkElectricalGrid(prepared, before.links);
  assert.deepEqual(initial, grid);
  assert.deepEqual(updated, changed);
  assert.deepEqual(restored, grid);
  const wires = (g: typeof grid) =>
    buildElectricalWirePositions(
      g.nodes,
      g.connections,
      entities,
      false,
      g.layout.placements,
      g.layout.crossarms,
    );
  assert.deepEqual(wires(updated), wires(changed));
  assert.deepEqual(wires(restored), wires(grid));
  for (const r of rods)
    assert.equal(
      updated.positions.get(r.node.sourceMarkerId),
      initial.positions.get(r.node.sourceMarkerId),
    );
  const t = changed.positions.get("transformer-ref-002")!;
  assert.equal(t.bracket?.host, "pole-ref-190");
  assert.deepEqual(
    t.bracket?.axis,
    changed.positions.get("pole-ref-190")?.renderPosition,
  );
  assert(Math.abs(t.groundElevation - t.bracket!.ground - 4 * 0.14731) < 1e-6);
  assert.equal(
    changed.positions.get("transformer-ref-003")!.bracket,
    undefined,
  );
  assert.equal(
    changed.positions.get("transformer-ref-001")!.bracket,
    undefined,
  );
  assert.equal(
    changed.positions.get("transformer-ref-004")!.bracket,
    undefined,
  );
  for (const span of grid.connections.filter(
    (s) => s.kind === "TRANSFORMER_SERVICE_DROP",
  )) {
    const conductor = buildElectricalWirePositions(
      grid.nodes,
      [span],
      entities,
      false,
      grid.layout.placements,
      grid.layout.crossarms,
    );
    const placement = equipment.find((p) => p.node.id === span.toNodeId)!;
    const [[x, z], angle] = [
      placement.renderPosition,
      placement.rotationRadians,
    ];
    const pitch = Math.sign(
      (conductor[conductor.length - 3] - x) * Math.cos(angle) -
        (conductor[conductor.length - 1] - z) * Math.sin(angle),
    );
    assert(Math.abs(pitch) === 1);
    for (const i of [0, 1, 2]) {
      const offset = (i - 1) * 0.11 * pitch;
      const n = ((i + 1) * conductor.length) / 3 - 3;
      assert(
        Math.hypot(
          conductor[n] - x - Math.cos(angle) * offset,
          conductor[n + 1] -
            placement.groundElevation -
            placement.node.height -
            0.145,
          conductor[n + 2] - z + Math.sin(angle) * offset,
        ) < 1e-5,
        span.id,
      );
    }
  }
  assert.equal(JSON.stringify(entities), snapshot);
}
verify(current, false);
verify(amended, true);
console.log(
  "M05 PASS graphical defaults, original pivots, three phases, mounting heights and reviewed exceptions",
);
