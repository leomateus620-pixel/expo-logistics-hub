import { exposedWalls, nearestBay, reserve, type WallAxis, type WallSide } from './residentialFacade';
import {
  LATERAL_DISTRICT_BLOCKS,
  LATERAL_DISTRICT_METERS_TO_WORLD,
  LATERAL_DISTRICT_ROADS,
  LATERAL_DISTRICT_VEGETATION,
  lateralDistrictPointToWorld,
  lateralDistrictWorldPointToLocal,
  type DistrictBlock,
  type DistrictParcel,
  type DistrictPoint,
} from '../data/lateralResidentialDistrict';

export type ResidentialBatchKind =
  | 'masonry' | 'hipRoof' | 'gableRoof' | 'flatRoof' | 'trunk' | 'canopy' | 'palm'
  | 'detail' | 'glass' | 'solar' | 'poolRect' | 'poolRounded' | 'poolKidney'
  | 'lamp' | 'lightPool';

export interface ResidentialInstance {
  id: string;
  position: [number, number, number];
  scale: [number, number, number];
  rotation: [number, number, number];
  color: string;
}

export interface ResidentialSurface {
  id: string;
  polygon: readonly (readonly [number, number])[];
  elevation: number;
  color: string;
  /** Direction of travel in the authored rectangle, before rotation. */
  travel?: 'width' | 'depth';
}

export interface ResidentialRenderCell {
  id: string;
  center: readonly [number, number];
  radius: number;
  batches: Record<ResidentialBatchKind, ResidentialInstance[]>;
  surfaces: ResidentialSurface[];
}

export const LATERAL_RESIDENTIAL_RENDER_CONFIG = Object.freeze({
  groundElevation: 0.058,
  maximumLights: 0,
  streetPoleSpacingMeters: 29,
  revision: '2028.1-satellite-five-blocks',
});

const M = LATERAL_DISTRICT_METERS_TO_WORLD;
const BATCH_KINDS: readonly ResidentialBatchKind[] = [
  'masonry', 'hipRoof', 'gableRoof', 'flatRoof', 'trunk', 'canopy', 'palm',
  'detail', 'glass', 'solar', 'poolRect', 'poolRounded', 'poolKidney', 'lamp', 'lightPool',
];
const LEAF_COLORS = ['#426342', '#557349', '#365c41', '#68824f', '#3e7053'];
const GRASS_COLORS = ['#789462', '#879c6c', '#728b5f', '#8a9b6c', '#728b5b'];
const TRIM = '#e9e2ce';

function seeded(id: string, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

function newCell(id: string, polygon: readonly DistrictPoint[]): ResidentialRenderCell {
  const points = polygon.map(lateralDistrictPointToWorld);
  const minX = Math.min(...points.map((p) => p[0]));
  const maxX = Math.max(...points.map((p) => p[0]));
  const minZ = Math.min(...points.map((p) => p[1]));
  const maxZ = Math.max(...points.map((p) => p[1]));
  return {
    id,
    center: [(minX + maxX) / 2, (minZ + maxZ) / 2],
    radius: Math.hypot(maxX - minX, maxZ - minZ) / 2 + 2,
    batches: Object.fromEntries(BATCH_KINDS.map((kind) => [kind, []])) as unknown as ResidentialRenderCell['batches'],
    surfaces: [],
  };
}

/** Metric authoring stays separate from the canonical park coordinate system. */
function instance(
  cell: ResidentialRenderCell,
  kind: ResidentialBatchKind,
  id: string,
  center: DistrictPoint,
  height: number,
  size: readonly [number, number, number],
  color: string,
  angle = 0,
  pitch = 0,
  rigidAnchor?: DistrictPoint,
) {
  let [x, z] = lateralDistrictPointToWorld(center);
  const axis = lateralDistrictPointToWorld([center[0] + Math.cos(angle), center[1] + Math.sin(angle)]);
  let heading = Math.atan2(axis[1] - z, axis[0] - x);
  if (rigidAnchor) {
    const origin = lateralDistrictPointToWorld(rigidAnchor);
    const direction = lateralDistrictPointToWorld([rigidAnchor[0] + 1, rigidAnchor[1]]);
    const roadHeading = Math.atan2(direction[1] - origin[1], direction[0] - origin[0]);
    const dx = (center[0] - rigidAnchor[0]) * M, dz = (center[1] - rigidAnchor[1]) * M;
    x = origin[0] + dx * Math.cos(roadHeading) - dz * Math.sin(roadHeading);
    z = origin[1] + dx * Math.sin(roadHeading) + dz * Math.cos(roadHeading);
    heading = roadHeading + angle;
  }
  cell.batches[kind].push({
    id,
    position: [x, LATERAL_RESIDENTIAL_RENDER_CONFIG.groundElevation + height * M, z],
    scale: [size[0] * M, size[1] * M, size[2] * M],
    rotation: [pitch, -heading, 0],
    color,
  });
}

function localPoint(center: DistrictPoint, x: number, z: number, angle = 0): DistrictPoint {
  return [center[0] + x * Math.cos(angle) - z * Math.sin(angle), center[1] + x * Math.sin(angle) + z * Math.cos(angle)];
}

function rectangle(center: DistrictPoint, width: number, depth: number, angle = 0): DistrictPoint[] {
  return [
    localPoint(center, -width / 2, -depth / 2, angle),
    localPoint(center, width / 2, -depth / 2, angle),
    localPoint(center, width / 2, depth / 2, angle),
    localPoint(center, -width / 2, depth / 2, angle),
  ];
}

function surface(cell: ResidentialRenderCell, id: string, polygon: readonly DistrictPoint[], height: number, color: string, travel?: ResidentialSurface['travel']) {
  cell.surfaces.push({ id, polygon: polygon.map(lateralDistrictPointToWorld), elevation: LATERAL_RESIDENTIAL_RENDER_CONFIG.groundElevation + height * M, color, travel });
}

function beam(cell: ResidentialRenderCell, id: string, a: DistrictPoint, b: DistrictPoint, height: number, width: number, depth: number, color: string, kind: ResidentialBatchKind = 'masonry') {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  instance(cell, kind, id, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], height, [Math.hypot(dx, dz), depth, width], color, Math.atan2(dz, dx));
}

