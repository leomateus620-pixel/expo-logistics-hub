import { describe, expect, it } from "vitest";
import { Quaternion, Vector3 } from "three";
import { ACCESS_JUNCTION } from "../features/commercial-map/data/accessJunctionReconstruction";
import { COMMERCIAL_ELECTRICAL_POLES } from "../features/commercial-map/data/electricalInfrastructure";
import { RENDERED_EXTERIOR_ENTITIES as exterior } from "../features/commercial-map/data/officialExterior2026";
import {
  GATE_3_ROOF_PROJECTION as roof,
  PARK_ACCESS_GATES,
  QUADRA_A_WALK as walk,
  parkAccessSourcePointToLocal as local,
} from "../features/commercial-map/data/parkAccessSpatialPlan";
import { unionAccessPavement } from "../features/commercial-map/utils/accessJunctionGeometry";
import { resolveElectricalNodePlacements } from "../features/commercial-map/utils/electricalInfrastructure";
import {
  buildElectricalPoleConstraints,
  resolveElectricalPoleClearance,
} from "../features/commercial-map/utils/electricalPolePlacement";
import { buildParkAccessArchitectureModel } from "../features/commercial-map/utils/parkAccessArchitecture";
import {
  gate3Paint,
  quadraAWalkHeight,
  tuparendiPaint,
} from "../features/commercial-map/utils/parkAccessFinishes";
import {
  buildParkAccessRenderModel,
  disposeParkAccessRenderModel,
} from "../features/commercial-map/utils/parkAccessInfrastructure";
import {
  PARK_ACCESS_INFRASTRUCTURE_INPUT as input,
  EXPORURAL_PARK_ACCESS_INFRASTRUCTURE_INPUT as rural,
} from "../features/commercial-map/utils/parkAccessSpatialPlanAdapter";
import {
  distanceToPolygon,
  pointInPolygon,
} from "../features/commercial-map/utils/spatialSurface";
import {
  TUPARENDI_LANDMARK as marker,
  tuparendiLandmarkGeometry,
} from "../features/commercial-map/utils/tuparendiLandmark";
import {
  buildVisitWorld,
  visitBoxPolygon,
} from "../features/commercial-map/visit/VisitWorld";

const gate = PARK_ACCESS_GATES.gate3;
const registration = exterior.find(
  (entity) => entity.publicIdentifier === "A3",
)!;
const [x, z] = gate.roofCenter;

