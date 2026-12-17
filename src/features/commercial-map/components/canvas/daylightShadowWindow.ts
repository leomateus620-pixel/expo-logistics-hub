import type { DirectionalLight, Vector3 } from "three";
import {
  COMMERCIAL_MAP_ENVIRONMENT_CONFIG as config,
  type CommercialMapEnvironmentExtent,
  type CommercialMapShadowFrustum,
} from "../../data/commercialMapEnvironment";

function windowRadius(height: number, previous: number) {
  // Enter and exit at different heights so damping cannot switch repeatedly.
  if (height <= (previous === 16 ? 6 : 4)) return 16;
  if (height <= (previous ? 14 : 10)) return 32;
  return 0;
}

function snapCenter(value: number, previous: number, radius: number) {
  const step = radius / 4;
  if (Math.abs(value - previous) < step * 0.75) return previous;
  return Math.round(value / step) * step;
}

/**
 * Spend the existing atlas on the street when the eye is low. Direction,
 * anchor, caster depth and texture allocation stay fixed. Each move is a
 * whole number of texels (1/8 of the map) at all supported resolutions.
 * Return true only when the renderer needs to replace its cached depth.
 */
export function syncDaylightShadowWindow(
  light: DirectionalLight,
  base: CommercialMapShadowFrustum,
  extent: CommercialMapEnvironmentExtent,
  direction: readonly [number, number, number],
  eye?: Vector3,
) {
  const { shadow } = light;
  const { camera } = shadow;
  const previous = camera.view?.enabled ? camera.view : null;
  const priorRadius = previous ? previous.width / 2 : 0;
  const radius =
    eye &&
    Math.abs(eye.x - extent.centerX) < extent.width / 2 + 6 &&
    Math.abs(eye.z - extent.centerZ) < extent.depth / 2 + 6
      ? windowRadius(eye.y, priorRadius)
      : 0;

  if (!eye || !radius || radius >= Math.min(base.halfWidth, base.halfHeight)) {
    if (!previous) return false;
    camera.clearViewOffset();
    shadow.bias = config.solar.shadowBias;
    shadow.normalBias = config.solar.shadowNormalBias;
    return true;
  }

  // Project the eye into the light's right/up basis. The previous frame's
  // camera matrix can still point at dusk, especially after a clock change.
  const [sx, sy, sz] = direction;
  const h = Math.hypot(sx, sz);
  const x = eye.x - base.anchor[0];
  const z = eye.z - base.anchor[1];
  const u = (sz * x - sx * z) / h;
  const v = h * eye.y - (sy * (sx * x + sz * z)) / h;
  const same = previous && priorRadius === radius;
  const { halfWidth: w, halfHeight: d } = base;
  const cx = snapCenter(u, same ? previous.offsetX + radius - w : NaN, radius);
  const cy = snapCenter(v, same ? d - previous.offsetY - radius : NaN, radius);
  const left = w + cx - radius;
  const top = d - cy - radius;
  if (
    same &&
    Math.abs(previous.offsetX - left) < 1e-6 &&
    Math.abs(previous.offsetY - top) < 1e-6
  ) {
    return false;
  }

  camera.setViewOffset(w * 2, d * 2, left, top, radius * 2, radius * 2);
  shadow.normalBias = radius * 0.0003;
  shadow.bias = -radius * 0.000001;
  return true;
}
