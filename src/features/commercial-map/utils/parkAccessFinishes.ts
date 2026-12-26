import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { ACCESS_JUNCTION } from "../data/accessJunctionReconstruction";
import {
  QUADRA_A_WALK,
  parkAccessSourcePointToLocal,
  type ParkAccessPoint,
} from "../data/parkAccessSpatialPlan";
import type { ParkAccessMarkingVisual } from "./parkAccessInfrastructure";

const [start, end] = QUADRA_A_WALK.centerline;
const vergeX = Math.min(...QUADRA_A_WALK.polygon.map((p) => p[0]));
const grassX = Math.max(...QUADRA_A_WALK.polygon.map((p) => p[0]));
const curbX = vergeX + 0.035;
const ramp = 0.245;

export function quadraAWalkHeight(_x: number, z: number) {
  const distance = Math.max(0, Math.min(z - start[1], end[1] - z));
  return (
    ACCESS_JUNCTION.elevation +
    (QUADRA_A_WALK.elevation - ACCESS_JUNCTION.elevation) *
      Math.min(1, distance / ramp)
  );
}

/** Slab and curb return to road level at each end. Each shared cross-section
 * uses the same profile as the pedestrian support, with no overlap at joints. */
export function quadraAWalkGeometry() {
  const geometry = new BufferGeometry();
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const zs = [start[1], start[1] + ramp, end[1] - ramp, end[1]];
  function face(
    a: number,
    b: number,
    x0: number,
    x1: number,
    low: boolean,
    high: boolean,
  ) {
    const n = positions.length / 3;
    for (const [x, z, y] of [
      [x0, a, low],
      [x0, b, low],
      [x1, b, high],
      [x1, a, high],
    ] as const) {
      positions.push(x, y ? quadraAWalkHeight(x, z) : -0.08, z);
      uvs.push(x, z);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  for (let i = 1; i < zs.length; i++) {
    face(zs[i - 1], zs[i], curbX, grassX, true, true);
    face(zs[i - 1], zs[i], grassX, grassX, true, false);
    face(zs[i - 1], zs[i], vergeX, vergeX, false, true);
  }
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Flush joint strips, batched with the other curb surfaces. */
export function quadraAWalkEdges(reduced: boolean) {
  const geometry = new BufferGeometry();
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  function strip(a: number, b: number, x1: number, x2: number, lift: number) {
    const n = positions.length / 3;
    for (const [x, z] of [
      [x1, a],
      [x1, b],
      [x2, b],
      [x2, a],
    ]) {
      positions.push(x, quadraAWalkHeight(x, z) + lift, z);
      uvs.push(x, z);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  strip(start[1], start[1] + ramp, vergeX, curbX, 0);
  strip(start[1] + ramp, end[1] - ramp, vergeX, curbX, 0);
  strip(end[1] - ramp, end[1], vergeX, curbX, 0);
  const count = Math.round((end[1] - start[1]) / 0.34);
  for (let i = 1; i < count; i += reduced ? 2 : 1) {
    const z = start[1] + (i * (end[1] - start[1])) / count;
    strip(z - 0.002, z + 0.002, curbX + 0.001, grassX, 0.00065);
  }
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function tintAccessSurfaces(
  geometry: BufferGeometry | null,
  grass: boolean,
) {
  if (!geometry) return;
  const [cx, cz] = ACCESS_JUNCTION.center;
  const p = geometry.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const curb = new Color("#ffb83b");
  const shade = new Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const inIsland =
      Math.hypot(x - cx, z - cz) < ACCESS_JUNCTION.islandRadius + 0.08;
    shade.setScalar(1);
    const inDivider =
      (x - cx > -4.85 && x - cx < -2.58 && z - cz > -2 && z - cz < -0.46) ||
      (x - cx > 1.82 && x - cx < 2.63 && z - cz > 2.35 && z - cz < 2.95);
    if (inIsland && grass) {
      const light = 0.88 + 0.12 * Math.sin(x * 6 + z * 3) * Math.cos(z * 9 - x);
      shade.setRGB(light, light + 0.03, light * 0.91);
    } else if (!grass && (inIsland || inDivider)) shade.copy(curb);
    else if (
      !grass &&
      x > curbX &&
      x < grassX + 0.0001 &&
      z > start[1] &&
      z < end[1]
    )
      shade.setScalar(0.21);
    shade.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
}

const [x, z] = ACCESS_JUNCTION.center;
const world = (a: number, b: number): ParkAccessPoint => [x + a, z + b];
/** Painted crossings follow the direction of each arm. DJI_0622 is
 * registered to the ring, preserving the OSM exits and A1 road seam. */
export function tuparendiPaint() {
  const marks: ParkAccessMarkingVisual[] = [];
  function add(
    from: ParkAccessPoint,
    to: ParkAccessPoint,
    width: number,
    color: "yellow" | "white" = "white",
  ) {
    marks.push({
      id: "tuparendi-" + marks.length,
      from,
      to,
      width,
      style: "solid",
      color,
      elevation: ACCESS_JUNCTION.elevation + 0.0012,
    });
  }
  function zebra(a: number, b: number, angle: number, count: number) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (let i = 0; i < count; i++) {
      const t = (i - (count - 1) / 2) * 0.117;
      add(
        world(a - s * t - c * 0.19, b + c * t - s * 0.19),
        world(a - s * t + c * 0.19, b + c * t + s * 0.19),
        0.055,
      );
    }
  }
  zebra(4.23, 0.785, 0.05, 16);
  zebra(-2.56, -2.297, 0.177, 11);
  zebra(2.76, 2.98, 0.76, 13);
  // The oblique hatching belongs on asphalt outside the grass splitter.
  add(world(-5.65, -2.31), world(-4.76, -1.96), 0.022, "yellow");
  add(world(-5.65, -2.31), world(-4.82, -1.89), 0.022, "yellow");
  for (let i = 0; i < 5; i++) {
    const b = -0.6 - 0.22 * i;
    const a = -Math.sqrt(ACCESS_JUNCTION.outerRadius ** 2 - b * b) + 0.044;
    add(world(a, b), world(a + 0.31, b - 0.058), 0.023);
  }
  return marks;
}

/** Yellow crossed keep-clear area beside the service hatch in 2H5A2651.
 * All endpoints use the registered apron rather than the marker diamond. */
export function gate3Paint(): ParkAccessMarkingVisual[] {
  const segments = [
    [
      [3846, 4168],
      [3899, 4168],
    ],
    [
      [3846, 4191],
      [3899, 4191],
    ],
    [
      [3846, 4168],
      [3846, 4191],
    ],
    [
      [3899, 4168],
      [3899, 4191],
    ],
    [
      [3846, 4168],
      [3899, 4191],
    ],
    [
      [3846, 4191],
      [3899, 4168],
    ],
  ] as const;
  return segments.map(([from, to], index) => ({
    id: "gate3-apron-" + index,
    from: parkAccessSourcePointToLocal(from),
    to: parkAccessSourcePointToLocal(to),
    width: 0.019,
    style: "solid",
    color: "yellow",
    elevation: ACCESS_JUNCTION.elevation + 0.0012,
  }));
}
