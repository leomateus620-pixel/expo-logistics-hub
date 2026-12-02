import { describe, expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { buildLotRowLayout, type RowParcel } from '@/features/commercial-map/utils/lotRowAnchors';
import { lotPointClearance } from '@/features/commercial-map/utils/soldLotPresentation';
import { fairMarkSizeLimit } from '@/features/commercial-map/components/canvas/cessionMarkerSize';
import { createMapSurfaceProjector, levelMapSurface } from '@/features/commercial-map/components/canvas/projectMapSurface';
import revision from '@/features/commercial-map/data/exporural2028October/lots.json';
import type { Coordinate } from '@/features/commercial-map/types';

describe('markers on the original fairground geometry', () => {
  it('aligns the four real Palco Semear parcels along their shared row, independent of inventory order', () => {
    const lots = revision.filter(l => l.block === 'R' && [69, 70, 71, 72].includes(l.lot_number!))
      .map((l): RowParcel => ({ id: l.code!, block: 'R', rings: l.geometry!.coordinates as Coordinate[][] }));
    expect(lots).toHaveLength(4);
    const layout = buildLotRowLayout(lots), reversed = buildLotRowLayout([...lots].reverse());
    const points = lots.map(l => {
      const a = layout.locate(l.id)!;
      expect(a).toEqual(reversed.locate(l.id));
      expect(lotPointClearance(a.point, l.rings)).toBeGreaterThan(0);
      return a.point;
    });
    const [x0, z0] = points[0], [x3, z3] = points[3];
    for (const [x, z] of points) expect(Math.abs((x-x0)*(z3-z0) - (z-z0)*(x3-x0))).toBeLessThan(.001);
  });

  it('keeps distinct streets and holes out of a rotated row', () => {
    const rot = ([x, z]: Coordinate): Coordinate => [(x-z)*Math.SQRT1_2, (x+z)*Math.SQRT1_2];
    const rect = (x: number, z: number, w: number, h: number): Coordinate[] =>
      [[x,z],[x+w,z],[x+w,z+h],[x,z+h]].map(p => rot(p as Coordinate));
    const parcels = [0, 3, 6, 13].map((x, i) => ({
      id: String(i), block: 'S', rings: [rect(x,i === 3 ? 2 : 0,3,i === 3 ? 6 : 4)],
    }));
    parcels[1].rings.push(rect(4,1,.7,2));
    const layout = buildLotRowLayout(parcels, [rect(6.5, 1, 1, 2)]);
    const normal = (p: Coordinate) => (p[1]-p[0])*Math.SQRT1_2;
    for (const lot of parcels) {
      const a = layout.locate(lot.id)!;
      expect(a.clearance).toBeGreaterThan(0);
      expect(normal(a.point)).toBeCloseTo(lot.id === '3' ? 5 : 2, 5);
    }
  });

  it('fits one logo size in screen pixels across different row widths and camera depths, even beside a viewport edge', () => {
    const camera = new PerspectiveCamera(40, 1.6, .1, 300);
    camera.position.set(0,26,25); camera.lookAt(0,0,0); camera.updateMatrixWorld();
    const matrix = new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const projections = [[-1,-6,1],[2,3,5]].map(([x,z,w]) => {
      const ring: Coordinate[] = [[x-w,z-2],[x+w,z-2],[x+w,z+2],[x-w,z+2]];
      return createMapSurfaceProjector(levelMapSurface([ring],0))(new Vector3(x,0,z),matrix,800,500,false)!;
    });
    const sizes = projections.map(p => fairMarkSizeLimit(p,800,500));
    expect(sizes[0]).toBeLessThan(sizes[1]);
    const diameter = Math.min(...sizes);
    for (const p of projections) expect(p.clearance).toBeGreaterThan(diameter / 2);
    expect(fairMarkSizeLimit({...projections[0],x:1},800,500)).toBe(sizes[0]);
    expect(fairMarkSizeLimit({...projections[0],x:-1},800,500)).toBe(sizes[0]);
  });
});