function addVegetation(cell: ResidentialRenderCell, id: string, center: DistrictPoint, kind: 'palm' | 'broadleaf', height: number, crownRadius: number) {
  const seed = seeded(id);
  const trunkHeight = kind === 'palm' ? height * 0.89 : height * 0.65;
  instance(cell, 'trunk', `${id}-trunk`, center, trunkHeight / 2, [kind === 'palm' ? 0.34 : 0.46, trunkHeight, kind === 'palm' ? 0.34 : 0.46], kind === 'palm' ? '#8a8263' : '#756b54');
  instance(cell, kind === 'palm' ? 'palm' : 'canopy', `${id}-crown`, center, trunkHeight, [crownRadius * 2, kind === 'palm' ? crownRadius * 1.04 : height * 0.54, crownRadius * 2], LEAF_COLORS[Math.floor(seed * LEAF_COLORS.length)], seed * Math.PI * 2);
}

function addHouse(cell: ResidentialRenderCell, parcel: DistrictParcel) {
  const house = parcel.house;
  if (!house) return;
  const { center, size: [w, d], height: h, rotation: angle = 0 } = house;
  const id = parcel.id;
  const seed = seeded(id);
  const ground = 0.14;
  const volumes: { name: string; x: number; z: number; width: number; depth: number; base: number; height: number }[] = [];
  const roofs: { x: number; z: number; width: number; depth: number; base: number; rise: number; kind: 'hipRoof' | 'gableRoof' | 'flatRoof' }[] = [];
  let authoringVolumes = true;
  const at = (x: number, z: number) => localPoint(center, x, z, angle);
  const box = (name: string, x: number, z: number, width: number, depth: number, height: number, base = ground, color = house.wallColor, kind: ResidentialBatchKind = 'masonry') => {
    instance(cell, kind, `${id}-${name}`, at(x, z), base + height / 2, [width, height, depth], color, angle, 0, center);
    if (authoringVolumes && kind === 'masonry') volumes.push({ name, x, z, width, depth, base, height });
  };
  const roof = (name: string, x: number, z: number, width: number, depth: number, base: number, kind: 'hipRoof' | 'gableRoof' | 'flatRoof', rise = Math.min(width, depth) * 0.19) => {
    instance(cell, kind, `${id}-${name}`, at(x, z), base + ground, [width + 0.65, kind === 'flatRoof' ? 0.22 : rise, depth + 0.65], house.roofColor, angle, 0, center);
    roofs.push({ x, z, width: width + .65, depth: depth + .65, base: base + ground, rise, kind });
    if (kind === 'gableRoof') {
      const half = (depth + .65) / 2;
      // The two bargeboards share the ridge, project over the end wall
      // and meet the horizontal fascia. Match each actual roof slope.
      for (const end of [-1, 1]) for (const side of [-1, 1]) {
        instance(cell, 'detail', `${id}-${name}-rake-${end}-${side}`,
          at(x + end * (width / 2 + .36), z + side * half / 2), base + ground + rise / 2 - .045,
          [.095, .14, Math.hypot(half, rise) + .034], TRIM, angle, side * Math.atan2(rise, half), center);
      }
    }
    // A continuous thin fascia grounds every roof plane; no floating wedges.
    box(`${name}-fascia`, x, z, width + 0.65, depth + 0.65, 0.15, base + ground - 0.13, TRIM, 'detail');
  };

  // Typology modules occupy the surveyed house envelope; the asymmetry comes
  // from wings and floors, never from random displacement into adjacent lots.
  if (house.typology === 'courtyard') {
    box('west-wing', -w * 0.3, 0, w * 0.4, d, h);
    box('north-wing', w * 0.2, -d * 0.31, w * 0.6, d * 0.38, h * 0.92);
    box('garden-wing', w * 0.3, d * 0.24, w * 0.4, d * 0.33, h * 0.78);
    roof('west-roof', -w * 0.3, 0, w * 0.4, d, h, 'hipRoof');
    roof('north-roof', w * 0.2, -d * 0.31, w * 0.6, d * 0.38, h * 0.92, 'hipRoof');
    roof('garden-roof', w * 0.3, d * 0.24, w * 0.4, d * 0.33, h * 0.78, 'hipRoof');
    surface(cell, `${id}-courtyard`, rectangle(at(w * 0.13, 0), w * 0.46, d * 0.29, angle), 0.16, '#c7baa0');
  } else if (house.typology === 'flat-modern' || house.typology === 'split-level') {
    const lower = house.storeys === 2 ? h * 0.5 : h * 0.78;
    box('living', -w * 0.16, d * 0.08, w * 0.68, d * 0.84, lower);
    box('side-volume', w * 0.34, -d * 0.08, w * 0.32, d * 0.84, lower * 0.91, ground, seed > 0.5 ? '#bcac94' : '#9d9e95');
    roof('lower-slab', -w * 0.16, d * 0.08, w * 0.68, d * 0.84, lower, 'flatRoof');
    roof('side-slab', w * 0.34, -d * 0.08, w * 0.32, d * 0.84, lower * 0.91, 'flatRoof');
    const upperBase = house.storeys === 2 ? lower : 0;
    const upperHeight = house.storeys === 2 ? h - lower : h;
    box('upper-volume', -w * 0.18, -d * 0.15, w * 0.52, d * 0.55, upperHeight, ground + upperBase);
    const roofType = house.typology === 'split-level' ? 'gableRoof' : 'flatRoof';
    roof('upper-roof', -w * 0.18, -d * 0.15, w * 0.52, d * 0.55, h, roofType);
    if (house.storeys === 2) {
      box('balcony-slab', -w * 0.15, d * 0.32, w * 0.58, d * 0.17, 0.18, lower, TRIM, 'detail');
      box('balcony-rail', -w * 0.15, d * 0.395, w * 0.58, 0.09, 0.88, lower + 0.18, '#496567', 'glass');
    }
  } else if (house.typology === 'long-shed') {
    box('hall', 0, 0, w, d, h, ground, '#c7c1b0');
    roof('hall-roof', 0, 0, w, d, h, 'gableRoof', Math.min(w, d) * 0.12);
    box('office', -w * 0.23, -d * 0.35, w * 0.4, d * 0.2, h * 0.75, ground, '#e0d7bf');
  } else {
    const type = house.typology === 'gable' ? 'gableRoof' : 'hipRoof';
    box('main', -w * 0.13, -d * 0.07, w * 0.74, d * 0.86, h);
    box('wing', w * 0.27, d * 0.19, w * 0.46, d * 0.53, h * 0.86);
    roof('main-roof', -w * 0.13, -d * 0.07, w * 0.74, d * 0.86, h, type);
    roof('wing-roof', w * 0.27, d * 0.19, w * 0.46, d * 0.53, h * 0.86, type);
    if (house.storeys === 2) {
      box('upper-core', -w * 0.1, -d * 0.07, w * 0.5, d * 0.59, h * 0.42, ground + h * 0.58);
    }
  }

  authoringVolumes = false;
  // The slab finishes at the door level. The approach topping sits 5 mm
  // above the slab, including in the setback in front of a recessed bay.
  box('plinth', 0, 0, w + 0.28, d + 0.28, ground - .02, .02, '#aba597');
  const sharedAccess = LATERAL_RESIDENTIAL_SHARED_ACCESS.find((access) => access.parcelId === id);
  const sharedStart = sharedAccess?.path[0];
  const frontAxis: 'x' | 'z' = sharedStart
    ? Math.abs(sharedStart[0] - center[0]) > Math.abs(sharedStart[1] - center[1]) ? 'x' : 'z'
    : parcel.frontage === 'avenue' ? 'z' : 'x';
  const frontSign: -1 | 1 = sharedStart
    ? (sharedStart[frontAxis === 'x' ? 0 : 1] > center[frontAxis === 'x' ? 0 : 1] ? 1 : -1)
    : parcel.frontage === 'north' ? 1 : -1;
  const tangentDimension = frontAxis === 'x' ? d : w;
  const drivewayCoordinate = sharedStart
    ? sharedStart[frontAxis === 'x' ? 1 : 0] - center[frontAxis === 'x' ? 1 : 0]
    : frontAxis === 'x' ? -d * .16 : -w * .18;
  const frontPosition = (coordinate: number, face: number, offset = 0): [number, number] => frontAxis === 'x'
    ? [face + frontSign * offset, coordinate] : [coordinate, face + frontSign * offset];
  const frontBox = (name: string, coordinate: number, face: number, width: number, depth: number, height: number, base: number, color: string, offset = 0) => {
    const [x, z] = frontPosition(coordinate, face, offset);
    box(name, x, z, frontAxis === 'x' ? depth : width, frontAxis === 'x' ? width : depth, height, base, color, 'detail');
  };
  let street = exposedWalls(volumes, frontAxis, frontSign, ground, ground + 2.12);
  const garageWidth = Math.max(2.45, Math.min(3.2, tangentDimension * .26));
  const doorWidth = Math.max(.9, Math.min(1.1, w * .1));
  const garage = sharedAccess ? undefined : nearestBay(street, drivewayCoordinate, garageWidth, .16);
  if (garage) {
    const half = garageWidth / 2 + .15;
    street = reserve(street, garage.center - half, garage.center + half);
  }
  const door = nearestBay(street, garage ? garage.center + (garageWidth + doorWidth) / 2 + .72 : drivewayCoordinate, doorWidth, .16);
  const doorCoordinate = door?.center;
  const doorFace = door?.face ?? null;
  const garageCoordinate = garage?.center ?? drivewayCoordinate;
  const garageFace = garage?.face ?? null;
  const origin = lateralDistrictPointToWorld(center), direction = lateralDistrictPointToWorld([center[0] + 1, center[1]]);
  const heading = Math.atan2(direction[1] - origin[1], direction[0] - origin[0]) + angle;
  const rigidPointToDistrict = (x: number, z: number) => lateralDistrictWorldPointToLocal([
    origin[0] + M * (x * Math.cos(heading) - z * Math.sin(heading)),
    origin[1] + M * (x * Math.sin(heading) + z * Math.cos(heading)),
  ]);
  if (doorFace !== null && doorCoordinate !== undefined) {
    const timber = house.typology === 'gable' ? '#845036' : '#574634';
    frontBox('entry-door', doorCoordinate, doorFace, doorWidth, .09, 2.08, ground, timber, .046);
    frontBox('door-lintel', doorCoordinate, doorFace, doorWidth + .14, .16, .09, ground + 2.08, TRIM, .08);
    for (const side of [-1, 1]) frontBox(`door-jamb-${side}`, doorCoordinate + side * (doorWidth / 2 + .035),
      doorFace, .07, .15, 2.08, ground, TRIM, .075);
    frontBox('door-pull', doorCoordinate + doorWidth * .34, doorFace, .038, .052, .43, ground + .79, '#c3b695', .12);
    const porchSpan = street.find(span => span.face === doorFace && span.start <= doorCoordinate && span.end >= doorCoordinate);
    const porchWidth = porchSpan ? Math.min(2.25, 2 * (porchSpan.end - doorCoordinate), 2 * (doorCoordinate - porchSpan.start)) : 0;
    const porchHeight = Math.min(2.72, h * .76);
    let porchDepth = 1.25;
    const fitsParcel = (depth: number) => [-1, 1].every((side) => [0, depth].every((offset) => {
      const p = frontPosition(doorCoordinate + side * porchWidth / 2, doorFace, offset);
      const [s, t] = rigidPointToDistrict(...p);
      return s >= parcel.bounds[0] + .12 && s <= parcel.bounds[2] - .12
        && t >= parcel.bounds[1] + .12 && t <= parcel.bounds[3] - .12;
    }));
    while (porchDepth >= .5 && !fitsParcel(porchDepth)) porchDepth -= .15;
    const covered = porchDepth >= .5 && porchWidth >= doorWidth + .5;
    // One continuous landing under both posts. The 15 mm lip clears
    // the approach topping. The door, steps and car bay keep their axes.
    const landing = ground + .02;
    const reveal = .105;
    const depth = covered ? porchDepth - reveal : .36;
    frontBox('door-threshold', doorCoordinate, doorFace, covered ? porchWidth : doorWidth + .18,
      depth, landing - .02, .02, '#bfb4a1', reveal + depth / 2);
    if (covered) {
      frontBox('entry-canopy', doorCoordinate, doorFace, porchWidth, porchDepth, .16, porchHeight, timber, porchDepth / 2);
      for (const side of [-1, 1]) frontBox(`porch-column-${side}`, doorCoordinate + side * (porchWidth / 2 - .13), doorFace,
        .14, .14, porchHeight - landing, landing, timber, porchDepth - .13);
    }
  }
  if (garage) {
    const { center: u, face } = garage;
    frontBox('garage-shutter', u, face, garageWidth, .1, 2.12, ground, '#787f7b', .051);
    for (const side of [-1, 1]) {
      frontBox(`garage-jamb-${side}`, u + side * (garageWidth / 2 + .055), face, .11, .17, 2.12, ground, TRIM, .086);
    }
    frontBox('garage-lintel', u, face, garageWidth + .22, .2, .14, ground + 2.12, TRIM, .101);
    frontBox('garage-divider', u, face, .04, .028, 2.11, ground, '#515954', .116);
    for (let j = 1; j < 4; j++) {
      frontBox(`garage-lap-${j}`, u, face, garageWidth, .015, .022, ground + j * 2.12 / 4, '#636962', .109);
    }
  }
  const approachFace = garageFace ?? doorFace;
  const approachCoordinate = garageFace === null ? doorCoordinate : garageCoordinate;
  const approach = approachFace === null || approachCoordinate === undefined ? null
    : rigidPointToDistrict(...frontPosition(approachCoordinate, approachFace, .1));

  // Place secondary openings only after the full entrance and porch are reserved.
  // Align heads and sills by floor, including the set-back upper storey.
  const windows = (axis: WallAxis, side: WallSide, label: string, floor: number, limit: number) => {
    const base = ground + floor * h / house.storeys + .92;
    const height = 1.25;
    let free = exposedWalls(volumes, axis, side, base - .08, base + height + .06);
    if (!floor && axis === frontAxis && side === frontSign) {
      if (garage) free = reserve(free, garage.center - garageWidth / 2 - .15, garage.center + garageWidth / 2 + .15);
      if (door) free = reserve(free, door.center - 1.14, door.center + 1.14);
    }
    const pane = (name: string, u: number, face: number, offset: number, width: number, depth: number, y: number, sizeY: number, color: string, glass = false) => {
      const surface = face + side * offset;
      const alongX = axis === 'z';
      box(name, alongX ? u : surface, alongX ? surface : u, alongX ? width : depth, alongX ? depth : width,
        sizeY, y, color, glass ? 'glass' : 'detail');
    };
    let index = 0;
    for (const {start, end, face} of free.sort((a, b) => (b.end - b.start) - (a.end - a.start))) {
      const count = Math.min(limit - index, Math.floor((end - start) / 1.65));
      if (!count) continue;
      const step = (end - start) / count;
      const width = Math.min(1.66, step * .69);
      for (let n = 0; n < count; n++, index++) {
        const u = start + (n + .5) * step;
        const key = `${floor}-${index}`;
        pane(`${label}-window-${key}`, u, face, .036, width, .07, base, height, '#45616a', true);
        pane(`${label}-sill-${key}`, u, face, .095, width + .18, .19, base - .08, .08, TRIM);
        pane(`${label}-mullion-${key}`, u, face, .092, .052, .04, base, height, TRIM);
        pane(`${label}-head-${key}`, u, face, .072, width + .12, .144, base + height, .06, TRIM);
        if (label !== 'garden') for (const sign of [-1, 1]) pane(`${label}-jamb-${key}-${sign}`, u + sign * (width / 2 + .03), face, .065, .06, .13, base, height, TRIM);
      }
    }
  };
  for (let floor = 0; floor < house.storeys; floor++) {
    windows('z', -1, 'front', floor, 3);
    windows('x', -1, 'side', floor, 2);
    windows('z', 1, 'garden', floor, 2);
    if (frontAxis === 'x' && frontSign === 1) windows('x', 1, 'street', floor, 2);
  }
  if (house.solar) {
    const support = roofs.reduce((highest, candidate) => candidate.base + candidate.rise > highest.base + highest.rise ? candidate : highest);
    const flat = support.kind === 'flatRoof';
    const pitch = flat ? 0 : -Math.atan2(support.rise, support.depth / 2);
    const panelZ = support.z - (flat ? 0 : support.depth * .24);
    const width = Math.min(5.8, support.width * .42);
    const projectedDepth = Math.min(3.6, support.depth * .34);
    const panelDepth = projectedDepth / Math.cos(pitch);
    const roofHeight = support.base + (flat ? .11 : support.rise * .52);
    // Fit wholly within the central trapezoid of a hip roof and follow the
    // actual slope. Low mounting rails replace the former floating ridge slab.
    instance(cell, 'solar', `${id}-solar-array`, at(support.x, panelZ), roofHeight + .095, [width, .07, panelDepth], '#293944', angle, pitch, center);
    for (const side of [-1, 1]) instance(cell, 'detail', `${id}-solar-rail-${side}`, at(support.x + side * width * .36, panelZ), roofHeight + .04, [.09, .05, panelDepth * .95], '#626c6a', angle, pitch, center);
  }
  // A few garden pergolas distinguish villas while respecting the lot envelope.
  if (parcel.pool && seed > .72) {
    const pool = parcel.pool;
    const pergolaCenter: DistrictPoint = [pool.center[0], pool.center[1] + pool.size[1] * 0.5 + 1.3];
    const [minS, minT, maxS, maxT] = parcel.bounds;
    if (pergolaCenter[0] - 1.6 > minS && pergolaCenter[0] + 1.6 < maxS && pergolaCenter[1] + 1.1 < maxT && pergolaCenter[1] - 1.1 > minT) {
      for (let slat = 0; slat < 7; slat += 1) instance(cell, 'detail', `${id}-pergola-${slat}`, [pergolaCenter[0] - 1.5 + slat * 0.5, pergolaCenter[1]], 2.6, [0.12, 0.16, 2], '#77634d');
      for (const sx of [-1.4, 1.4]) for (const sz of [-0.9, 0.9]) instance(cell, 'detail', `${id}-pergola-post-${sx}-${sz}`, [pergolaCenter[0] + sx, pergolaCenter[1] + sz], 1.3, [0.13, 2.6, 0.13], '#77634d');
    }
  }
  const entry = garage && door ? {
    point: rigidPointToDistrict(...frontPosition(door.center, door.face, .1)),
    width: Math.min(1.02, doorWidth),
  } : null;
  return approach && { point: approach, width: garageWidth, entry };
}

