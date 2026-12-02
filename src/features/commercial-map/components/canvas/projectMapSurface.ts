import { Vector3, type Matrix4 } from 'three';
import type { Coordinate } from '../../types';
import { lotPointClearance } from '../../utils/soldLotPresentation';

// Project the anchor and the original boundary through the same camera matrix.
// Distance to the nearest projected edge bounds an upright marker at any angle.
export function createMapSurfaceProjector(rings: readonly (readonly Vector3[])[]) {
  const screen = rings.map((ring) => ring.map(() => [0, 0] as Coordinate));
  const anchor: Coordinate = [0, 0];
  const vertex = new Vector3();
  const test: Coordinate = [0, 0];
  const result = {
    x: 0, y: 0, clearance: 0,
    fitsBox(halfWidth: number, halfHeight: number) {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        test[0] = anchor[0] + dx * halfWidth;
        test[1] = anchor[1] + dy * halfHeight;
        if (lotPointClearance(test, screen) < 1) return false;
      }
      return true;
    },
  };

  return (point: Vector3, projection: Matrix4, width: number, height: number, clipToViewport = true) => {
    vertex.copy(point).applyMatrix4(projection);
    if (vertex.z < -1 || vertex.z > 1 || !Number.isFinite(vertex.z)) return null;
    result.x = anchor[0] = (vertex.x + 1) * width / 2;
    result.y = anchor[1] = (1 - vertex.y) * height / 2;
    const viewportClearance = Math.min(result.x, width - result.x, result.y, height - result.y);
    if (clipToViewport && viewportClearance <= 0) return null;
    for (const [r, ring] of rings.entries()) {
      for (const [i, p] of ring.entries()) {
        vertex.copy(p).applyMatrix4(projection);
        if (!Number.isFinite(vertex.z) || vertex.z < -1 || vertex.z > 1) return null;
        screen[r][i][0] = (vertex.x + 1) * width / 2;
        screen[r][i][1] = (1 - vertex.y) * height / 2;
      }
    }
    result.clearance = Math.min(clipToViewport ? viewportClearance : Infinity, lotPointClearance(anchor, screen));
    return Number.isFinite(result.clearance) && result.clearance > 0 ? result : null;
  };
}

export const levelMapSurface = (rings: readonly Coordinate[][], height: number) =>
  rings.map((ring) => ring.map(([x, z]) => new Vector3(x, height, z)));
