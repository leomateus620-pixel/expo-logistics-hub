import { describe, expect, it } from "vitest";
import { DirectionalLight, Vector3 } from "three";
import {
  COMMERCIAL_MAP_ENVIRONMENT_CONFIG,
  resolveCommercialMapSunriseFrame,
  resolveCommercialMapShadowFrustum,
} from "@/features/commercial-map/data/commercialMapEnvironment";
import { syncDaylightShadowWindow } from "@/features/commercial-map/components/canvas/daylightShadowWindow";
import {
  fitClockShadow,
  setSolarDirection,
} from "@/features/commercial-map/components/canvas/parkTwilight";

describe("park daylight", () => {
  it("uses one oblique key after opening, clock transitions and hydrology", () => {
    const day = new Vector3(...resolveCommercialMapSunriseFrame(1).direction);
    expect(day.length()).toBeCloseTo(1, 8);
    expect(day.x).toBeGreaterThan(0.3);
    expect(day.z).toBeLessThan(-0.5);
    expect((3 * Math.hypot(day.x, day.z)) / day.y).toBeCloseTo(2.5173, 4);
    expect(
      resolveCommercialMapSunriseFrame(1, "hydrological").direction,
    ).toEqual(day.toArray());
    expect(setSolarDirection(new Vector3(), 0, 0).distanceTo(day)).toBeLessThan(
      1e-8,
    );
    expect(
      setSolarDirection(new Vector3(), 0, 0.00001).distanceTo(day),
    ).toBeLessThan(0.0001);
    expect(
      setSolarDirection(new Vector3(), 0.00001, 0).distanceTo(day),
    ).toBeLessThan(0.0001);
    expect(resolveCommercialMapSunriseFrame(0).direction[0]).toBe(0);
  });
  it("contains all corners throughout the turning sunrise, even on a long site", () => {
    const bounds = {
      width: 178,
      depth: 86,
      maxHeight: 12,
      centerX: 0,
      centerZ: 0,
    };
    const fit = resolveCommercialMapShadowFrustum(bounds);
    const camera = new DirectionalLight().shadow.camera;
    Object.assign(camera, {
      left: -fit.halfWidth,
      right: fit.halfWidth,
      top: fit.halfHeight,
      bottom: -fit.halfHeight,
      near: fit.near,
      far: fit.far,
    });
    camera.updateProjectionMatrix();
    for (let i = 0; i <= 100; i++) {
      camera.position
        .set(...resolveCommercialMapSunriseFrame(i / 100).direction)
        .multiplyScalar(fit.distance);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      for (const x of [-89, 89])
        for (const y of [0, 12])
          for (const z of [-43, 43]) {
            const p = new Vector3(x, y, z).project(camera);
            expect(
              Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)),
            ).toBeLessThan(1);
          }
    }
  });
});