/**
 * Interior homes use shared pedestrian connections along yard strips and
 * one-metre separators. The compounds retain their existing street access.
 */
export const LATERAL_RESIDENTIAL_SHARED_ACCESS: readonly {
  parcelId: string; ownerId: string; width: number; path: readonly DistrictPoint[];
}[] = [
  { parcelId: 'Q2-casa-fundos', ownerId: 'Q2-esquina-campeira', width: .8,
    path: [[113.5, 90], [112, 90], [112, 100], [97.2, 100]] },
  { parcelId: 'Q3-casa-branca-estreita', ownerId: 'Q3-casa-sudoeste', width: .8,
    path: [[216.3, 41.5], [218, 41.5], [218, 9.7]] },
  { parcelId: 'Q4-metal-central', ownerId: 'Q4-moderna-piscina-raia', width: .8,
    path: [[284.3, 44], [286.5, 44], [286.5, 36.5], [298.9, 36.5], [298.9, 9.7]] },
  { parcelId: 'Q4-casa-vinho-central', ownerId: 'Q4-casa-vinho-sul', width: .8,
    path: [[269.6, 61], [268.5, 61], [268.5, 55.5], [249.3, 55.5]] },
  // The second row of Q5 reaches the Rua Fenasoja sidewalk through the existing lot gaps.
  { parcelId: 'Q5-villa-grafite-jardim', ownerId: 'Q5-casa-faixa-moderna', width: .8,
    path: [[365, 34], [357.5, 34], [357.5, 26.5], [328.8, 26.5]] },
  { parcelId: 'Q5-casa-patio-areia', ownerId: 'Q5-villa-ceramica-composta', width: .8,
    path: [[370.5, 53], [357.5, 53], [357.5, 40.5], [328.8, 40.5]] },
  { parcelId: 'Q5-chale-terracota', ownerId: 'Q5-casa-anexa-escura', width: .8,
    path: [[363, 70], [357.5, 70], [357.5, 64.5], [328.8, 64.5]] },
  { parcelId: 'Q5-sobrado-vinho', ownerId: 'Q5-villa-faixa-cinza', width: .8,
    path: [[367, 82.5], [357.5, 82.5], [357.5, 75.5], [328.8, 75.5]] },
  { parcelId: 'Q5-villa-prata-campo', ownerId: 'Q5-villa-faixa-campo', width: .8,
    path: [[361.5, 95.5], [357.5, 95.5], [357.5, 89.5], [328.8, 89.5]] },
];

