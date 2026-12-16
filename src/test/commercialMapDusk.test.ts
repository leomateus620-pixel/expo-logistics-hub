import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  DirectionalLight,
  MathUtils,
  PerspectiveCamera,
  Scene,
  Vector3,
} from "three";
import { useCommercialMapAtmosphereResources } from "@/features/commercial-map/components/canvas/CommercialMapEnvironment";
import { daylightClouds } from "@/features/commercial-map/components/canvas/clockClouds";
import { duskSky } from "@/features/commercial-map/components/canvas/duskSky";
import {
  fitClockShadow,
  setSolarDirection,
} from "@/features/commercial-map/components/canvas/parkTwilight";
import {
  COMMERCIAL_MAP_ENVIRONMENT_CONFIG,
  PARK_TWILIGHT,
  resolveCommercialMapSunriseFrame,
  resolveCommercialMapShadowFrustum,
} from "@/features/commercial-map/data/commercialMapEnvironment";
import {
  lightSelection,
  nextLight,
  visibleLight,
} from "@/features/commercial-map/state/lightClock";
import { regionalLight } from "@/features/commercial-map/ultra-realistic/regionalLight";
import { skyFinish } from "@/features/commercial-map/ultra-realistic/sky";
import {
  advanceLightBlend,
  createLightBlend,
  lightBlendPending,
} from "@/features/commercial-map/utils/lightingTransition";
import { commercialRainRuntime } from "@/features/commercial-map/utils/rainRuntime";
import { A } from "../../scripts/commercial-map-performance/dusk-poses.json";

