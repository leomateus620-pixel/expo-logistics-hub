import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  applyPavingFinish,
  createResidentialElevationGeometry,
  installWallFinish,
  setPavingCoordinates,
} from "@/features/commercial-map/utils/residentialFrontageFinish";
import {
  buildLateralResidentialRenderPlan,
  districtBatchesForDisplay,
} from "@/features/commercial-map/utils/lateralResidentialGeometry";
import { createResidentialGround } from "@/features/commercial-map/utils/lateralResidentialAssets";
import { LATERAL_DISTRICT_METERS_TO_WORLD as M } from "@/features/commercial-map/data/lateralResidentialDistrict";
import { applyParkSurfaceDetail } from "@/features/commercial-map/components/canvas/parkSurfaceMaterial";

const cells = buildLateralResidentialRenderPlan();

describe("Acabamentos de chegada da avenida", () => {
  it("distingue madeira e aço no lote de alvenaria sem duplicar as entradas", () => {
    const counts = [0, 0, 0];
    for (const { batches } of cells) {
      const { masonry } = districtBatchesForDisplay(batches);
      const geometry = createResidentialElevationGeometry(masonry);
      const tag = geometry.getAttribute("entrance");
      expect(tag).toBeInstanceOf(THREE.InstancedBufferAttribute);
      expect(tag.count).toBe(masonry.length);
      expect(tag.array.byteLength).toBe(masonry.length);
      masonry.forEach(({ id }, index) => {
        const kind = tag.getX(index);
        counts[kind]++;
        if (kind === 1) expect(id).toMatch(/-entry-door$/);
        if (kind === 2) expect(id).toMatch(/-garage-shutter$/);
      });
      geometry.dispose();
    }
    expect(counts.slice(1)).toEqual([46, 37]);
  });

  it("mantém o piso anterior no gramado e orienta cada junta na direção de passagem", () => {
    let drives = 0;
    let walks = 0;
    for (const cell of cells) {
      const merged = createResidentialGround(cell.surfaces);
      expect(merged.getAttribute("districtPath").count).toBe(
        merged.getAttribute("position").count,
      );
      merged.dispose();
      for (const surface of cell.surfaces) {
        const isDrive = surface.id.endsWith("-driveway");
        const isWalk = surface.id.endsWith("-footpath");
        const isShared = surface.id.includes("-shared-access-");
        expect(Boolean(surface.travel)).toBe(isDrive || isWalk || isShared);
        const geometry = createResidentialGround([surface]);
        const uv = geometry.getAttribute("districtPath");
        const values = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
        if (!surface.travel) {
          expect(uv.array.every((n) => n === 0)).toBe(true);
        } else {
          const width = uv.getZ(0);
          expect(width).toBeGreaterThan(0.5);
          expect(
            Array.from({ length: uv.count }, (_, i) => uv.getZ(i)),
          ).toEqual(Array(4).fill(width));
          expect(Math.min(...values)).toBeCloseTo(-width / 2, 3);
          expect(Math.max(...values)).toBeCloseTo(width / 2, 3);
          if (isDrive) {
            drives++;
            expect(width).toBeGreaterThan(2.28);
          } else {
            if (isWalk) walks++;
            expect(width).toBeLessThan(2.28);
          }
        }
        geometry.dispose();
      }
    }
    expect([drives, walks]).toEqual([37, 37]);
  });

  it("conserva o passo métrico em um corredor girado, inclusive com contorno invertido", () => {
    const rectangle = [
      [0, 0],
      [3, 4],
      [2.2, 4.6],
      [-0.8, 0.6],
    ].map(([x, z]) => [x * M, z * M] as const);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        rectangle
          .slice()
          .reverse()
          .flatMap(([x, z]) => [x, 0, z]),
        3,
      ),
    );
    setPavingCoordinates(geometry, {
      id: "controle",
      elevation: 0,
      polygon: rectangle,
      travel: "width",
      color: "#ffffff",
    });
    const path = geometry.getAttribute("districtPath");
    for (let i = 0; i < 4; ++i) {
      expect(path.getX(i)).toBeCloseTo(i < 2 ? 0.5 : -0.5);
      expect(path.getY(i)).toBeCloseTo(i === 1 || i === 2 ? 5 : 0);
      expect(path.getZ(i)).toBeCloseTo(1);
    }
    geometry.dispose();
  });

  it("combina a paginação com o material do parque em ambos os perfis", () => {
    const ground = new THREE.MeshStandardMaterial();
    ground.onBeforeCompile = applyPavingFinish;
    const wall = new THREE.MeshStandardMaterial();
    installWallFinish(wall);
    for (const reduced of [false, true]) {
      applyParkSurfaceDetail(ground, { grainStrength: 0.16 }, reduced);
      for (const material of [ground, wall]) {
        const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
        material.onBeforeCompile(
          shader as Parameters<typeof material.onBeforeCompile>[0],
          {} as THREE.WebGLRenderer,
        );
        expect(shader.vertexShader).toContain(
          material === ground
            ? "attribute vec3 districtPath"
            : "attribute float entrance",
        );
        expect(shader.fragmentShader).toContain(
          material === ground ? "longJoint" : "leafSize",
        );
        expect(shader.fragmentShader).toContain("fwidth");
      }
    }
    ground.dispose();
    wall.dispose();
  });
});