/** A passage must also open the low compound boundary it crosses. */
function compoundWall(cell: ResidentialRenderCell, id: string, a: DistrictPoint, b: DistrictPoint, height: number, tint: string) {
  const horizontal = Math.abs(a[1] - b[1]) < .001;
  const axis = horizontal ? 0 : 1;
  const cross = horizontal ? 1 : 0;
  let runs: [number, number][] = [[Math.min(a[axis], b[axis]), Math.max(a[axis], b[axis])]];
  for (const passage of LATERAL_RESIDENTIAL_SHARED_ACCESS) for (let i = 1; i < passage.path.length; i++) {
    const from = passage.path[i - 1], to = passage.path[i];
    const halfWidth = passage.width / 2 + .16;
    if (Math.max(from[cross], to[cross]) + halfWidth < a[cross]
      || Math.min(from[cross], to[cross]) - halfWidth > a[cross]) continue;
    const lo = Math.min(from[axis], to[axis]) - halfWidth;
    const hi = Math.max(from[axis], to[axis]) + halfWidth;
    runs = runs.flatMap(([start, end]) => hi < start || lo > end ? [[start, end]]
      : [[start, Math.min(end, lo)], [Math.max(start, hi), end]].filter(([left, right]) => right - left > .04) as [number, number][]);
  }
  runs.forEach(([start, end], i) => beam(cell, `${id}-${i}`, horizontal ? [start, a[1]] : [a[0], start],
    horizontal ? [end, b[1]] : [b[0], end], height / 2, .18, height, tint));
}

