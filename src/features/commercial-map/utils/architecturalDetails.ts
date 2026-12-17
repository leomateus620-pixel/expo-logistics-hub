import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
} from "three";

/** Opaque panes retain sky / sill contrast even on the reduced path.
 * The environment term still follows the view and the lighting clock. */
export function createArchitecturalPane() {
  const pane = new BoxGeometry();
  const colors = [];
  const { position } = pane.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0) colors.push(1.35, 1.52, 1.68);
    else colors.push(0.36, 0.4, 0.42);
  }
  pane.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return pane;
}

type Cluster = [
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  detail: 0 | 1,
];

// Keep the clipped hedge within the original metre-wide planting strip.
// The long axis follows local Z. Lobes overlap the next one without filling
// the gap between successive planters.
function hedge(): Cluster[] {
  const lobes: Cluster[] = [];
  for (let i = 0; i < 7; i++) {
    const alternate = i % 2 === 0 ? 1 : -1;
    const height = 0.39 + ((i * 7) % 5) * 0.021;
    lobes.push([
      0.05 * alternate,
      height - 0.5,
      (i - 3) * 0.13,
      0.45,
      height,
      0.11,
      0,
    ]);
    if (i < 6)
      lobes.push([
        -0.17 * alternate,
        0.17 + alternate * 0.035,
        (i - 2.5) * 0.13,
        0.31,
        0.265,
        0.125,
        0,
      ]);
  }
  return lobes;
}

const branches: Cluster[] = [
  [0.02, 0.05, 0.02, 0.3, 0.34, 0.315, 1],
  [-0.23, -0.04, 0.04, 0.26, 0.22, 0.255, 1],
  [0.21, -0.07, -0.11, 0.28, 0.24, 0.23, 1],
  [0.045, 0.235, 0.105, 0.255, 0.235, 0.255, 0],
  [-0.085, 0.09, -0.24, 0.21, 0.23, 0.235, 0],
  [0.155, -0.06, 0.255, 0.205, 0.2, 0.215, 0],
  [-0.265, 0.135, -0.13, 0.19, 0.17, 0.2, 0],
];

/** Opaque, reproducible leaf masses. Local colour represents interior
 * occlusion only. No baked sun, alpha sorting or added texture fetch. */
export function createPlantingGeometry(kind: "hedge" | "crown") {
  const lobes = kind === "hedge" ? hedge() : branches;
  const positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [];
  const shapes = [new IcosahedronGeometry(1, 0), new IcosahedronGeometry(1, 1)];
  lobes.forEach(([cx, cy, cz, rx, ry, rz, level], index) => {
    const src = shapes[level].attributes.position;
    const phase = index * 2.39996;
    const cos = Math.cos(phase),
      sin = Math.sin(phase);
    for (let i = 0; i < src.count; i++) {
      const x = src.getX(i) * cos - src.getZ(i) * sin;
      const z = src.getX(i) * sin + src.getZ(i) * cos;
      const y = src.getY(i);
      // The same position must receive the same offset on both faces.
      const a = Math.sin(8 * x + 13 * y + 5 * z + phase);
      const radius = 0.944 + 0.056 * a;
      const height = cy + y * ry * radius;
      positions.push(
        cx + x * rx * radius,
        kind === "hedge" && y < -0.78 ? -0.5 : height,
        cz + z * rz * radius,
      );
      normals.push(x, y, z);
      const value = 0.95 + height * 0.85 + a * 0.19 + y * 0.15;
      colors.push(value * (1 + y * 0.06), value, value * (1 - y * 0.12));
    }
  });
  shapes.forEach((g) => g.dispose());
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
