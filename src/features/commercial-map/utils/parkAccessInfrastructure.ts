import * as THREE from 'three';
import { ACCESS_JUNCTION_CIRCLE_SEGMENTS, accessPavementGeometry, unionAccessPavement } from './accessJunctionGeometry';
import { ACCESS_JUNCTION } from '../data/accessJunctionReconstruction';
import { gate3Paint, quadraAWalkEdges, quadraAWalkGeometry, tintAccessSurfaces, tuparendiPaint } from './parkAccessFinishes';
import { mergeBufferGeometries } from 'three-stdlib';
import {
  PARK_ACCESS_ROAD_CURB_WIDTH_METERS,
  QUADRA_A_WALK,
  parkAccessMetersToLocal,
} from '../data/parkAccessSpatialPlan';
import {
  buildParkAccessArchitectureModel,
  type CosteirosBuildingPlacement,
  type ParkAccessArchitectureModel,
  type ParkAccessGatePlacement,
  type ParkAccessPoint,
} from './parkAccessArchitecture';
import {
  nearestPointOnPolygonBoundary,
  pointInPolygon,
} from './spatialSurface';

export type ParkAccessRoadMaterial = 'asphalt' | 'cobblestone' | 'gravel';
export type ParkAccessMarkingColor = 'white' | 'yellow';

export interface ParkAccessFlatSupportSurface {
  id: string;
  polygon: readonly ParkAccessPoint[];
  /** Top face rendered by the canonical flat-surface renderer. */
  topElevation: number;
}

export interface ParkAccessSurfaceVisual {
  id: string;
  polygon: readonly ParkAccessPoint[];
  holes?: readonly (readonly ParkAccessPoint[])[];
  omitPerimeterCurbs?: boolean;
  centerline?: readonly ParkAccessPoint[];
  width?: number;
  elevation?: number;
  material?: ParkAccessRoadMaterial;
  supportAware?: boolean;
  /** Included once in the shared, island-cut junction surface. */
  junctionUnion?: boolean;
}

export interface ParkAccessMarkingVisual {
  id: string;
  from: ParkAccessPoint;
  to: ParkAccessPoint;
  width: number;
  style: string;
  color?: ParkAccessMarkingColor;
  /** Local-map dash and gap lengths. Null/undefined uses the renderer profile. */
  dashPattern?: readonly [number, number] | null;
  elevation?: number;
}

export interface ParkAccessParkingBayVisual {
  id: string;
  center: ParkAccessPoint;
  size: readonly [number, number];
  rotationRadians: number;
  endDivider?: boolean;
  elevation?: number;
}

export interface ParkAccessCurbVisual {
  id: string;
  from: ParkAccessPoint;
  to: ParkAccessPoint;
  elevation: number;
}

export interface ParkAccessRoundaboutVisual {
  center: ParkAccessPoint;
  outerRadius: number;
  islandRadius: number;
  curbWidth: number;
  elevation?: number;
  splitterIslands?: readonly (readonly ParkAccessPoint[])[];
}

export interface ParkAccessInfrastructureInput {
  roadSurfaces: readonly ParkAccessSurfaceVisual[];
  supportSurfaces: readonly ParkAccessFlatSupportSurface[];
  sidewalkSurfaces: readonly ParkAccessSurfaceVisual[];
  curbSegments?: readonly ParkAccessCurbVisual[];
  parkingBays: readonly ParkAccessParkingBayVisual[];
  markingSegments: readonly ParkAccessMarkingVisual[];
  roundabouts: readonly ParkAccessRoundaboutVisual[];
  gates: readonly ParkAccessGatePlacement[];
  costeiros: CosteirosBuildingPlacement | null;
}

export interface ParkAccessGeometrySet {
  asphalt: THREE.BufferGeometry | null;
  cobblestone: THREE.BufferGeometry | null;
  gravel: THREE.BufferGeometry | null;
  sidewalks: THREE.BufferGeometry | null;
  curbs: THREE.BufferGeometry | null;
  whiteMarkings: THREE.BufferGeometry | null;
  yellowMarkings: THREE.BufferGeometry | null;
  landscape: THREE.BufferGeometry | null;
  roundaboutCurb: THREE.BufferGeometry | null;
}

export interface ParkAccessRenderModel {
  geometries: ParkAccessGeometrySet;
  architecture: ParkAccessArchitectureModel;
  diagnostics: {
    roadSurfaceCount: number;
    sidewalkSurfaceCount: number;
    curbSegmentCount: number;
    parkingBayCount: number;
    markingSegmentCount: number;
    roundaboutCount: number;
    surfaceTriangleCount: number;
    instancedTriangleCount: number;
    estimatedPrimaryDrawCalls: number;
    estimatedShadowDrawCalls: number;
    withinBudget: boolean;
  };
}

export const PARK_ACCESS_INFRASTRUCTURE_REVISION = '2026.9-park-access-infrastructure.r4';