describe("Acesso compartilhado da FENASOJA", () => {
  it("reproduz o conflito da cobertura antiga e preserva o poste de origem fora de todos os corpos novos", () => {
    const poles = resolveElectricalNodePlacements(
      COMMERCIAL_ELECTRICAL_POLES,
      exterior,
      true,
    );
    const original = poles.find(
      (p) => p.node.sourceMarkerId === "pole-ref-397",
    )!;
    const old = visitBoxPolygon(
      ...gate.anchor,
      30 * 0.15 * 1.06,
      6.5 * 0.15 * 0.84,
      Math.PI / 2 - gate.approachHeadingRadians,
    );
    expect(pointInPolygon(original.node.position, old)).toBe(true);
    expect(original.renderPosition).toEqual(original.node.position);
    expect(gate.anchor).toEqual(local([3935, 4219]));
    expect(Math.max(...roof.map((p) => p[0]))).toBeLessThan(
      local([3940, 0])[0],
    );
    expect(
      Math.min(
        ...poles.map(
          (p) => distanceToPolygon(p.renderPosition, roof) - p.node.radius,
        ),
      ),
    ).toBeGreaterThan(0.045);
    // A future pole inside the eave but outside A3's small cadastral marker
    // must be moved even when only the gate is included in a public scope.
    const position: [number, number] = [x - 0.31, z - 0.96];
    expect(pointInPolygon(position, registration.geometry.coordinates[0])).toBe(
      false,
    );
    const result = resolveElectricalPoleClearance(
      { ...original.node, position },
      position,
      new Map(),
      buildElectricalPoleConstraints([registration], false),
      null,
    );
    expect(result.conflicts).toContain("A3:roof");
    expect(result.resolved).toBe(true);
    expect(distanceToPolygon(result.position, roof)).toBeGreaterThan(
      original.node.radius,
    );
    for (const p of poles)
      expect(distanceToPolygon(p.renderPosition, walk.polygon)).toBeGreaterThan(
        p.node.radius,
      );
  });

  it.each([false, true])(
    "alinha as três guaritas e os beirais à proteção elétrica em modo econômico = %s",
    (reducedGraphics) => {
      const parts = buildParkAccessArchitectureModel(
        input.gates.filter((g) => g.key === "gate3"),
        null,
        { reducedGraphics },
      );
      expect(
        parts.opaque.filter((p) => /^gate3:booth-\d+$/.test(p.featureId)),
      ).toHaveLength(3);
      const fronts = parts.glass.filter((p) =>
        p.featureId.includes(":front-window"),
      );
      expect(fronts).toHaveLength(3);
      expect(fronts.every((p) => p.position[0] < x)).toBe(true);
      expect(
        parts.glass.filter((p) => p.featureId.includes(":rear-window")),
      ).toHaveLength(3);
      const structure = [
        ...parts.opaque,
        ...parts.glass,
        ...parts.metal,
      ].filter((p) => !p.featureId.includes(":fence-"));
      for (const part of structure) {
        const q = new Quaternion(...part.quaternion);
        for (let i = 0; i < 8; i++) {
          const v = new Vector3(...part.scale)
            .multiply(
              new Vector3(
                i & 1 ? 0.5 : -0.5,
                i & 2 ? 0.5 : -0.5,
                i & 4 ? 0.5 : -0.5,
              ),
            )
            .applyQuaternion(q)
            .add(new Vector3(...part.position));
          expect(
            distanceToPolygon([v.x, v.z], roof),
            part.featureId,
          ).toBeLessThan(0.0001);
        }
      }
    },
  );

  it("deixa dois vãos e a passagem descoberta livres em visita e acompanha as rampas da Quadra A", () => {
    const world = buildVisitWorld({
      entities: [registration],
      trees: [],
      includeContext: true,
    });
    for (const dz of [0, 0.249 * gate.width, 1.44]) {
      const start = {
        x: x - 0.53,
        z: z + dz,
        y: world.ground.heightAt(x - 0.53, z + dz),
      };
      world.move(start, 1.06, 0);
      expect(start.x).toBeCloseTo(x + 0.53, 3);
    }
    const [[walkX, north], [, south]] = walk.centerline;
    for (const step of [north + 0.07, north + 0.32, south - 0.09]) {
      expect(world.ground.heightAt(walkX, step)).toBeCloseTo(
        quadraAWalkHeight(walkX, step),
        5,
      );
    }
    expect(Math.min(...walk.polygon.map((p) => p[0]))).toBeGreaterThanOrEqual(
      local([3988, 0])[0],
    );
    expect(Math.max(...walk.polygon.map((p) => p[0]))).toBeLessThan(
      local([4020, 0])[0],
    );
    expect(world.ground.heightAt(...marker.rail)).toBeCloseTo(marker.ground);
    expect(
      world.collisions.colliders.some((c) => c.id === "tuparendi:letters"),
    ).toBe(true);
    expect(
      world.collisions.colliders.some((c) => c.id === "tuparendi:obelisk"),
    ).toBe(true);
  });

  it("mantém as travessias e a pintura de acesso apoiadas sobre a via", () => {
    const pavement = unionAccessPavement(
      input.roadSurfaces.filter((s) => s.junctionUnion).map((s) => s.polygon),
      input.roundabouts,
    );
    const dividers = input.roundabouts.flatMap((r) => r.splitterIslands ?? []);
    for (const m of [...tuparendiPaint(), ...gate3Paint()]) {
      const dx = m.to[0] - m.from[0],
        dz = m.to[1] - m.from[1],
        k = m.width / 2 / Math.hypot(dx, dz);
      for (const t of [0, 0.5, 1])
        for (const s of [-1, 1]) {
          const point: [number, number] = [
            m.from[0] + dx * t - s * dz * k,
            m.from[1] + dz * t + s * dx * k,
          ];
          const asphalt = pavement.some(
            ([outer, ...holes]) =>
              pointInPolygon(point, outer) &&
              !holes.some((hole) => pointInPolygon(point, hole)),
          );
          expect(
            asphalt && !dividers.some((d) => pointInPolygon(point, d)),
            m.id,
          ).toBe(true);
        }
    }
  });

  it.each([false, true])(
    "mantém o letreiro 3D dentro da ilha e os lotes de renderização em modo econômico = %s",
    (reducedGraphics) => {
      const landmark = tuparendiLandmarkGeometry(
        marker.ground,
        reducedGraphics,
      );
      const scene = buildParkAccessRenderModel(input, { reducedGraphics });
      const isolated = buildParkAccessRenderModel(rural, { reducedGraphics });
      try {
        expect(marker.text).toBe("FENASOJA");
        expect(marker.yaw).toBeCloseTo(-Math.PI / 2);
        const vertices = landmark.attributes.position;
        let radius = 0;
        for (let i = 0; i < vertices.count; i++)
          radius = Math.max(
            radius,
            Math.hypot(
              vertices.getX(i) - ACCESS_JUNCTION.center[0],
              vertices.getZ(i) - ACCESS_JUNCTION.center[1],
            ),
          );
        expect(radius).toBeLessThan(ACCESS_JUNCTION.islandRadius);
        expect(
          scene.architecture.gables!.attributes.position.count,
        ).toBeGreaterThan(vertices.count);
        expect(isolated.architecture.gables).toBeNull();
        expect(scene.diagnostics.estimatedPrimaryDrawCalls).toBeLessThanOrEqual(
          13,
        );
        expect(scene.diagnostics.estimatedShadowDrawCalls).toBeLessThanOrEqual(
          3,
        );
        expect(scene.diagnostics.withinBudget).toBe(true);
      } finally {
        landmark.dispose();
        disposeParkAccessRenderModel(scene);
        disposeParkAccessRenderModel(isolated);
      }
    },
  );
});