function addParcel(cell: ResidentialRenderCell, parcel: DistrictParcel) {
  const [minS, minT, maxS, maxT] = parcel.bounds;
  const center: DistrictPoint = [(minS + maxS) / 2, (minT + maxT) / 2];
  const w = maxS - minS;
  const d = maxT - minT;
  const seed = seeded(parcel.id);
  const id = parcel.id;
  surface(cell, `${id}-garden`, rectangle(center, w - 0.22, d - 0.22), 0.013 + seed * 0.015, parcel.use === 'vacant' ? '#90956b' : GRASS_COLORS[Math.floor(seed * GRASS_COLORS.length)]);
  if (parcel.use === 'vacant') {
    surface(cell, `${id}-bare-soil`, rectangle([center[0] - w * 0.1, center[1] + d * 0.07], w * 0.5, d * 0.48, 0.09), 0.035, '#a39676');
  }
  const entrance = parcel.house ? addHouse(cell, parcel) : null;
  const approach = entrance?.point;
  const drivewayWidth = entrance?.width ?? 3;

  // Back and side walls are low enough to keep roofs and gardens readable.
  const wallHeight = parcel.use === 'institutional' ? 0.72 : 1.4 + seed * 0.36;
  const wallTint = seed > 0.48 ? '#c4c0aa' : '#b1b3a1';
  compoundWall(cell, `${id}-wall-east`, [minS, maxT], [maxS, maxT], wallHeight, wallTint);
  const entryT = approach?.[1] ?? (parcel.house ? Math.max(minT + 2, parcel.house.center[1] - parcel.house.size[1] * .16) : minT + d / 2);
  const entry = entrance?.entry;
  // Reserve the pedestrian gate independently. Keep the nine shared
  // passages, and the existing ownership of each boundary.
  function streetWall(alongS: boolean, drive: number) {
    const start = alongS ? minS : minT;
    const end = alongS ? maxS : maxT;
    const point = (t: number): DistrictPoint => alongS ? [t, minT] : [minS, t];
    const half = drivewayWidth / 2 + .22;
    let runs = reserve([{ start, end, face: 0 }], drive - half, drive + half);
    if (entry) {
      const u = entry.point[alongS ? 0 : 1];
      const margin = entry.width / 2 + .16;
      runs = reserve(runs, u - margin, u + margin);
    }
    const prefix = alongS ? 'front-wall' : 'wall-south';
    runs.forEach((span, index) => {
      if (span.end - span.start < .16) return;
      compoundWall(cell, `${id}-${prefix}-${index}`, point(span.start), point(span.end),
        alongS ? .86 : wallHeight, wallTint);
    });
  }
  if (parcel.frontage === 'south') streetWall(false, entryT);
  else compoundWall(cell, `${id}-wall-south`, [minS, minT], [minS, maxT], wallHeight, wallTint);
  if (parcel.frontage === 'avenue') streetWall(true, approach?.[0] ?? minS + w * .365);

  if (entry) {
    const [s, t] = entry.point;
    const edge = parcel.frontage === 'south' ? minS : maxS;
    const strip = parcel.frontage === 'avenue'
      ? rectangle([s, (minT + t) / 2], entry.width, t - minT)
      : rectangle([(edge + s) / 2, t], Math.abs(s - edge), entry.width);
    surface(cell, `${id}-footpath`, strip, .145, '#cfc4b0', parcel.frontage === 'avenue' ? 'depth' : 'width');
  }
  if (parcel.house) {
    const house = parcel.house;
    const sharedAccess = LATERAL_RESIDENTIAL_SHARED_ACCESS.find((access) => access.parcelId === id);
    const nearS = approach?.[0] ?? Math.max(minS + .7, house.center[0] - house.size[0] * .18);
    if (sharedAccess) {
      const path = approach ? [approach, ...sharedAccess.path.slice(1)] : sharedAccess.path;
      for (let segment = 1; segment < path.length; segment++) {
        const a = path[segment - 1], b = path[segment];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        surface(cell, `${id}-shared-access-${segment}`, rectangle([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
          length + .02, sharedAccess.width, Math.atan2(b[1] - a[1], b[0] - a[0])), .145, '#c8c2ae', 'width');
      }
    } else if (parcel.frontage === 'avenue') {
      const end = approach?.[1] ?? house.center[1] - house.size[1] / 2;
      const length = Math.max(0.7, end - minT);
      surface(cell, `${id}-driveway`, rectangle([nearS, minT + length / 2], drivewayWidth, length), .145, '#beb6a4', 'depth');
    } else {
      const direction = parcel.frontage === 'south' ? -1 : 1;
      const edgeS = direction < 0 ? minS : maxS;
      const end = approach?.[0] ?? house.center[0] + direction * house.size[0] / 2;
      surface(cell, `${id}-driveway`, rectangle([(edgeS + end) / 2, approach?.[1] ?? Math.max(minT + 2, house.center[1] - house.size[1] * .16)], Math.max(.8, Math.abs(end - edgeS)), drivewayWidth), .145, '#c5beae', 'width');
    }
  }
  if (parcel.pool) {
    const { center: poolCenter, size, shape, rotation = 0 } = parcel.pool;
    const kind = shape === 'kidney' ? 'poolKidney' : shape === 'rounded' ? 'poolRounded' : 'poolRect';
    const deckSize: [number, number] = [size[0] + 1.7, size[1] + 1.7];
    instance(cell, kind, `${id}-pool-deck`, poolCenter, 0.13, [deckSize[0], 0.14, deckSize[1]], '#d3c4a4', rotation);
    instance(cell, kind, `${id}-pool-coping`, poolCenter, 0.19, [size[0] + 0.48, 0.08, size[1] + 0.48], '#f0e6d0', rotation);
    instance(cell, kind, `${id}-pool-water`, poolCenter, 0.232, [size[0], 0.03, size[1]], seed > 0.45 ? '#31a8bf' : '#4cbbca', rotation);
    // Sun loungers and their raised backs, limited to the close detail batch.
    for (let chair = 0; chair < 2; chair += 1) {
      const pos = localPoint(poolCenter, (chair - 0.5) * 1.15, -size[1] / 2 - 0.52, rotation);
      instance(cell, 'detail', `${id}-lounger-${chair}`, pos, 0.34, [0.6, 0.15, 1.55], '#e4ddc7', rotation);
    }
  }
  // Parcel and border planting share the single authoritative vegetation list.
}

function addRoads(cells: ResidentialRenderCell[]) {
  const seenPoles: DistrictPoint[] = [];
  const driveways = cells.flatMap(cell => cell.surfaces
    .filter(s => s.id.endsWith('-driveway')).map(s => s.polygon.map(lateralDistrictWorldPointToLocal)));
  for (const road of LATERAL_DISTRICT_ROADS) {
    const points = road.centerline;
    for (let segment = 1; segment < points.length; segment += 1) {
      const a = points[segment - 1];
      const b = points[segment];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.01) continue;
      const center: DistrictPoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const [cx, cz] = lateralDistrictPointToWorld(center);
      const cell = cells.reduce((best, candidate) => Math.hypot(candidate.center[0] - cx, candidate.center[1] - cz) < Math.hypot(best.center[0] - cx, best.center[1] - cz) ? candidate : best);
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const asphalt = road.kind === 'collector' ? '#656866' : '#73766e';
      surface(cell, `${road.id}-${segment}-asphalt`, rectangle(center, length + 0.06, road.width, angle), 0.11, asphalt);
      // Local streets follow +t. Continue each driveway through the low
      // curb and keep the posts on the remaining sidewalk, including Q2.
      const curbRuns = new Map<number, ReturnType<typeof reserve>>();
      for (const side of [-1, 1]) {
        const offset = localPoint(center, 0, side * (road.width / 2 + 1.05), angle);
        surface(cell, `${road.id}-${segment}-walk-${side}`, rectangle(offset, length, 1.9, angle), 0.165, '#bdbca8');
        const curbA = localPoint(a, 0, side * (road.width / 2 + 0.08), angle);
        const curbB = localPoint(b, 0, side * (road.width / 2 + 0.08), angle);
        let runs = [{start: 0, end: length, face: 0}];
        if (road.kind === 'local') {
          for (const polygon of driveways) {
            const mouth = polygon.filter(([s]) => Math.abs(s - offset[0]) <= 1.1);
            if (mouth.length !== 2 || Math.abs(mouth[0][1] - mouth[1][1]) < 2) continue;
            const ends = mouth.map(([, t]) => t - a[1]);
            runs = reserve(runs, Math.min(...ends) - .18, Math.max(...ends) + .18);
          }
        }
        curbRuns.set(side, runs);
        runs.forEach(({start, end}, index) => {
          const from = localPoint(curbA, start, 0, angle);
          const to = localPoint(curbB, end - length, 0, angle);
          beam(cell, `${road.id}-${segment}-curb-${side}-${index}`, from, to, .16, .18, .22, '#d3d0b9');
        });
      }
      const count = Math.max(1, Math.floor(length / LATERAL_RESIDENTIAL_RENDER_CONFIG.streetPoleSpacingMeters));
      for (let pole = 0; pole < count; pole += 1) {
        const ratio = (pole + 0.5) / count;
        const side = pole % 2 ? 1 : -1;
        const station = nearestBay(curbRuns.get(side)!, ratio * length, .16, .42);
        if (!station) continue;
        const pos = localPoint(a, station.center, 0, angle);
        const base = localPoint(pos, 0, side * (road.width / 2 + 1.45), angle);
        if (seenPoles.some((old) => Math.hypot(old[0] - base[0], old[1] - base[1]) < 13)) continue;
        seenPoles.push(base);
        const id = `${road.id}-pole-${segment}-${pole}`;
        instance(cell, 'trunk', id, base, 3.8, [0.16, 7.6, 0.16], '#616961');
        const head = localPoint(base, 0, -side * 1.2, angle);
        beam(cell, `${id}-arm`, base, head, 7.4, 0.1, 0.12, '#525e59', 'detail');
        instance(cell, 'lamp', `${id}-head`, head, 7.38, [0.5, 0.1, 0.24], '#ffebc6', angle);
        instance(cell, 'lightPool', `${id}-light-pool`, localPoint(head, 0, -side * 1.4, angle), 0.25, [12.6, 1, 10.2], '#ffda9c', angle);
      }
    }
  }
}

