import { MathUtils, type Camera, type Object3D } from 'three';
import { EARTH_RADIUS } from './geo';

const FLIGHT_START = 0.56;
const FLIGHT_END = 3.06;

/**
 * A rising pass on the far side of the globe. Work in the camera's reference
 * frame so a tall crop still sees both limbs. The ship recedes along -Z. Its
 * apparent size and occultation come from perspective and the depth buffer.
 */
export function placeOrbitalRocket(ship: Object3D, camera: Camera, elapsed: number) {
  ship.visible = elapsed >= FLIGHT_START && elapsed <= FLIGHT_END;
  if (!ship.visible) return;
  const t = (elapsed - FLIGHT_START) / (FLIGHT_END - FLIGHT_START);
  const projection = camera.projectionMatrix.elements;
  const aspect = projection[5] / projection[0];
  const wide = MathUtils.smoothstep(aspect, 1, 2.6);
  const span = MathUtils.lerp(0.225 * Math.min(1, aspect), 0.32, wide);
  const length = span * 20;
  const distance = camera.position.length() + EARTH_RADIUS + 1.5 + 10 * t;
  const halfHeight = distance / projection[5];
  const halfWidth = distance / projection[0];
  const travel = MathUtils.lerp(t, MathUtils.smoothstep(t, 0, 1), 0.42);
  const x = MathUtils.lerp(-1.04 - span / aspect, 1.05 + 2 * span / aspect, travel);
  const slope = MathUtils.lerp(0.85, 0.54, wide);
  const y = MathUtils.lerp(0.07, 0.18, wide) + slope * x - 0.07 * x * x;
  ship.position.set(x * halfWidth, y * halfHeight, -distance)
    .applyQuaternion(camera.quaternion).add(camera.position);
  ship.quaternion.copy(camera.quaternion);
  ship.rotateZ(Math.atan2(slope - 0.14 * x, aspect));
  ship.rotateY(0.13 + 0.26 * t);
  ship.scale.setScalar(length);
}
