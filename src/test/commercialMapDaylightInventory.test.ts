import { describe, expect, it } from "vitest";
import { buildExteriorArchitectureScene } from "@/features/commercial-map/utils/exteriorArchitectureScene";
import {
  CylinderGeometry,
  MeshStandardMaterial,
  ShaderLib,
  Vector3,
  type WebGLRenderer,
} from "three";
import { createInternalTrunkGeometry } from "@/features/commercial-map/utils/internalTreeVisuals";
import { arenaSurface } from "@/features/commercial-map/components/canvas/arenaSurface";
import {
  exposedWalls,
  nearestBay,
  reserve,
} from "@/features/commercial-map/utils/residentialFacade";

describe("district reference", () => {
  it("keeps the individual building assignments from the pre-daylight park in both vegetation modes", () => {
    const houses = {
      26: "H03",
      29: "H10",
      30: "H06",
      812: "H10",
      815: "H09",
      816: "H06",
      819: "H09",
      1069: "H15",
      1073: "H10",
      1444: "H04",
      1449: "H09",
      1762: "H03",
      1763: "H08",
      1764: "H05",
      1767: "H02",
      1768: "H17",
      1771: "H03",
      1772: "H02",
      1855: "H10",
    };
    const expected = new Map(
      Object.entries(houses).map(([id, model]) => [
        "neighbourhood-house-" + id,
        model,
      ]),
    );
    expected.set("roadside-house-20", "R03");
    expected.set("roadside-house-22", "R05");
    expected.set("roadside-house-23", "R04");
    for (const greenery of [false, true]) {
      const scene = buildExteriorArchitectureScene(greenery);
      try {
        for (const { id, model } of scene.assignments) {
          if (expected.has(id)) expect(model, id).toBe(expected.get(id));
        }
        expect(scene.assignments.map((a) => a.id)).toEqual(
          expect.arrayContaining([...expected.keys()]),
        );
      } finally {
        scene.dispose();
      }
    }
  });
  it("removes an obstructing wing only on the affected floor and never shrinks a reserved bay", () => {
    const volumes = [
      { x: 0, z: 0, width: 10, depth: 6, base: 0, height: 6 },
      { x: 1, z: -4, width: 4, depth: 3, base: 0, height: 1.6 },
    ];
    const street = exposedWalls(volumes, "z", -1, 0, 2.12);
    expect(street).toEqual([
      { start: -5, end: -1, face: -3 },
      { start: 3, end: 5, face: -3 },
    ]);
    expect(exposedWalls(volumes, "z", -1, 3, 5)).toEqual([
      { start: -5, end: 5, face: -3 },
    ]);
    expect(nearestBay(street, 1, 2.6, 0.15)?.center).toBeCloseTo(-2.45);
    expect(nearestBay(reserve(street, -4, -1), 1, 2.6, 0.15)).toBeUndefined();
    expect(reserve(street, 5, 6)).toEqual(street);
  });
});

describe("arena finishes", () => {
  it("shares one filtered shader across physical modules and keeps reduced graphics free of the extra program", () => {
    const keys = new Set<string>();
    for (const kind of ["terrace", "fascia", "sheet", "tactile"] as const) {
      const material = new MeshStandardMaterial();
      const key = material.customProgramCacheKey();
      expect(arenaSurface(material, kind, true).customProgramCacheKey()).toBe(
        key,
      );
      arenaSurface(material, kind, false);
      keys.add(material.customProgramCacheKey());
      const shader = {
        ...ShaderLib.standard,
        uniforms: {} as Record<string, { value: unknown }>,
      };
      material.onBeforeCompile(
        shader as Parameters<typeof material.onBeforeCompile>[0],
        {} as WebGLRenderer,
      );
      expect(shader.vertexShader).toContain("instanceMatrix * point");
      expect(shader.fragmentShader).toContain("fwidth(cell)");
      expect(shader.uniforms.arenaProfile.value).toHaveLength(4);
      expect(shader.uniforms.uParkGrainStrength).toBeDefined();
      material.dispose();
    }
    expect(keys.size).toBe(1);
  });
});

describe("internal trees beside the Arvoredo walk", () => {
  it.each([6, 8] as const)(
    "keeps the planting envelope, junctions, cap and triangle count with %i sides",
    (sides) => {
      const source = new CylinderGeometry(0.62, 1, 1, sides, 2);
      const tree = createInternalTrunkGeometry(sides);
      try {
        expect(tree.index?.count).toBe(source.index?.count);
        const points = tree.getAttribute("position"),
          normals = tree.getAttribute("normal");
        expect(points.count).toBe(source.getAttribute("position").count);
        const foot = new Set<number>();
        const ring = new Set<string>();
        const cap = new Set<string>();
        for (let i = 0; i < points.count; i++) {
          const point = new Vector3().fromBufferAttribute(points, i);
          const radius = Math.hypot(point.x, point.z);
          expect(radius).toBeLessThanOrEqual(1.000001);
          expect(point.y).toBeGreaterThanOrEqual(-0.5);
          expect(
            new Vector3().fromBufferAttribute(normals, i).length(),
          ).toBeCloseTo(1, 5);
          if (point.y === 0.5)
            expect(point.toArray()).toEqual(
              new Vector3()
                .fromBufferAttribute(source.getAttribute("position"), i)
                .toArray(),
            );
          if (radius > 0 && point.y === -0.5) {
            foot.add(Math.round(radius * 100));
            (normals.getY(i) === -1 ? cap : ring).add(
              [point.x, point.z].map((n) => Math.round(n * 1000)).join("/"),
            );
          }
        }
        expect(foot).toEqual(new Set([79, 100]));
        expect(ring.size).toEqual(sides);
        expect(cap).toEqual(ring);
        for (let row = 0; row < 3; row++) {
          const first = row * (sides + 1);
          expect(
            new Vector3().fromBufferAttribute(normals, first).toArray(),
          ).toEqual(
            new Vector3().fromBufferAttribute(normals, first + sides).toArray(),
          );
        }
      } finally {
        source.dispose();
        tree.dispose();
      }
    },
  );
});
