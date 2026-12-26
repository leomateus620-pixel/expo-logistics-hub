import { OFFICIAL_EXTERIOR_ENTITIES } from '../data/officialExterior2026';
import type { StrategicLandmarkBounds } from './landmarks';
import { COMMERCIAL_MAP_GROUND_ELEVATION } from '../constants';

export interface AdministrativeEntranceRect {
  minX: number; maxX: number; minZ: number; maxZ: number;
  elevation: number; height: number;
}
export interface AdministrativeCenterEntranceLayout {
  body: { width: number; depth: number; centerZ: number; endX: number };
  canopy: { minX: number; maxX: number; minZ: number; maxZ: number; eaveY: number; ridgeY: number };
  walkway: AdministrativeEntranceRect;
  lawn: AdministrativeEntranceRect;
  verge: AdministrativeEntranceRect;
  ridgeY: number;
  promenade: AdministrativeEntranceRect[];
  palms: {x:number; z:number; rotation:number; scale:number; lean:number}[];
  hedgeRows: AdministrativeEntranceRect[];
  steps: AdministrativeEntranceRect[];
  posts: [number, number][];
  door: { x: number; centerZ: number; bottomY: number; width: number; height: number };
  tree: { x: number; z: number; groundY: number; trunkRadius: number; trunkHeight: number; crownCenterY: number; crownRadius: number; crownHalfHeight: number };
  /** Graded lawn replaces the old raised green box and meets the park at its edges. */
  lawnUsesExistingGround: false;
  streetEdgeZ: number;
}

const argentina = OFFICIAL_EXTERIOR_ENTITIES.find(entity => entity.publicIdentifier === 'RUA-ARGENTINA')!;
const STREET_EDGE_Z = Math.max(...argentina.geometry.coordinates[0].map(point => point[1]));

/** The parent already applies yaw PI/2. +X therefore projects toward Argentina,
 * rather than sideways onto the long window elevation or toward the rear. */
export function createAdministrativeCenterEntranceLayout(bounds: StrategicLandmarkBounds, height: number): AdministrativeCenterEntranceLayout {
  const width = bounds.width * .96, depth = bounds.depth * .9;
  const body = { width: width * .884, depth: depth * .66, centerZ: -depth * .1, endX: width * .884 / 2 };
  const centerZ = body.centerZ + body.depth * .174;
  const streetX = Math.max(body.endX + .3, bounds.centerZ - STREET_EDGE_Z);
  const canopyEndX = Math.min(body.endX + 1.5, streetX - .14);
  const canopyWidth = Math.min(.9, body.depth * .56);
  const eaveY = Math.min(.6, height * .35);
  const pathWidth = Math.min(.56, canopyWidth * .64);
  const pavementY = .068, slab = pavementY - COMMERCIAL_MAP_GROUND_ELEVATION;
  const walkway = { minX: body.endX, maxX: streetX - .18, minZ: centerZ - pathWidth / 2, maxZ: centerZ + pathWidth / 2, elevation: pavementY, height: slab };
  const landing = { minX: walkway.maxX, maxX: streetX, minZ: centerZ - canopyWidth * .58, maxZ: centerZ + canopyWidth * .58, elevation: pavementY, height: slab };
  const hedgeRows = [-1, 1].map(side => {
    const z = centerZ + side * (pathWidth / 2 + .14);
    return { minX: body.endX + .16, maxX: canopyEndX - .12, minZ: z - .085, maxZ: z + .085, elevation: .03, height: .105 };
  });
  const canopyMinX = body.endX - .012;
  const posts: [number, number][] = [canopyMinX + .02, (canopyMinX + canopyEndX) / 2, canopyEndX - .045]
    .flatMap(x => [centerZ - canopyWidth / 2 + .02, centerZ + canopyWidth / 2 - .02].map(z => [x, z] as [number, number]));
  // Local -X faces the avenue, +Z faces Brasília. Keep the side exit
  // clear of B42-02 and the rear strip west of the cadastral wall.
  const face = body.centerZ + body.depth / 2, rear = face - body.depth;
  const south = -body.endX, north = body.endX;
  const brasilia = OFFICIAL_EXTERIOR_ENTITIES.find(e => e.publicIdentifier === 'RUA-BRASILIA')!;
  const streetZ = Math.min(...brasilia.geometry.coordinates[0].map(p => p[0])) - bounds.centerX;
  const path = (minX:number,maxX:number,minZ:number,maxZ:number): AdministrativeEntranceRect =>
    ({minX,maxX,minZ,maxZ,elevation:.049,height:.049-COMMERCIAL_MAP_GROUND_ELEVATION});
  const promenade = [
    path(south,north,face,face+.41),
    path(south-.39,south,rear-.18,face+.41),
    path(south,north,rear-.18,rear),
    path(.02,.38,face+.41,streetZ),
    path(north,streetX,face+.12,face+.36),
  ];
  const palms = [
    {x:-body.width*.225,z:face+.89,scale:1.12,rotation:.37,lean:.025},
    {x:-body.width*.043,z:face+.96,scale:1.055,rotation:1.1,lean:-.038},
    {x:body.width*.46,z:face+.69,scale:.77,rotation:2.04,lean:.031},
  ];
  return {
    body, promenade, palms, ridgeY: .09 + height * (.76 + .088) + .0305,
    verge: {minX:south,maxX:north,minZ:face+.41,maxZ:face+1.36,elevation:.03,height:.03-COMMERCIAL_MAP_GROUND_ELEVATION},
    canopy: { minX: body.endX - .012, maxX: canopyEndX, minZ: centerZ - canopyWidth / 2, maxZ: centerZ + canopyWidth / 2, eaveY, ridgeY: eaveY + canopyWidth * .075 },
    walkway, lawn: { minX: body.endX, maxX: streetX, minZ: -bounds.depth / 2, maxZ: bounds.depth / 2,
      elevation: .03, height: .03 - COMMERCIAL_MAP_GROUND_ELEVATION },
    hedgeRows, steps: [landing, { minX: body.endX, maxX: body.endX + .09,
      minZ: centerZ - pathWidth * .48, maxZ: centerZ + pathWidth * .48, elevation: .09, height: .022 }], posts,
    door: { x: body.endX + .018, centerZ, bottomY: .09, width: pathWidth * .9, height: Math.min(.46, eaveY - .11) },
    tree: { x: body.endX + .91, z: body.centerZ - body.depth * .4125, groundY: .03,
      trunkRadius: .045, trunkHeight: 1.45, crownCenterY: 1.65, crownRadius: .45, crownHalfHeight: .85 },
    lawnUsesExistingGround: false, streetEdgeZ: STREET_EDGE_Z,
  };
}

export function administrativeEntranceLawnHeight(layout: AdministrativeCenterEntranceLayout, x: number, z: number): number {
  const onVerge = x <= layout.body.endX && z >= layout.verge.minZ;
  const lawn = onVerge ? layout.verge : layout.lawn;
  const edge = onVerge
    ? Math.min(x-lawn.minX,lawn.maxX-x,lawn.maxZ-z)
    : Math.min(z-lawn.minZ,lawn.maxZ-z);
  const blend = Math.max(0, Math.min(1, edge / .14));
  return COMMERCIAL_MAP_GROUND_ELEVATION + (lawn.elevation - COMMERCIAL_MAP_GROUND_ELEVATION) * blend;
}