export const PARK_ACCESS_INFRASTRUCTURE_PROFILE = {
  asphaltElevation: 0.044,
  cobblestoneElevation: 0.039,
  gravelElevation: 0.041,
  sidewalkElevation: 0.072,
  markingElevation: 0.082,
  parkingMarkingWidth: 0.032,
  curbWidth: parkAccessMetersToLocal(PARK_ACCESS_ROAD_CURB_WIDTH_METERS),
  curbRise: ACCESS_JUNCTION.curbRise,
  dashLength: 0.44,
  dashGap: 0.3,
  minimumSegmentLength: 0.012,
  detailedCircleSegments: ACCESS_JUNCTION_CIRCLE_SEGMENTS,
  // Ownership clipping in the territory renderer uses this same 48-sided
  // boundary. Reducing only one side would open small crescent-shaped gaps.
  reducedCircleSegments: ACCESS_JUNCTION_CIRCLE_SEGMENTS,
  supportClearance: 0.009,
  detailedRibbonSampleSpacing: 0.42,
  reducedRibbonSampleSpacing: 0.62,
  maximumRibbonTransitionSlope: 0.04,
  minimumRibbonSkirtDepth: 0.006,
  defaultRibbonSkirtDepth: 0.018,
} as const;

export const PARK_ACCESS_RENDER_BUDGET = {
  maximumPrimaryDrawCalls: 13, // One shared official identity panel on A2; infrastructure remains batched.
  maximumShadowDrawCalls: 3,
  maximumRenderedTriangles: 6_200, // A2 now includes recessed service openings and four physical buttresses.
} as const;

const EPSILON = 1e-6;

function openPolygon(points: readonly ParkAccessPoint[]) {
  if (points.length < 2) return [...points];
  const first = points[0];
  const last = points[points.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= EPSILON) return points.slice(0, -1);
  return [...points];
}

function createHorizontalPolygonGeometry(points: readonly ParkAccessPoint[], elevation: number,
  holes: readonly (readonly ParkAccessPoint[])[] = []) {
  const ring = openPolygon(points);
  if (ring.length < 3) return null;
  const shape = new THREE.Shape();
  ring.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  shape.holes = holes.map(ring => new THREE.Path(openPolygon(ring).map(([x, z]) => new THREE.Vector2(x, -z))));
  const geometry = new THREE.ShapeGeometry(shape, 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, elevation, 0);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

interface RibbonStation {
  point: ParkAccessPoint;
  distance: number;
  normal: ParkAccessPoint;
  left: ParkAccessPoint;
  right: ParkAccessPoint;
  requiredElevation: number;
  elevation: number;
  supportTop: number | null;
}

function densifyCenterline(
  centerline: readonly ParkAccessPoint[],
  maximumSpacing: number,
) {
  if (centerline.length < 2) return [];
  const result: Array<{ point: ParkAccessPoint; distance: number }> = [{
    point: centerline[0],
    distance: 0,
  }];
  let accumulatedDistance = 0;
  centerline.slice(0, -1).forEach((from, index) => {
    const to = centerline[index + 1];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length <= EPSILON) return;
    const subdivisions = Math.max(1, Math.ceil(length / maximumSpacing));
    for (let subdivision = 1; subdivision <= subdivisions; subdivision += 1) {
      const amount = subdivision / subdivisions;
      result.push({
        point: [
          THREE.MathUtils.lerp(from[0], to[0], amount),
          THREE.MathUtils.lerp(from[1], to[1], amount),
        ],
        distance: accumulatedDistance + length * amount,
      });
    }
    accumulatedDistance += length;
  });
  return result;
}

function stationNormal(
  samples: readonly { point: ParkAccessPoint }[],
  index: number,
): ParkAccessPoint {
  const previous = samples[Math.max(0, index - 1)]?.point ?? samples[index].point;
  const next = samples[Math.min(samples.length - 1, index + 1)]?.point ?? samples[index].point;
  const deltaX = next[0] - previous[0];
  const deltaZ = next[1] - previous[1];
  const length = Math.hypot(deltaX, deltaZ);
  return length <= EPSILON ? [0, 1] : [-deltaZ / length, deltaX / length];
}

function constrainPointToPolygon(
  point: ParkAccessPoint,
  polygon: readonly ParkAccessPoint[],
): ParkAccessPoint {
  if (pointInPolygon(point, polygon)) return point;
  return nearestPointOnPolygonBoundary(point, polygon)?.point ?? point;
}

function flatSupportTopAtCrossSection(
  left: ParkAccessPoint,
  right: ParkAccessPoint,
  supportSurfaces: readonly ParkAccessFlatSupportSurface[],
) {
  let supportTop: number | null = null;
  for (const amount of [0, 0.25, 0.5, 0.75, 1]) {
    const point = [
      THREE.MathUtils.lerp(left[0], right[0], amount),
      THREE.MathUtils.lerp(left[1], right[1], amount),
    ] as const;
    supportSurfaces.forEach((surface) => {
      if (!pointInPolygon(point, surface.polygon)) return;
      supportTop = Math.max(supportTop ?? Number.NEGATIVE_INFINITY, surface.topElevation);
    });
  }
  return supportTop;
}

