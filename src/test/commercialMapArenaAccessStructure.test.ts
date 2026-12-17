import { describe, expect, it } from "vitest";
import { createArenaRails } from "@/features/commercial-map/components/canvas/arenaRails";
import { OFFICIAL_REFERENCE_ENTITIES } from "@/features/commercial-map/data/officialReference2026";
import {
  ARENA_FRONT_LAYOUT,
  PARK_ENVIRONMENT_FEATURES,
  shouldRenderArenaAccess,
  sourceBoundsToLocal,
} from "@/features/commercial-map/data/parkEnvironment";
import { ARENA_TERRAIN_TOP_ELEVATION } from "@/features/commercial-map/data/arenaTerrain";
import {
  ARENA_ACCESS_REFERENCE,
  ARENA_ACCESS_RENDER_BUDGET,
  ARENA_ACCESS_STRUCTURE_ID,
  createArenaAccessLayout,
} from "@/features/commercial-map/utils/arenaAccessStructure";
import {
  MIRANTE_COMPLEX,
  miranteComplexSourceBoundsToLocal,
} from "@/features/commercial-map/data/miranteComplexReconstruction";
import { miranteStreetEdge } from "@/features/commercial-map/utils/miranteStreetEdge";
import { strategicLandmarkBounds } from "@/features/commercial-map/utils/landmarks";

function officialEntity(publicIdentifier: string) {
  const entity = OFFICIAL_REFERENCE_ENTITIES.find(
    (candidate) => candidate.publicIdentifier === publicIdentifier,
  );
  if (!entity) throw new Error(`Entidade oficial ausente: ${publicIdentifier}`);
  return entity;
}