describe("daylight street detail", () => {
  const extent = {
    centerX: -3,
    centerZ: 2,
    width: 120,
    depth: 90,
    maxHeight: 15,
    diagonal: 150,
  };
  const base = resolveCommercialMapShadowFrustum(extent);
  const day = resolveCommercialMapSunriseFrame(1).direction;
  function prepare() {
    const light = new DirectionalLight();
    const dir = new Vector3(...day);
    const center = new Vector3(extent.centerX, 0, extent.centerZ);
    const camera = light.shadow.camera;
    fitClockShadow(light, dir, extent, base, 0);
    camera.position.copy(center).addScaledVector(dir, base.distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    return {
      light,
      camera,
      update: (p?: Vector3) =>
        syncDaylightShadowWindow(light, base, extent, day, p),
    };
  }
  it("keeps the eye and nearby receivers in view without shifting the light or re-rendering on every gesture", () => {
    const { light, camera, update } = prepare();
    const matrix = camera.matrixWorld.clone();
    const before = camera.projectionMatrix.clone();
    const q2 = new Vector3(-25.07, 0.37, 35.27);
    expect(update(q2)).toBe(true);
    const w = camera.view?.width;
    expect(w).toBe(32);
    const previous = new Vector3(-26.63, 0.4, 35.1).project(camera);
    expect(update(q2.clone().addScalar(0.01))).toBe(false);
    expect(update(q2.clone().add(new Vector3(10, 0, 0)))).toBe(true);
    const after = new Vector3(-26.63, 0.4, 35.1).project(camera);
    for (const size of [1024, 1536, 2048])
      for (const axis of ["x", "y"] as const) {
        const pixels = ((previous[axis] - after[axis]) * size) / 2;
        expect(pixels).toBeCloseTo(Math.round(pixels), 6);
      }
    for (const x of [-58, -27, 0, 24, 54])
      for (const z of [-42, -21, 0, 29, 44]) {
        const p = new Vector3(x, 0.4, z);
        update(p);
        for (const dx of [-7, 7])
          for (const dz of [-7, 7]) {
            const pos = new Vector3(x + dx, 0, z + dz).project(camera);
            expect(
              Math.max(Math.abs(pos.x), Math.abs(pos.y), Math.abs(pos.z)),
            ).toBeLessThan(1);
          }
      }
    const bias = light.shadow.normalBias;
    fitClockShadow(light, new Vector3(...day), extent, base, 0);
    expect(light.shadow.normalBias).toBe(bias);
    expect(camera.matrixWorld.equals(matrix)).toBe(true);
    expect(update()).toBe(true);
    expect(update()).toBe(false);
    expect(camera.projectionMatrix.equals(before)).toBe(true);
    expect(light.shadow.normalBias).toBe(
      COMMERCIAL_MAP_ENVIRONMENT_CONFIG.solar.shadowNormalBias,
    );
    expect(light.shadow.bias).toBe(
      COMMERCIAL_MAP_ENVIRONMENT_CONFIG.solar.shadowBias,
    );
  });
  it("switches once per height band and restores the whole park outside the property", () => {
    const { camera, update } = prepare();
    const p = new Vector3(-3, 0, 2);
    const widths = [16, 9, 11, 3, 5, 7, 5, 15, 12].map((y) => {
      update(p.setY(y));
      return camera.view?.enabled ? camera.view.width : 0;
    });
    expect(widths).toEqual([0, 64, 64, 32, 32, 64, 64, 0, 0]);
    expect(update(p.setY(1))).toBe(true);
    expect(update(p.setX(120))).toBe(true);
    expect(camera.view?.enabled).toBe(false);
  });
});

it("keeps the park PCF fallback at the edge of the Ultra sunlight patch", async () => {
  const { sunLighting, sunVisibility } =
    await import("@/features/commercial-map/ultra-realistic/nearShadow");
  const { ShaderChunk } = await import("three");
  const lookup = /getShadow\( directionalShadowMap\[ i \][^;]+?\)/;
  const original = ShaderChunk.lights_fragment_begin.match(lookup)?.[0];
  expect(original).toBeTruthy();
  // Fail on a changed Three shader chunk instead of silently losing a pass.
  expect(sunLighting).toContain("if (directLight.visible && receiveShadow)");
  expect(sunLighting).toContain(
    "if (localSun.x >= 1.) directLight.color *= localSun.y;",
  );
  expect(sunLighting).toContain(
    "else directLight.color *= mix(" + original + ",localSun.y,localSun.x);",
  );
  expect(sunLighting.match(/getShadow\( directionalShadowMap/g)).toHaveLength(
    1,
  );
  expect(sunVisibility).toContain("if (localWeight<=0.) return vec2(0.);");
  expect(sunVisibility).toContain("return vec2(weight,visibility*.25);");
});

it("shades the inside edge of an instanced residential pane once, keeping the shared program key", async () => {
  const { Material, MeshStandardMaterial, ShaderLib } = await import("three");
  const { installRecessedGlass, REVEAL_PROGRAM_SUFFIX } =
    await import("@/features/commercial-map/utils/recessedGlass");
  const { createResidentialSharedAssets } =
    await import("@/features/commercial-map/utils/lateralResidentialAssets");
  const assets = createResidentialSharedAssets(false);
  try {
    const pane = assets.materials.glass;
    if (!(pane instanceof MeshStandardMaterial))
      throw new Error("Expected a physical pane");
    const key = pane.customProgramCacheKey();
    expect(key).toBe(
      Material.prototype.onBeforeCompile.toString() + REVEAL_PROGRAM_SUFFIX,
    );
    const version = pane.version;
    installRecessedGlass(pane);
    expect(pane.version).toBe(version);
    expect(pane.customProgramCacheKey()).toBe(key);
    const source = { ...ShaderLib.standard } as Parameters<
      typeof pane.onBeforeCompile
    >[0];
    pane.onBeforeCompile(
      source,
      {} as Parameters<typeof pane.onBeforeCompile>[1],
    );
    expect(source.vertexShader).toContain("length(instanceMatrix[1].xyz)");
    expect(
      source.fragmentShader.match(/varying vec4 vPaneDistance;/g),
    ).toHaveLength(1);
    expect(source.fragmentShader).toContain(
      "reflectedLight.indirectSpecular *=",
    );
    expect(source.fragmentShader).toContain("#include <aomap_fragment>");
  } finally {
    assets.dispose();
  }
});
