import * as THREE from "three";
import type { Located, XZ } from "./model";
export function height(m: Located, i = 0) {
  return (
    m.heights?.[i] ??
    (m.technical?.kind === "wire" ? (m.altitude ?? 1.6) : 0.41)
  );
}

type Pixel = [number, number];
function distance([x, y]: Pixel, [u, v]: Pixel, [a, b]: Pixel) {
  const dx = a - u,
    dy = b - v;
  const t = Math.max(
    0,
    Math.min(1, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy || 1)),
  );
  return Math.hypot(u + t * dx - x, v + t * dy - y);
}
// Run on a stationary tap only. Uses the same projected polyline a person
// sees, never for storage or for the lot/pipe interference calculation.
export function hitTraces(
  marks: Located[],
  x: number,
  y: number,
  camera: THREE.Camera,
  w: number,
  h: number,
) {
  const out: { m: Located; distance: number }[] = [];
  const scratch = new THREE.Vector3();
  for (const m of marks) {
    if (!m.path || m.path.length < 2) continue;
    let best = Infinity,
      inside = false;
    const path = m.path.map(([a, b]: XZ, i) => {
      scratch.set(a, height(m, i), b).project(camera);
      if (scratch.z < -1 || scratch.z > 1) return;
      return [((scratch.x + 1) * w) / 2, ((1 - scratch.y) * h) / 2] as Pixel;
    });
    for (let i = 0; i < path.length - (m.shape === "area" ? 0 : 1); i++) {
      const a = path[i],
        b = path[(i + 1) % path.length];
      if (!a || !b) continue;
      best = Math.min(best, distance([x, y], a, b));
      if (
        m.shape === "area" &&
        a[1] > y !== b[1] > y &&
        x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
      )
        inside = !inside;
    }
    if (inside || best <= 10) out.push({ m, distance: inside ? 0 : best });
  }
  out.sort((a, b) => a.distance - b.distance);
  return out.filter((q) => q.distance <= out[0].distance + 2).map((q) => q.m);
}