describe("conexão coberta entre Mirante e escadaria da Arena", () => {
  it("fica ao sul de D3, a oeste e em frente aos degraus sem ocupar a escadaria", () => {
    const access = sourceBoundsToLocal(
      ARENA_FRONT_LAYOUT.accessCanopy.sourceBounds,
    );
    const stairs = sourceBoundsToLocal(ARENA_FRONT_LAYOUT.stairs.sourceBounds);
    const mirante = strategicLandmarkBounds(officialEntity("D3"));
    const overlapWithMiranteOnX =
      Math.min(access.maxX, mirante.maxX) - Math.max(access.minX, mirante.minX);
    const overlapWithStairsOnZ =
      Math.min(access.maxZ, stairs.maxZ) - Math.max(access.minZ, stairs.minZ);

    expect(access.minZ).toBeGreaterThanOrEqual(mirante.maxZ);
    expect(overlapWithMiranteOnX).toBeGreaterThan(0);
    expect(access.maxX).toBeLessThan(stairs.minX);
    expect(overlapWithStairsOnZ).toBeGreaterThan(0);
    expect(ARENA_FRONT_LAYOUT.accessCanopy.longAxis).toBe("z");
    expect(ARENA_FRONT_LAYOUT.accessCanopy.arenaSide).toBe("east");
    expect(ARENA_FRONT_LAYOUT.accessCanopy.sideWallEnd).toBe("north");
  });

  it("forma dez V estruturais repetidos nas duas faces e apoia todos na plataforma", () => {
    const bounds = sourceBoundsToLocal(
      ARENA_FRONT_LAYOUT.accessCanopy.sourceBounds,
    );
    const layout = createArenaAccessLayout(bounds, ARENA_TERRAIN_TOP_ELEVATION);
    const supports = layout.segments.filter(
      (segment) => segment.role === "V_SUPPORT",
    );

    expect(layout.structure.bayCount).toBe(5);
    expect(layout.structure.bayBoundaries).toHaveLength(
      layout.structure.bayCount + 1,
    );
    expect(supports).toHaveLength(layout.structure.bayCount * 2 * 2);

    [layout.structure.frontX, layout.structure.rearX].forEach(
      (faceX, faceIndex) => {
        for (let bay = 0; bay < layout.structure.bayCount; bay += 1) {
          const pair = supports.filter((support) =>
            support.id.startsWith(`arena-access:v:${faceIndex}:${bay}:`),
          );
          expect(pair).toHaveLength(2);
          expect(pair[0].start).toEqual(pair[1].start);
          expect(pair[0].start[0]).toBeCloseTo(faceX, 12);
          expect(pair[0].start[1]).toBeCloseTo(layout.platform.topY, 12);
          expect(
            pair.map((support) => support.end[2]).sort((a, b) => a - b),
          ).toEqual([
            layout.structure.bayBoundaries[bay],
            layout.structure.bayBoundaries[bay + 1],
          ]);
          pair.forEach((support) => {
            expect(support.end[1]).toBeGreaterThan(support.start[1]);
            expect(support.thickness).toBeGreaterThan(0);
          });
        }
      },
    );

    expect(
      layout.segments.some((segment) => segment.role === "ROOF_TRUSS"),
    ).toBe(true);
    expect(
      layout.segments.some((segment) => segment.role === "LONGITUDINAL_TRUSS"),
    ).toBe(true);
    expect(layout.sideWall.end).toBe("north");
    expect(layout.platform.thickness).toBeLessThan(0.05);
    expect(layout.roof.eaveY - layout.platform.topY).toBeGreaterThanOrEqual(
      0.78,
    );
    expect(layout.roof.eaveY - layout.platform.topY).toBeLessThanOrEqual(0.88);
    expect(layout.roof.ridgeY).toBeGreaterThan(1.05);
    expect(layout.roof.ridgeY).toBeLessThanOrEqual(1.16);
    expect(
      layout.boxes.some(
        (box) => box.role === "SIDE_WALL" && box.position[2] < 0,
      ),
    ).toBe(true);
    expect(
      layout.segments.some((segment) => segment.role === "BIKE_RACK"),
    ).toBe(true);
  });

  it.each([false, true])(
    "fecha a testeira da Arena no canto sul e apoia o painel norte fora da faixa tátil (reduzido %s)",
    (reduced) => {
      const bounds = sourceBoundsToLocal(
        ARENA_FRONT_LAYOUT.accessCanopy.sourceBounds,
      );
      const sidewalk = sourceBoundsToLocal(
        MIRANTE_COMPLEX.sidewalk.sourceBounds,
      );
      const model = createArenaAccessLayout(
        bounds,
        ARENA_TERRAIN_TOP_ELEVATION,
        reduced,
      );
      const wall = model.boxes.find(
        (b) => b.id === "arena-access:street-return",
      )!;
      const fascia = model.boxes.find(
        (b) => b.id === "arena-access:fascia:road",
      )!;
      const ends = model.boxes.filter((b) =>
        b.id.startsWith("arena-access:fascia:end:"),
      );
      const outside = wall.position[0] - wall.scale[0] / 2;
      expect(outside).toBeCloseTo(-model.roof.halfSpan, 10);
      expect(bounds.centerX + outside).toBeGreaterThan(
        sidewalk.minX +
          MIRANTE_COMPLEX.sidewalk.tactileOffsetFromRoad +
          MIRANTE_COMPLEX.sidewalk.tactileWidth / 2,
      );
      expect(wall.position[1] - wall.scale[1] / 2).toBeCloseTo(
        model.platform.topY,
        10,
      );
      expect(wall.position[1] + wall.scale[1] / 2).toBeGreaterThan(
        model.roof.ridgeY,
      );
      expect(wall.position[2] - wall.scale[2] / 2).toBeCloseTo(
        -model.depth / 2,
        10,
      );
      expect(wall.position[2] + wall.scale[2] / 2).toBeCloseTo(
        model.structure.bayBoundaries[1],
        10,
      );
      expect(fascia.position[2] - fascia.scale[2] / 2).toBeCloseTo(
        model.structure.bayBoundaries[1],
        10,
      );
      expect(fascia.position[2] + fascia.scale[2] / 2).toBeCloseTo(
        model.roof.depth / 2,
        10,
      );
      expect(ends).toHaveLength(2);
      for (const edge of ends) {
        const angle = edge.rotation![2];
        expect(Math.abs(angle)).toBeCloseTo(model.roof.angle, 10);
        expect(edge.position[0] * angle).toBeLessThan(0);
        expect(edge.position[2] + edge.scale[2] / 2).toBeCloseTo(
          model.roof.depth / 2 - 0.004,
          10,
        );
        // Check the two actual corners of the bevel. Testing only the
        // centre left a triangular gap at the junction with the long wrap.
        const reach = edge.scale[0] * Math.cos(angle);
        const bevel = (edge.scale[1] * Math.abs(Math.sin(angle))) / 2;
        expect(reach - bevel).toBeGreaterThan(
          model.roof.halfSpan - fascia.scale[0],
        );
        expect(reach + bevel).toBeLessThan(model.roof.halfSpan);
      }
      for (const sheet of model.boxes.filter(
        (piece) => piece.role === "ROOF",
      )) {
        const angle = Math.abs(sheet.rotation![2]);
        const inset = model.roof.halfSpan - sheet.scale[0] * Math.cos(angle);
        const bevel = (sheet.scale[1] * Math.sin(angle)) / 2;
        expect(inset - bevel).toBeGreaterThan(0);
        expect(inset + bevel).toBeLessThan(fascia.scale[0]);
        expect(
          sheet.position[1] + (sheet.scale[0] * Math.sin(angle)) / 2,
        ).toBeCloseTo(model.roof.ridgeY, 10);
        const end = sheet.position[2] + sheet.scale[2] / 2;
        expect(end).toBeCloseTo(ends[0].position[2], 10);
      }
    },
  );

  it("permanece apresentação não comercial, não selecionável e sem entidade duplicada", () => {
    const feature = PARK_ENVIRONMENT_FEATURES.find(
      (candidate) => candidate.id === ARENA_ACCESS_STRUCTURE_ID,
    );

    expect(ARENA_ACCESS_REFERENCE).toMatchObject({
      createsMapEntity: false,
      selectable: false,
      placementStatus: "FIELD_REVIEW_RECOMMENDED",
    });
    expect(feature).toMatchObject({
      id: ARENA_ACCESS_STRUCTURE_ID,
      classification: "NON_COMMERCIAL_STRUCTURE",
      isSellable: false,
      contributesToCommercialMetrics: false,
    });
    expect(
      OFFICIAL_REFERENCE_ENTITIES.some(
        (entity) =>
          entity.id === ARENA_ACCESS_STRUCTURE_ID ||
          entity.publicIdentifier === ARENA_ACCESS_STRUCTURE_ID,
      ),
    ).toBe(false);

    const d1 = officialEntity("D1");
    const d3 = officialEntity("D3");
    expect(shouldRenderArenaAccess([d1, d3])).toBe(true);
    expect(shouldRenderArenaAccess([d1])).toBe(true);
    expect(shouldRenderArenaAccess([d3])).toBe(false);
  });

  it("respeita o budget estático nas qualidades completa e reduzida", () => {
    const bounds = sourceBoundsToLocal(
      ARENA_FRONT_LAYOUT.accessCanopy.sourceBounds,
    );

    [false, true].forEach((reducedGraphics) => {
      const layout = createArenaAccessLayout(
        bounds,
        ARENA_TERRAIN_TOP_ELEVATION,
        reducedGraphics,
      );
      const rails = createArenaRails(layout, reducedGraphics);
      try {
        expect(rails.index!.count / 3).toBe(layout.diagnostics.railTriangles);
        expect(rails.groups).toHaveLength(0);
        expect(rails.boundingBox!.min.y).toBeCloseTo(layout.platform.topY, 6);
        expect(rails.boundingBox!.max.x).toBeLessThan(layout.width / 2);
        expect(rails.boundingBox!.max.z).toBeLessThan(layout.depth / 2);
        expect(rails.boundingBox!.min.z).toBeGreaterThan(-layout.depth / 2);
        expect(rails.attributes.normal.array.every(Number.isFinite)).toBe(true);
      } finally {
        rails.dispose();
      }
      expect(layout.diagnostics.triangles).toBeLessThanOrEqual(
        ARENA_ACCESS_RENDER_BUDGET.maxTriangles,
      );
      expect(layout.diagnostics.primaryDrawCalls).toBeLessThanOrEqual(
        ARENA_ACCESS_RENDER_BUDGET.maxPrimaryDrawCalls,
      );
      expect(layout.diagnostics.segmentCount).toBeLessThanOrEqual(
        ARENA_ACCESS_RENDER_BUDGET.maxSegments,
      );
      expect(layout.diagnostics.boxCount).toBeLessThanOrEqual(
        ARENA_ACCESS_RENDER_BUDGET.maxBoxes,
      );
      expect(layout.diagnostics.shadowCasterBatches).toBeLessThanOrEqual(
        ARENA_ACCESS_RENDER_BUDGET.maxShadowCasterBatches,
      );
    });
    expect(ARENA_ACCESS_RENDER_BUDGET.textures).toBe(0);
    expect(ARENA_ACCESS_RENDER_BUDGET.animatedObjects).toBe(0);
  });
});

