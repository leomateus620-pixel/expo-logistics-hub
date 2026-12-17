import {
  BufferGeometry,
  CurvePath,
  CylinderGeometry,
  LineCurve3,
  QuadraticBezierCurve3,
  Quaternion,
  TubeGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  arenaTubeProfile,
  type ArenaAccessLayout,
} from "../../utils/arenaAccessStructure";

/** All railings and bent cycle stands share one non-interactive mesh.
 * Keep the landings and clear paths of the pedestrian collision layout. */
export function createArenaRails(layout: ArenaAccessLayout, reduced: boolean) {
  const { sides, bends } = arenaTubeProfile(reduced);
  const parts: BufferGeometry[] = [];
  const up = new Vector3(0, 1, 0);
  function pipe(a: Vector3, b: Vector3, radius: number) {
    const axis = b.clone().sub(a);
    const center = a.clone().lerp(b, 0.5);
    const segment = new CylinderGeometry(radius, radius, axis.length(), sides);
    segment.applyQuaternion(
      new Quaternion().setFromUnitVectors(up, axis.normalize()),
    );
    parts.push(segment.translate(center.x, center.y, center.z));
  }

  for (const { role, start, end, thickness } of layout.segments) {
    if (role === "RAILING") {
      pipe(new Vector3(...start), new Vector3(...end), thickness / 2);
      continue;
    }
    // The top member defines both feet. Avoid drawing the angular
    // collision bounds over the continuous return tube seen in F17/F18.
    if (role !== "BIKE_RACK" || start[1] !== end[1]) continue;
    const [x, height, left] = start;
    const right = end[2],
      y = layout.platform.topY;
    const bend = 0.022;
    const a = new Vector3(x, y, left),
      b = new Vector3(x, y, right);
    const path = new CurvePath<Vector3>();
    const low = new Vector3(x, height - bend, left);
    const first = new Vector3(x, height, left + bend);
    const last = new Vector3(x, height, right - bend);
    const high = new Vector3(x, height - bend, right);
    path.add(new LineCurve3(a, low));
    path.add(new QuadraticBezierCurve3(low, new Vector3(...start), first));
    path.add(new LineCurve3(first, last));
    path.add(new QuadraticBezierCurve3(last, new Vector3(...end), high));
    path.add(new LineCurve3(high, b));
    path.arcLengthDivisions = 48;
    parts.push(new TubeGeometry(path, bends, thickness / 2, sides, false));
    pipe(low, high, thickness * 0.4);
    for (const foot of [a, b])
      pipe(foot, foot.clone().addScaledVector(up, 0.004), thickness * 1.18);
  }
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