describe("Entardecer de Santa Rosa", () => {
  it("aponta para a fenda do Administrativo, à esquerda da cumeeira e a oeste", () => {
    const camera = new PerspectiveCamera(
      A.fov,
      A.size[0] / A.size[1],
      0.03,
      1600,
    );
    camera.position.fromArray(A.position);
    camera.rotation.set(
      MathUtils.degToRad(A.pitch),
      -MathUtils.degToRad(A.yaw),
      0,
      "YXZ",
    );
    camera.updateMatrixWorld(true);
    const source = setSolarDirection(new Vector3(), 0, 1);
    const p = camera.position
      .clone()
      .addScaledVector(source, 900)
      .project(camera);
    expect(((1 + p.x) * A.size[0]) / 2).toBeCloseTo(355, 1);
    expect(((1 - p.y) * A.size[1]) / 2).toBeCloseTo(860, 1);
    expect(p.x).toBeLessThan(
      new Vector3(14.57, 1.244, 15.107).project(camera).x,
    );
    const east = -0.49705758 * source.x + 0.86771756 * source.z;
    const north = 0.86771756 * source.x + 0.49705758 * source.z;
    expect(
      (360 + MathUtils.radToDeg(Math.atan2(east, north))) % 360,
    ).toBeCloseTo(263.559, 2);
    const dawn = setSolarDirection(new Vector3(), 1, 0);
    expect(MathUtils.radToDeg(Math.atan2(dawn.x, -dawn.z))).toBeCloseTo(52, 6);
    expect(MathUtils.radToDeg(Math.asin(dawn.y))).toBeCloseTo(10.5, 6);
  });

  it("respeita a entrada em Padrão, a preferência de Noite e interrupções da mistura de 680 ms", () => {
    expect(visibleLight("opening")).toBe("day");
    expect(nextLight("opening", true)).toBe("dawn");
    expect(nextLight("day", true)).toBe("dusk");
    expect(nextLight("dusk", false)).toBe("dawn");
    expect(nextLight("dusk", true)).toBe("night");
    expect(lightSelection("dusk").nightModeActive).toBe(false);
    const blend = createLightBlend("day");
    for (let i = 0; i < 34; i++) advanceLightBlend(blend, "dusk", 0.01, false);
    expect(blend.dusk).toBeCloseTo(0.5);
    advanceLightBlend(blend, "dawn", 0, false);
    expect(blend.fromDusk).toBeCloseTo(0.5);
    expect(blend.dusk).toBeCloseTo(0.5);
    for (let i = 0; i < 68; i++) advanceLightBlend(blend, "dawn", 0.01, false);
    expect(lightBlendPending(blend)).toBe(false);
    expect(blend.dawn).toBe(1);
    advanceLightBlend(blend, "dusk", 0, true);
    expect(blend.dusk).toBe(1);
    expect(blend.dawn).toBe(0);
    expect(lightBlendPending(blend)).toBe(false);
  });

  it("mantém o parque dentro da sombra rasante e recupera os limites diurnos", () => {
    const light = new DirectionalLight();
    const bounds = {
      centerX: 0,
      centerZ: 0,
      width: 176,
      depth: 106,
      diagonal: 206,
      maxHeight: 14,
    };
    const base = resolveCommercialMapShadowFrustum(bounds);
    const camera = light.shadow.camera;
    for (let step = 0; step <= 30; step++) {
      const direction = setSolarDirection(
        new Vector3(),
        1 - step / 30,
        step / 30,
      );
      expect(direction.length()).toBeCloseTo(1);
      expect(direction.y).toBeGreaterThan(0);
      fitClockShadow(light, direction, bounds, base, 1);
      camera.position.copy(direction).multiplyScalar(base.distance);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      for (const x of [-88, 88])
        for (const z of [-53, 53])
          for (const y of [0, 14]) {
            const point = new Vector3(x, y, z).project(camera);
            expect(
              Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)),
            ).toBeLessThan(1);
          }
    }
    fitClockShadow(
      light,
      setSolarDirection(new Vector3(), 0, 0),
      bounds,
      base,
      0,
    );
    expect([camera.right, camera.top, camera.near, camera.far]).toEqual([
      base.halfWidth,
      base.halfHeight,
      base.near,
      base.far,
    ]);
  });

  it("mantém o mesmo campo no disco, no céu base e no Ultra, mesmo ao trocar a resolução", () => {
    const context = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);
    try {
      const { result, rerender, unmount } = renderHook(
        (width: number) =>
          useCommercialMapAtmosphereResources({
            initialFrame: resolveCommercialMapSunriseFrame(1, "normal"),
            mode: "normal",
            palette: COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes.normal,
            cloudOpacity: PARK_TWILIGHT.dusk.cloudOpacity,
            skyScale: 1000,
            centerX: 0,
            centerZ: 0,
            visualSunDistance: 900,
            reflectionTextureWidth: width,
          }),
        { initialProps: 512 },
      );
      const { sky, celestialSun } = result.current;
      const scene = new Scene();
      const sun = new DirectionalLight();
      sun.name = "CommercialMapAuthoritativeSunLight";
      scene.add(sky, celestialSun, sun);
      const light = regionalLight(scene);
      const ultra = skyFinish(sky, light);
      expect(ultra?.name).toBe("SantaRosaSky");
      expect(sky.material.fragmentShader).toContain(daylightClouds);
      expect(ultra?.fragmentShader).not.toContain(daylightClouds);
      expect(ultra?.fragmentShader).toContain(duskSky);
      expect(ultra?.fragmentShader).toContain("parkDusk(direction)");
      for (const key of ["duskField", "duskDetail", "twilight"]) {
        expect(ultra?.uniforms[key]).toBe(sky.material.uniforms[key]);
        expect(celestialSun.material.uniforms[key]).toBe(
          sky.material.uniforms[key],
        );
      }
      expect(ultra?.uniforms.duskDetail.value).toBe(0);
      expect(light.uniforms.ultraTwilight).toBe(sky.material.uniforms.twilight);
      expect(commercialRainRuntime(scene).dusk).not.toBe(
        commercialRainRuntime(new Scene()).dusk,
      );
      rerender(128);
      expect(result.current.sky).toBe(sky);
      expect(result.current.celestialSun).toBe(celestialSun);
      ultra?.dispose();
      unmount();
    } finally {
      context.mockRestore();
    }
  });
});