function smoothRibbonElevations(stations: RibbonStation[]) {
  const maximumSlope = PARK_ACCESS_INFRASTRUCTURE_PROFILE.maximumRibbonTransitionSlope;
  for (let index = 1; index < stations.length; index += 1) {
    const distance = stations[index].distance - stations[index - 1].distance;
    stations[index].elevation = Math.max(
      stations[index].elevation,
      stations[index - 1].elevation - distance * maximumSlope,
    );
  }
  for (let index = stations.length - 2; index >= 0; index -= 1) {
    const distance = stations[index + 1].distance - stations[index].distance;
    stations[index].elevation = Math.max(
      stations[index].elevation,
      stations[index + 1].elevation - distance * maximumSlope,
    );
  }
}

function appendRibbonQuad(
  positions: number[],
  uvs: number[],
  indices: number[],
  corners: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
  ],
  faceUvs: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ],
) {
  const offset = positions.length / 3;
  corners.forEach((corner) => positions.push(...corner));
  faceUvs.forEach((uv) => uvs.push(...uv));
  indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
}

/**
 * Builds the access from its canonical GIS axis while following the rendered
 * top of official flat supports. The side skirt grounds raised stretches and
 * the two slope passes make elevation changes read as short ramps, never as a
 * detached plate. Lateral points are constrained to the registered polygon,
 * including the threshold clip beside B22.
 */