it("encaixa a pintura da guia no passeio, sem duplicar a face vista da Rua Brasília", () => {
  const sidewalk = miranteComplexSourceBoundsToLocal(
    MIRANTE_COMPLEX.sidewalk.sourceBounds,
  );
  const apron = miranteComplexSourceBoundsToLocal(
    MIRANTE_COMPLEX.southApron.sourceBounds,
  );
  const { concrete, curb } = miranteStreetEdge(sidewalk, apron, 0.03);
  const bound = (part: (typeof concrete)[number], axis: number, side: -1 | 1) =>
    part.position[axis] + (side * part.scale[axis]) / 2;
  const [walk, patio, riser] = concrete;
  const [west, south] = curb;
  const { road, sidewalk: top } = MIRANTE_COMPLEX.levels;
  expect(bound(west, 0, -1)).toBeCloseTo(sidewalk.minX, 10);
  expect(bound(west, 0, 1)).toBeCloseTo(bound(walk, 0, -1), 10);
  expect(bound(walk, 0, 1)).toBeCloseTo(sidewalk.maxX, 10);
  expect(bound(south, 2, -1)).toBeCloseTo(bound(patio, 2, 1), 10);
  expect(bound(south, 2, 1)).toBeCloseTo(apron.maxZ, 10);
  expect(bound(riser, 1, -1)).toBeCloseTo(road, 10);
  expect(bound(riser, 1, 1)).toBeCloseTo(bound(west, 1, -1), 10);
  expect(bound(riser, 0, -1)).toBeGreaterThan(sidewalk.minX);
  expect(bound(walk, 1, 1)).toBeCloseTo(top, 10);
  expect(bound(patio, 1, 1)).toBeCloseTo(top, 10);
  expect(west.scale[1]).toBeLessThan((top - road) / 3);
  expect(walk.position[0] - walk.scale[0] / 2).toBeLessThan(
    sidewalk.minX +
      MIRANTE_COMPLEX.sidewalk.tactileOffsetFromRoad -
      MIRANTE_COMPLEX.sidewalk.tactileWidth / 2,
  );
});
