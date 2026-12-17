import { describe, expect, it } from "vitest";
import {
  ShaderLib,
  Vector3,
  type MeshStandardMaterial,
  type WebGLRenderer,
} from "three";
import {
  createResidentialRoof,
  createResidentialSharedAssets,
} from "@/features/commercial-map/utils/lateralResidentialAssets";
import { LATERAL_DISTRICT_METERS_TO_WORLD } from "@/features/commercial-map/data/lateralResidentialDistrict";
import { buildLateralResidentialRenderPlan } from "@/features/commercial-map/utils/lateralResidentialGeometry";

describe("metric roof frames", () => {
  it.each([false, true])(
    "keeps an orthogonal, non-collapsed basis on every face, hip=%s",
    (hip) => {
      const geometry = createResidentialRoof(hip);
      const { position, uv, normal, hipped } = geometry.attributes;
      expect(hipped.count).toBe(position.count);
      expect(hipped.array.every((value) => value === Number(hip))).toBe(true);
      for (const roof of buildLateralResidentialRenderPlan().flatMap((cell) =>
        hip ? cell.batches.hipRoof : cell.batches.gableRoof,
      )) {
        const size = new Vector3(...roof.scale).divideScalar(
          LATERAL_DISTRICT_METERS_TO_WORLD,
        );
        for (let i = 0; i < position.count; i += 3) {
          const end = Math.abs(normal.getX(i)) > 0.5;
          const u = end ? size.z : size.x;
          const v = Math.hypot(
            size.y,
            end ? (hip ? size.x * 0.26 : 0) : size.z / 2,
          );
          const vertex = (j: number) =>
            new Vector3().fromBufferAttribute(position, j).multiply(size);
          for (const [a, b] of [
            [i, i + 1],
            [i + 1, i + 2],
            [i + 2, i],
          ]) {
            const uvDistance = Math.hypot(
              (uv.getX(a) - uv.getX(b)) * u,
              (uv.getY(a) - uv.getY(b)) * v,
            );
            expect(uvDistance, roof.id).toBeCloseTo(
              vertex(a).distanceTo(vertex(b)),
              4,
            );
          }
        }
      }
      geometry.dispose();
    },
  );
  it("shares the filtered material across the two roof geometries", () => {
    const assets = createResidentialSharedAssets(false);
    const hip = assets.materials.hipRoof as MeshStandardMaterial;
    expect(hip.customProgramCacheKey()).toEqual(
      assets.materials.gableRoof.customProgramCacheKey(),
    );
    const shader = { ...ShaderLib.standard, uniforms: {} };
    hip.onBeforeCompile(
      shader as Parameters<typeof hip.onBeforeCompile>[0],
      {} as WebGLRenderer,
    );
    expect(shader.vertexShader).toContain("instanceMatrix");
    expect(shader.vertexShader).toContain("attribute float hipped");
    expect(shader.fragmentShader).toContain("min(toHip.x,toHip.y)");
    expect(shader.fragmentShader).toContain("fwidth");
    assets.dispose();
  });
});