function createSupportAwareRibbonGeometry(
  surface: ParkAccessSurfaceVisual,
  supportSurfaces: readonly ParkAccessFlatSupportSurface[],
  reducedGraphics: boolean,
) {
  const centerline = surface.centerline ?? [];
  const width = surface.width ?? 0;
  if (centerline.length < 2 || width <= EPSILON) return null;
  const canonicalElevation = surface.elevation
    ?? (surface.material === 'gravel'
      ? PARK_ACCESS_INFRASTRUCTURE_PROFILE.gravelElevation
      : surface.material === 'cobblestone'
        ? PARK_ACCESS_INFRASTRUCTURE_PROFILE.cobblestoneElevation
        : PARK_ACCESS_INFRASTRUCTURE_PROFILE.asphaltElevation);
  const samples = densifyCenterline(
    centerline,
    reducedGraphics
      ? PARK_ACCESS_INFRASTRUCTURE_PROFILE.reducedRibbonSampleSpacing
      : PARK_ACCESS_INFRASTRUCTURE_PROFILE.detailedRibbonSampleSpacing,
  );
  if (samples.length < 2) return null;
  const halfWidth = width * 0.5;
  const stations = samples.map((sample, index): RibbonStation => {
    const normal = stationNormal(samples, index);
    const left = constrainPointToPolygon([
      sample.point[0] + normal[0] * halfWidth,
      sample.point[1] + normal[1] * halfWidth,
    ], surface.polygon);
    const right = constrainPointToPolygon([
      sample.point[0] - normal[0] * halfWidth,
      sample.point[1] - normal[1] * halfWidth,
    ], surface.polygon);
    const supportTop = flatSupportTopAtCrossSection(left, right, supportSurfaces);
    const requiredElevation = Math.max(
      canonicalElevation,
      supportTop === null
        ? canonicalElevation
        : supportTop + PARK_ACCESS_INFRASTRUCTURE_PROFILE.supportClearance,
    );
    return {
      ...sample,
      normal,
      left,
      right,
      supportTop,
      requiredElevation,
      elevation: requiredElevation,
    };
  });
  smoothRibbonElevations(stations);

  const skirtBase = (station: RibbonStation) => Math.min(
    station.elevation - PARK_ACCESS_INFRASTRUCTURE_PROFILE.minimumRibbonSkirtDepth,
    Math.max(
      canonicalElevation - PARK_ACCESS_INFRASTRUCTURE_PROFILE.defaultRibbonSkirtDepth,
      station.supportTop ?? Number.NEGATIVE_INFINITY,
    ),
  );
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  // Preserve every support sample during the slope solve. Straight runs only
  // need end vertices if both edges, UV distance and skirt follow one plane.
  const meshStations = stations.filter((station, index) => {
    if (index === 0 || index === stations.length - 1) return true;
    const a = stations[index - 1], b = stations[index + 1];
    const t = (station.distance - a.distance) / (b.distance - a.distance);
    const bends = (start: number, value: number, end: number) =>
      Math.abs(value - THREE.MathUtils.lerp(start, end, t)) > EPSILON;
    return bends(a.elevation, station.elevation, b.elevation)
      || bends(skirtBase(a), skirtBase(station), skirtBase(b))
      || bends(a.left[0], station.left[0], b.left[0]) || bends(a.left[1], station.left[1], b.left[1])
      || bends(a.right[0], station.right[0], b.right[0]) || bends(a.right[1], station.right[1], b.right[1]);
  });
  meshStations.slice(0, -1).forEach((station, index) => {
    const next = meshStations[index + 1];
    const leftBottom = skirtBase(station);
    const nextLeftBottom = skirtBase(next);
    appendRibbonQuad(positions, uvs, indices, [
      [station.left[0], station.elevation, station.left[1]],
      [next.left[0], next.elevation, next.left[1]],
      [next.right[0], next.elevation, next.right[1]],
      [station.right[0], station.elevation, station.right[1]],
    ], [
      [station.distance, 0],
      [next.distance, 0],
      [next.distance, 1],
      [station.distance, 1],
    ]);
    appendRibbonQuad(positions, uvs, indices, [
      [station.left[0], leftBottom, station.left[1]],
      [next.left[0], nextLeftBottom, next.left[1]],
      [next.left[0], next.elevation, next.left[1]],
      [station.left[0], station.elevation, station.left[1]],
    ], [[station.distance, 0], [next.distance, 0], [next.distance, 1], [station.distance, 1]]);
    appendRibbonQuad(positions, uvs, indices, [
      [station.right[0], station.elevation, station.right[1]],
      [next.right[0], next.elevation, next.right[1]],
      [next.right[0], nextLeftBottom, next.right[1]],
      [station.right[0], leftBottom, station.right[1]],
    ], [[station.distance, 1], [next.distance, 1], [next.distance, 0], [station.distance, 0]]);
  });
  const first = stations[0];
  const last = stations[stations.length - 1];
  appendRibbonQuad(positions, uvs, indices, [
    [first.right[0], skirtBase(first), first.right[1]],
    [first.left[0], skirtBase(first), first.left[1]],
    [first.left[0], first.elevation, first.left[1]],
    [first.right[0], first.elevation, first.right[1]],
  ], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  appendRibbonQuad(positions, uvs, indices, [
    [last.left[0], skirtBase(last), last.left[1]],
    [last.right[0], skirtBase(last), last.right[1]],
    [last.right[0], last.elevation, last.right[1]],
    [last.left[0], last.elevation, last.left[1]],
  ], [[0, 0], [1, 0], [1, 1], [0, 1]]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function createHorizontalStripGeometry(
  from: ParkAccessPoint,
  to: ParkAccessPoint,
  width: number,
  elevation: number,
) {
  const deltaX = to[0] - from[0];
  const deltaZ = to[1] - from[1];
  const length = Math.hypot(deltaX, deltaZ);
  if (length < PARK_ACCESS_INFRASTRUCTURE_PROFILE.minimumSegmentLength || width <= 0) return null;
  const normalX = (-deltaZ / length) * width * 0.5;
  const normalZ = (deltaX / length) * width * 0.5;
  const positions = new Float32Array([
    from[0] + normalX, elevation, from[1] + normalZ,
    to[0] + normalX, elevation, to[1] + normalZ,
    to[0] - normalX, elevation, to[1] - normalZ,
    from[0] - normalX, elevation, from[1] - normalZ,
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([
    0, 1, 0,
    0, 1, 0,
    0, 1, 0,
    0, 1, 0,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([
    0, 0,
    length, 0,
    length, 1,
    0, 1,
  ], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Curbs rest on opaque surfaces; their downward faces can never be seen. */
function omitCurbUndersides(geometry: THREE.BufferGeometry) {
  const normal = geometry.getAttribute('normal');
  const sourceIndex = geometry.index;
  const count = sourceIndex?.count ?? normal.count;
  const kept: number[] = [];
  for (let offset = 0; offset < count; offset += 3) {
    const a = sourceIndex ? sourceIndex.getX(offset) : offset;
    const b = sourceIndex ? sourceIndex.getX(offset + 1) : offset + 1;
    const c = sourceIndex ? sourceIndex.getX(offset + 2) : offset + 2;
    if (normal.getY(a) < -0.99 && normal.getY(b) < -0.99 && normal.getY(c) < -0.99) continue;
    kept.push(a, b, c);
  }
  geometry.setIndex(kept);
  geometry.clearGroups();
  return geometry;
}

function createCurbSegmentGeometry(
  from: ParkAccessPoint,
  to: ParkAccessPoint,
  baseElevation: number,
) {
  const deltaX = to[0] - from[0];
  const deltaZ = to[1] - from[1];
  const length = Math.hypot(deltaX, deltaZ);
  if (length < PARK_ACCESS_INFRASTRUCTURE_PROFILE.minimumSegmentLength) return null;
  const geometry = new THREE.BoxGeometry(
    length,
    PARK_ACCESS_INFRASTRUCTURE_PROFILE.curbRise,
    PARK_ACCESS_INFRASTRUCTURE_PROFILE.curbWidth,
  );
  geometry.rotateY(-Math.atan2(deltaZ, deltaX));
  geometry.translate(
    (from[0] + to[0]) * 0.5,
    baseElevation + PARK_ACCESS_INFRASTRUCTURE_PROFILE.curbRise * 0.5,
    (from[1] + to[1]) * 0.5,
  );
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return omitCurbUndersides(geometry);
}

/** Swept curb without hidden end caps or overlapping top faces at corners.
 * Bounded mitres keep acute splitter tips inside the painted shoulder. */
function perimeterCurb(points: readonly ParkAccessPoint[], base: number,
  width: number = PARK_ACCESS_INFRASTRUCTURE_PROFILE.curbWidth) {
  const ring = openPolygon(points);
  if (ring.length < 3) return null;
  const normals = ring.map(([x,z],i) => {
    const [a,b] = ring[(i+1)%ring.length];
    const length = Math.hypot(a-x,b-z) || 1;
    return [(z-b)/length,(a-x)/length];
  });
  const top = base + PARK_ACCESS_INFRASTRUCTURE_PROFILE.curbRise;
  const sections = ring.map(([x,z],i) => {
    const a = normals[(i+ring.length-1)%ring.length], b = normals[i];
    const factor = width / (2 * Math.max(.5, 1 + a[0]*b[0] + a[1]*b[1]));
    const u = factor*(a[0]+b[0]), v = factor*(a[1]+b[1]);
    return [[x+u,base,z+v], [x+u,top,z+v], [x-u,top,z-v], [x-u,base,z-v]] as const;
  });
  const positions:number[] = [], uvs:number[] = [], indices:number[] = [];
  sections.forEach((a,i) => {
    const b = sections[(i+1)%sections.length];
    for (let j=0;j<3;j++) {
      appendRibbonQuad(positions, uvs, indices, [a[j], b[j], b[j+1], a[j+1]], [[0,0],[1,0],[1,1],[0,1]]);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function mergeAndDispose(geometries: Array<THREE.BufferGeometry | null>) {
  const valid = geometries.filter((geometry): geometry is THREE.BufferGeometry => Boolean(geometry));
  if (!valid.length) return null;
  const indexedCount = valid.filter((geometry) => geometry.index !== null).length;
  const normalized = indexedCount > 0 && indexedCount < valid.length
    ? valid.map((geometry) => geometry.index ? geometry.toNonIndexed() : geometry)
    : valid;
  const merged = mergeBufferGeometries(normalized, false);
  normalized.forEach((geometry) => {
    if (!valid.includes(geometry)) geometry.dispose();
  });
  valid.forEach((geometry) => geometry.dispose());
  if (!merged) return null;
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function pointAlong(
  from: ParkAccessPoint,
  to: ParkAccessPoint,
  distance: number,
  totalLength: number,
): ParkAccessPoint {
  const amount = totalLength <= EPSILON ? 0 : THREE.MathUtils.clamp(distance / totalLength, 0, 1);
  return [
    THREE.MathUtils.lerp(from[0], to[0], amount),
    THREE.MathUtils.lerp(from[1], to[1], amount),
  ];
}

/** Lay the five straight strokes over the six registered stations. Piece
 * boundaries pass through both sides of a bend, retaining the dash phase.
 * Both graphics modes use this same pavement, including Ultra. */
function markingGeometries(marking: ParkAccessMarkingVisual, avenue?: readonly ParkAccessPoint[],
  axis?: ParkAccessMarkingVisual) {
  const elevation = marking.elevation ?? PARK_ACCESS_INFRASTRUCTURE_PROFILE.markingElevation;
  const style = marking.style.toLocaleLowerCase('en-US');
  const length = Math.hypot(
    marking.to[0] - marking.from[0],
    marking.to[1] - marking.from[1],
  );
  function strip(from: ParkAccessPoint, to: ParkAccessPoint) {
    if (!avenue || !axis || !marking.id.startsWith('benvenuto-')) {
      return [createHorizontalStripGeometry(from, to, marking.width, elevation)];
    }
    const offset = from[1] - axis.from[1]
      - (from[0]-axis.from[0]) * (axis.to[1]-axis.from[1]) / (axis.to[0]-axis.from[0]);
    // Inset the outer white lines 18 cm, clear of the gutter.
    const lateral = offset - (Math.abs(offset) > .9 ? Math.sign(offset)*.027 : 0);
    const parts = [];
    for (let i = 1; i < avenue.length; i++) {
      const a = avenue[i-1], b = avenue[i];
      const start = Math.max(a[0], from[0]), end = Math.min(b[0], to[0]);
      if (end <= start) continue;
      const fit = (x: number): ParkAccessPoint =>
        [x, a[1] + (x-a[0])*(b[1]-a[1])/(b[0]-a[0]) + lateral];
      parts.push(createHorizontalStripGeometry(fit(start), fit(end), marking.width,
        ACCESS_JUNCTION.elevation + .0012));
    }
    return parts;
  }
  if (style.includes('double') && length > EPSILON) {
    const normalX = (-(marking.to[1] - marking.from[1]) / length) * marking.width * 1.15;
    const normalZ = ((marking.to[0] - marking.from[0]) / length) * marking.width * 1.15;
    return [-1, 1].flatMap((direction) => strip(
      [marking.from[0] + normalX * direction, marking.from[1] + normalZ * direction],
      [marking.to[0] + normalX * direction, marking.to[1] + normalZ * direction],
    ));
  }
  if (!style.includes('dash')) {
    return strip(marking.from, marking.to);
  }
  const result: Array<THREE.BufferGeometry | null> = [];
  const dashLength = Math.max(
    marking.dashPattern?.[0] ?? PARK_ACCESS_INFRASTRUCTURE_PROFILE.dashLength,
    marking.width * 5,
  );
  const gap = Math.max(
    marking.dashPattern?.[1] ?? PARK_ACCESS_INFRASTRUCTURE_PROFILE.dashGap,
    marking.width * 3,
  );
  for (let cursor = 0; cursor < length - EPSILON; cursor += dashLength + gap) {
    const end = Math.min(length, cursor + dashLength);
    result.push(...strip(
      pointAlong(marking.from, marking.to, cursor, length),
      pointAlong(marking.from, marking.to, end, length),
    ));
  }
  return result;
}

function rotateLocalPoint(
  center: ParkAccessPoint,
  local: ParkAccessPoint,
  rotationRadians: number,
): ParkAccessPoint {
  const cosine = Math.cos(rotationRadians);
  const sine = Math.sin(rotationRadians);
  return [
    center[0] + local[0] * cosine + local[1] * sine,
    center[1] - local[0] * sine + local[1] * cosine,
  ];
}

function parkingBayMarkingPolygons(bay: ParkAccessParkingBayVisual) {
  const width = Math.max(0.12, bay.size[0]);
  const depth = Math.max(0.2, bay.size[1]);
  const halfWidth = width * 0.5;
  const halfDepth = depth * 0.5;
  const lineWidth = Math.min(
    PARK_ACCESS_INFRASTRUCTURE_PROFILE.parkingMarkingWidth,
    width * 0.13,
  );
  const segments: (readonly [ParkAccessPoint, ParkAccessPoint])[] = [
    [[-halfWidth, -halfDepth], [-halfWidth, halfDepth]],
  ];
  if (bay.endDivider !== false) segments.push([[halfWidth, -halfDepth], [halfWidth, halfDepth]]);
  return segments.map(([localFrom, localTo]) => {
    const from = rotateLocalPoint(bay.center, localFrom, bay.rotationRadians);
    const to = rotateLocalPoint(bay.center, localTo, bay.rotationRadians);
    const dx = to[0] - from[0], dz = to[1] - from[1], length = Math.hypot(dx, dz);
    const x = -dz / length * lineWidth / 2, z = dx / length * lineWidth / 2;
    return [[from[0] + x, from[1] + z], [to[0] + x, to[1] + z],
      [to[0] - x, to[1] - z], [from[0] - x, from[1] - z]] as ParkAccessPoint[];
  });
}

function circleGeometry(radius: number, segments: number, center: ParkAccessPoint, elevation: number) {
  if (radius <= EPSILON) return null;
  const geometry = new THREE.CircleGeometry(radius, segments);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(center[0], elevation, center[1]);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function raisedRingGeometry(
  innerRadius: number,
  outerRadius: number,
  height: number,
  segments: number,
  center: ParkAccessPoint,
  baseElevation: number,
) {
  if (innerRadius < 0 || outerRadius <= innerRadius + EPSILON || height <= 0) return null;
  // Only the top and outside wall are visible: the raised landscape owns the
  // inner face and terrain owns the underside. Both use the same angular
  // stations as the asphalt hole, avoiding hidden faces and seam slivers.
  const top = new THREE.RingGeometry(innerRadius, outerRadius, segments);
  top.rotateX(-Math.PI / 2);
  top.translate(center[0], baseElevation + height, center[1]);
  const side = new THREE.CylinderGeometry(outerRadius, outerRadius, height, segments, 1, true);
  side.translate(center[0], baseElevation + height / 2, center[1]);
  return mergeAndDispose([top, side]);
}

function triangleCount(geometry: THREE.BufferGeometry | null) {
  if (!geometry) return 0;
  return geometry.index
    ? geometry.index.count / 3
    : geometry.getAttribute('position').count / 3;
}

function countGeometryDrawCalls(geometries: ParkAccessGeometrySet) {
  return Object.values(geometries).filter(Boolean).length;
}

export function buildParkAccessRenderModel(
  input: ParkAccessInfrastructureInput,
  options: { reducedGraphics?: boolean } = {},
): ParkAccessRenderModel {
  const reducedGraphics = options.reducedGraphics ?? false;
  const circleSegments = reducedGraphics
    ? PARK_ACCESS_INFRASTRUCTURE_PROFILE.reducedCircleSegments
    : PARK_ACCESS_INFRASTRUCTURE_PROFILE.detailedCircleSegments;
  const asphaltParts: Array<THREE.BufferGeometry | null> = [];
  const cobblestoneParts: Array<THREE.BufferGeometry | null> = [];
  const gravelParts: Array<THREE.BufferGeometry | null> = [];
  const junctionSurfaces = input.roadSurfaces.filter(surface => surface.junctionUnion);
  // One triangulated surface per connected component. No stacked old ring,
  // approach plane or hidden island asphalt survives this union/difference.
  asphaltParts.push(accessPavementGeometry(unionAccessPavement(
    junctionSurfaces.map(surface => surface.polygon), input.roundabouts, circleSegments), ACCESS_JUNCTION.elevation));
  input.roadSurfaces.forEach((surface) => {
    const material = surface.material ?? 'asphalt';
    if (surface.junctionUnion) return;
    const defaultElevation = material === 'gravel'
      ? PARK_ACCESS_INFRASTRUCTURE_PROFILE.gravelElevation
      : material === 'cobblestone'
        ? PARK_ACCESS_INFRASTRUCTURE_PROFILE.cobblestoneElevation
        : PARK_ACCESS_INFRASTRUCTURE_PROFILE.asphaltElevation;
    const geometry = surface.supportAware
      ? createSupportAwareRibbonGeometry(surface, input.supportSurfaces, reducedGraphics)
      : createHorizontalPolygonGeometry(
        surface.polygon,
        surface.elevation ?? defaultElevation,
        surface.holes,
      );
    if (material === 'gravel') gravelParts.push(geometry);
    else if (material === 'cobblestone') cobblestoneParts.push(geometry);
    else asphaltParts.push(geometry);
  });

  const sidewalkParts = input.sidewalkSurfaces.map((surface) => surface.id === QUADRA_A_WALK.id
    ? quadraAWalkGeometry() : createHorizontalPolygonGeometry(
    surface.polygon,
    surface.elevation ?? PARK_ACCESS_INFRASTRUCTURE_PROFILE.sidewalkElevation,
    surface.holes,
  ));
  const curbParts: Array<THREE.BufferGeometry | null> = [];
  input.sidewalkSurfaces.forEach((surface) => {
    if (surface.id === QUADRA_A_WALK.id) curbParts.push(quadraAWalkEdges(reducedGraphics));
    if (surface.omitPerimeterCurbs) return;
    curbParts.push(perimeterCurb(surface.polygon,
      surface.elevation ?? PARK_ACCESS_INFRASTRUCTURE_PROFILE.sidewalkElevation));
  });
  input.curbSegments?.forEach((segment) => {
    curbParts.push(createCurbSegmentGeometry(
      segment.from,
      segment.to,
      segment.elevation,
    ));
  });

  const whiteMarkingParts: Array<THREE.BufferGeometry | null> = [];
  const yellowMarkingParts: Array<THREE.BufferGeometry | null> = [];
  const hasJunction = input.roundabouts.some(r =>
    Math.hypot(r.center[0] - ACCESS_JUNCTION.center[0], r.center[1] - ACCESS_JUNCTION.center[1]) < .001);
  const markings = [...input.markingSegments];
  if (hasJunction) markings.push(...tuparendiPaint());
  if (junctionSurfaces.some(surface => surface.id === 'gate-3-arrival')) markings.push(...gate3Paint());
  const avenue = junctionSurfaces.find(s => s.id === 'benvenuto-four-lane-axis')?.centerline;
  const axis = markings.find(m => m.id === 'benvenuto-centerline');
  markings.forEach((marking) => {
    const target = marking.color === 'yellow' ? yellowMarkingParts : whiteMarkingParts;
    target.push(...markingGeometries(marking, avenue, axis));
  });
  // Adjacent angled bays share part of a divider: triangulate the union once,
  // without coplanar duplicate strips or a draw call per marking.
  const parkingByElevation = new Map<number, ParkAccessParkingBayVisual[]>();
  input.parkingBays.forEach(bay => {
    const elevation = bay.elevation ?? PARK_ACCESS_INFRASTRUCTURE_PROFILE.markingElevation;
    const group = parkingByElevation.get(elevation) ?? [];
    group.push(bay); parkingByElevation.set(elevation, group);
  });
  parkingByElevation.forEach((bays, elevation) => whiteMarkingParts.push(accessPavementGeometry(
    unionAccessPavement(bays.flatMap(parkingBayMarkingPolygons), []), elevation,
  )));

  const landscapeParts: Array<THREE.BufferGeometry | null> = [];
  const roundaboutCurbParts: Array<THREE.BufferGeometry | null> = [];
  input.roundabouts.forEach((roundabout) => {
    const roundaboutElevation = roundabout.elevation
      ?? PARK_ACCESS_INFRASTRUCTURE_PROFILE.asphaltElevation;
    const outerRadius = Math.max(0.2, roundabout.outerRadius);
    const islandRadius = Math.min(
      Math.max(0.08, roundabout.islandRadius),
      outerRadius * 0.78,
    );
    const curbWidth = Math.min(
      Math.max(0.035, roundabout.curbWidth),
      (outerRadius - islandRadius) * 0.4,
    );
    landscapeParts.push(circleGeometry(
      islandRadius,
      circleSegments,
      roundabout.center,
      roundaboutElevation + PARK_ACCESS_INFRASTRUCTURE_PROFILE.curbRise + ACCESS_JUNCTION.sodThickness,
    ));
    roundabout.splitterIslands?.forEach((polygon) => {
      landscapeParts.push(createHorizontalPolygonGeometry(
        polygon,
        roundaboutElevation + PARK_ACCESS_INFRASTRUCTURE_PROFILE.curbRise + ACCESS_JUNCTION.sodThickness,
      ));
      roundaboutCurbParts.push(perimeterCurb(polygon, roundaboutElevation, .034));
    });
    roundaboutCurbParts.push(raisedRingGeometry(
      islandRadius,
      islandRadius + curbWidth,
      PARK_ACCESS_INFRASTRUCTURE_PROFILE.curbRise,
      circleSegments,
      roundabout.center,
      roundaboutElevation,
    ));
    // The reference has one circulation lane: no invented full-ring divider
    // crossing every entry/exit mouth.
  });

  const geometries: ParkAccessGeometrySet = {
    asphalt: mergeAndDispose(asphaltParts),
    cobblestone: mergeAndDispose(cobblestoneParts),
    gravel: mergeAndDispose(gravelParts),
    sidewalks: mergeAndDispose(sidewalkParts),
    curbs: mergeAndDispose([...curbParts, ...roundaboutCurbParts]),
    whiteMarkings: mergeAndDispose(whiteMarkingParts),
    yellowMarkings: mergeAndDispose(yellowMarkingParts),
    landscape: mergeAndDispose(landscapeParts),
    roundaboutCurb: null,
  };
  tintAccessSurfaces(geometries.landscape, true);
  tintAccessSurfaces(geometries.curbs, false);
  const architecture = buildParkAccessArchitectureModel(
    input.gates,
    input.costeiros,
    { reducedGraphics, junctionGround: hasJunction
      ? ACCESS_JUNCTION.elevation + PARK_ACCESS_INFRASTRUCTURE_PROFILE.curbRise + ACCESS_JUNCTION.sodThickness : undefined },
  );
  const surfaceTriangleCount = Object.values(geometries)
    .reduce((total, geometry) => total + triangleCount(geometry), triangleCount(architecture.gables));
  const instancedTriangleCount = (
    architecture.diagnostics.opaqueInstanceCount
    + architecture.diagnostics.metalInstanceCount
  ) * 12 + architecture.diagnostics.glassInstanceCount * 4;
  const estimatedPrimaryDrawCalls = countGeometryDrawCalls(geometries)
    + architecture.diagnostics.estimatedDrawCalls;
  const estimatedShadowDrawCalls = [
    architecture.diagnostics.opaqueInstanceCount,
    architecture.diagnostics.metalInstanceCount,
  ].filter((count) => count > 0).length + (architecture.gables ? 1 : 0);

  return {
    geometries,
    architecture,
    diagnostics: {
      roadSurfaceCount: input.roadSurfaces.length,
      sidewalkSurfaceCount: input.sidewalkSurfaces.length,
      curbSegmentCount: input.curbSegments?.length ?? 0,
      parkingBayCount: input.parkingBays.length,
      markingSegmentCount: markings.length,
      roundaboutCount: input.roundabouts.length,
      surfaceTriangleCount,
      instancedTriangleCount,
      estimatedPrimaryDrawCalls,
      estimatedShadowDrawCalls,
      withinBudget: estimatedPrimaryDrawCalls <= PARK_ACCESS_RENDER_BUDGET.maximumPrimaryDrawCalls
        && estimatedShadowDrawCalls <= PARK_ACCESS_RENDER_BUDGET.maximumShadowDrawCalls
        && surfaceTriangleCount + instancedTriangleCount <= PARK_ACCESS_RENDER_BUDGET.maximumRenderedTriangles,
    },
  };
}

export function disposeParkAccessRenderModel(model: ParkAccessRenderModel) {
  model.architecture.gables?.dispose();
  Object.values(model.geometries).forEach((geometry) => geometry?.dispose());
}
