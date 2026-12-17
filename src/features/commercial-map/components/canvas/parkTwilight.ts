import { Color, MathUtils, type DirectionalLight, type Vector3 } from 'three';
import {
  COMMERCIAL_MAP_ENVIRONMENT_CONFIG,
  PARK_TWILIGHT,
  PARK_DAYLIGHT,
  type CommercialMapEnvironmentExtent,
  type CommercialMapShadowFrustum,
} from '../../data/commercialMapEnvironment';

const { dawn, dusk } = PARK_TWILIGHT;
const colorPair = (
  key:
    | 'ambient'
    | 'skyFill'
    | 'groundFill'
    | 'fog'
    | 'sun'
    | 'zenith'
    | 'upper'
    | 'horizon'
    | 'horizonCool'
    | 'cloudShade'
    | 'cloudEdge'
    | 'core'
    | 'corona',
) => [new Color(dawn[key]), new Color(dusk[key])] as const;

const colors = {
  ambient: colorPair('ambient'),
  skyFill: colorPair('skyFill'),
  groundFill: colorPair('groundFill'),
  sun: colorPair('sun'),
  fog: colorPair('fog'),
  zenith: colorPair('zenith'),
  upper: colorPair('upper'),
  horizon: colorPair('horizon'),
  horizonCool: colorPair('horizonCool'),
  cloudShade: colorPair('cloudShade'),
  cloudEdge: colorPair('cloudEdge'),
  core: colorPair('core'),
  corona: colorPair('corona'),
};

export function blendLightColor(out: Color, key: keyof typeof colors, morning: number, evening: number) {
  const pair = colors[key];
  const day = 1 - morning - evening;
  return out.setRGB(
    out.r * day + pair[0].r * morning + pair[1].r * evening,
    out.g * day + pair[0].g * morning + pair[1].g * evening,
    out.b * day + pair[0].b * morning + pair[1].b * evening,
  );
}

export function blendLightLevel(
  day: number,
  key: 'sunlight' | 'ambientIntensity' | 'hemisphereIntensity' | 'environmentIntensity' | 'discScale' | 'cloudOpacity',
  morning: number,
  evening: number,
) {
  return day * (1 - morning - evening) + dawn[key] * morning + dusk[key] * evening;
}

export function setSolarDirection(out: Vector3, morning: number, evening: number) {
  const bearing = MathUtils.degToRad(PARK_DAYLIGHT.azimuth * (1 - morning - evening) + dawn.azimuth * morning + dusk.azimuth * evening);
  const altitude = MathUtils.degToRad(
    PARK_DAYLIGHT.elevation * (1 - morning - evening) + dawn.elevation * morning + dusk.elevation * evening,
  );
  const h = Math.cos(altitude);
  return out.set(Math.sin(bearing) * h, Math.sin(altitude), -Math.cos(bearing) * h);
}

/** Project the half-extents of the local park box onto the moving light basis.
 * Keep the original fit as a floor, including its exact day near/far planes.
 * No regional roads, changes of shadow target or per-frame allocations.
 */
export function fitClockShadow(
  light: DirectionalLight,
  direction: Vector3,
  extent: CommercialMapEnvironmentExtent,
  base: CommercialMapShadowFrustum,
  twilight: number,
) {
  const camera = light.shadow.camera;
  let width = base.halfWidth,
    height = base.halfHeight,
    near = base.near,
    far = base.far;
  if (twilight > 0) {
    const x = Math.abs(direction.x),
      y = Math.abs(direction.y),
      z = Math.abs(direction.z);
    const h = Math.hypot(x, z);
    const w = Math.max(1, extent.width) / 2,
      d = Math.max(1, extent.depth) / 2;
    const top = Math.max(6, extent.maxHeight ?? 0);
    const depth = x * w + z * d;
    width = Math.max(width, ((z * w + x * d) / h) * 1.08);
    height = Math.max(height, ((depth * y) / h + top * h) * 1.08);
    const span = depth + y * top;
    const padded = span + Math.max(6, span * 0.15);
    near = Math.max(0.5, Math.min(near, base.distance - padded));
    far = Math.max(far, base.distance + padded);
  }
  if (!camera.view?.enabled) {
    light.shadow.normalBias = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.solar.shadowNormalBias + 0.004 * twilight;
  }
  if (camera.right === width && camera.top === height && camera.near === near && camera.far === far) return;
  camera.left = -width;
  camera.right = width;
  camera.top = height;
  camera.bottom = -height;
  camera.near = near;
  camera.far = far;
  camera.updateProjectionMatrix();
}