/** No THREE objects, browser state or random global state are created here. */
// Retain the large silhouette and the two entrances when small fittings
// drop out. Each element is uploaded once; the masonry batch already casts
// near shadows and therefore carries the porch as well.
export function districtBatchesForDisplay(batches: ResidentialRenderCell['batches']) {
  const masonry = batches.masonry.slice();
  const detail: ResidentialInstance[] = [];
  for (const item of batches.detail) {
    if (/-(?:entry-door|door-threshold|garage-shutter|entry-canopy|porch-column--?1)$/.test(item.id)) masonry.push(item);
    else detail.push(item);
  }
  return { ...batches, masonry, detail };
}

export function buildLateralResidentialRenderPlan(blocks: readonly DistrictBlock[] = LATERAL_DISTRICT_BLOCKS, vegetationEnabled = true) {
  const cells = blocks.map((block) => {
    const cell = newCell(block.id, block.polygon);
    surface(cell, `${block.id}-ground`, block.polygon, 0, '#7e9465');
    block.parcels.forEach((parcel) => addParcel(cell, parcel));
    return cell;
  });
  if (!cells.length) return cells;
  if (vegetationEnabled) LATERAL_DISTRICT_VEGETATION.forEach((tree) => {
    const [x, z] = lateralDistrictPointToWorld(tree.center);
    const cell = cells.reduce((best, current) => Math.hypot(current.center[0] - x, current.center[1] - z) < Math.hypot(best.center[0] - x, best.center[1] - z) ? current : best);
    addVegetation(cell, tree.id, tree.center, tree.kind, tree.height, tree.crownRadius);
  });
  addRoads(cells);
  // Culling uses actual emitted positions, including street mouths and crown
  // radii, rather than assuming the buildings remain in a rectangle.
  cells.forEach((cell) => {
    let radius = cell.radius;
    Object.values(cell.batches).forEach((batch) => batch.forEach((item) => {
      radius = Math.max(radius, Math.hypot(item.position[0] - cell.center[0], item.position[2] - cell.center[1]) + Math.max(item.scale[0], item.scale[2]) / 2);
    }));
    cell.surfaces.forEach((item) => item.polygon.forEach((point) => { radius = Math.max(radius, Math.hypot(point[0] - cell.center[0], point[1] - cell.center[1])); }));
    cell.radius = radius + 0.3;
  });
  return cells;
}

export function auditLateralResidentialRenderPlan(cells = buildLateralResidentialRenderPlan()) {
  const instances = cells.flatMap((cell) => Object.values(cell.batches).flat());
  const seen = new Set<string>();
  const duplicateInstanceIds: string[] = [];
  for (const {id} of instances) {
    if (seen.has(id)) duplicateInstanceIds.push(id);
    else seen.add(id);
  }
  const count = (kind: ResidentialBatchKind) => cells.reduce((sum, cell) => sum + cell.batches[kind].length, 0);
  return {
    blockCount: cells.length,
    instances: instances.length,
    surfaces: cells.reduce((sum, cell) => sum + cell.surfaces.length, 0),
    houseCount: LATERAL_DISTRICT_BLOCKS.reduce((sum, block) => sum + block.parcels.filter((parcel) => parcel.house).length, 0),
    poolCount: LATERAL_DISTRICT_BLOCKS.reduce((sum, block) => sum + block.parcels.filter((parcel) => parcel.pool).length, 0),
    palmCount: count('palm'),
    broadleafCount: count('canopy'),
    poleCount: count('lamp'),
    lightPoolCount: count('lightPool'),
    realLightCount: 0,
    instancedBatchCount: cells.reduce((sum, cell) => sum + Object.values(cell.batches).filter((batch) => batch.length).length, 0),
    maximumDrawCalls: cells.reduce((sum, cell) => sum + Object.values(cell.batches).filter((batch) => batch.length).length + 1, 0),
    nonFiniteTransforms: instances.filter((item) => [...item.position, ...item.scale, ...item.rotation].some((value) => !Number.isFinite(value))).map((item) => item.id),
    nonPositiveScales: instances.filter((item) => item.scale.some((value) => value <= 0)).map((item) => item.id),
    duplicateInstanceIds,
    typologies: [...new Set(LATERAL_DISTRICT_BLOCKS.flatMap((block) => block.parcels.flatMap((parcel) => parcel.house ? [parcel.house.typology] : [])))],
  };
}

/** Hysteresis is explicit and testable without mounting a WebGL canvas. */
export function resolveResidentialDetailVisibility(distance: number, wasVisible: boolean, enter: number, exit: number) {
  return wasVisible ? distance < exit : distance < enter;
}
