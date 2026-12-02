import polygonClipping from 'polygon-clipping';
import { OFFICIAL_2026_CARTOGRAPHIC_LOT_GAP } from '../data/officialExterior2026';
import type { Coordinate, MapEntity } from '../types';
import { lotPresentationTop } from '../utils/externalLotPresentation';
import { isSelfIntersecting, polygonAreaMapUnits, withoutClosingPoint } from '../utils/geometry';
import { lotPointClearance, safeLotAnchor } from '../utils/soldLotPresentation';

export interface PublicSoldCompanyGroupInput {
  key: string;
  entityIds: readonly string[];
}

type ComponentRings = Coordinate[][];
type Edge = { start: Coordinate; end: Coordinate };
type SourcePolygon = {
  rings: ComponentRings;
  area: number;
  elevation: number;
  anchor: Coordinate;
  edges: Edge[];
};
type ParcelSource = { entity: MapEntity; polygon: SourcePolygon };

export interface PublicSoldCompanyComponent {
  rings: ComponentRings;
  area: number;
  elevation: number;
  members: readonly SourcePolygon[];
}

export interface PublicSoldCompanyGeometry extends PublicSoldCompanyGroupInput {
  components: readonly PublicSoldCompanyComponent[];
  /** Pairs of XYZ points for the union boundary, including cadastral holes. */
  contourPositions: readonly number[];
}

// Keep the thin decoration above the existing selection lift and turf shoulder.
const CONTOUR_OFFSET = .072;
// Absorb only projection rounding, several orders smaller than the inset itself.
const SEAM_EPSILON = 1e-7;
const sourcePolygons = new WeakMap<MapEntity['geometry'], SourcePolygon | null>();

function edgesOf(rings: ComponentRings): Edge[] {
  return rings.flatMap(ring => ring.map((start, index) => ({ start, end: ring[(index + 1) % ring.length] })));
}

function boundsOf(ring: Coordinate[]) {
  const xs = ring.map(point => point[0]);
  const zs = ring.map(point => point[1]);
  return { minX: Math.min(...xs), minZ: Math.min(...zs), maxX: Math.max(...xs), maxZ: Math.max(...zs) };
}

function sourcePolygon(entity: MapEntity): SourcePolygon | null {
  if (sourcePolygons.has(entity.geometry)) return sourcePolygons.get(entity.geometry) ?? null;
  const elevation = lotPresentationTop(entity);
  const rings = entity.geometry.coordinates.map(ring => withoutClosingPoint(ring).filter((point, index, points) =>
    !index || point[0] !== points[index - 1][0] || point[1] !== points[index - 1][1]));
  const valid = Number.isFinite(elevation) && rings.length && rings.every(ring => ring.length >= 3
    && ring.every(point => point.length === 2 && point.every(Number.isFinite)) && !isSelfIntersecting(ring));
  const area = valid ? polygonAreaMapUnits({ coordinates: rings }) : 0;
  const anchor = area > 0 ? safeLotAnchor(rings) : null;
  const polygon = anchor ? { rings, area, elevation, anchor: anchor.point, edges: edgesOf(rings) } : null;
  sourcePolygons.set(entity.geometry, polygon);
  return polygon;
}

type ParcelBounds = ReturnType<typeof boundsOf>;

function gridRectangle({ entity, polygon }: ParcelSource): ParcelBounds | null {
  if (!entity.parentEntityId || entity.metadata?.cartographicAreaOnly !== true || polygon.rings.length !== 1) return null;
  const ring = polygon.rings[0];
  if (ring.length !== 4) return null;
  const bounds = boundsOf(ring);
  const { minX, minZ, maxX, maxZ } = bounds;
  return ring.every(([x, z]) => (x === minX || x === maxX) && (z === minZ || z === maxZ)) ? bounds : null;
}

function closeFacingSides(a: ParcelBounds, b: ParcelBounds, nextA: ParcelBounds, nextB: ParcelBounds,
  min: keyof ParcelBounds, max: keyof ParcelBounds, transverseMin: keyof ParcelBounds, transverseMax: keyof ParcelBounds, gap: number) {
  if (Math.abs(a[transverseMin] - b[transverseMin]) > SEAM_EPSILON || Math.abs(a[transverseMax] - b[transverseMax]) > SEAM_EPSILON) return;
  if (Math.abs(b[min] - a[max] - gap) <= SEAM_EPSILON) {
    nextA[max] = nextB[min] = (a[max] + b[min]) / 2;
  } else if (Math.abs(a[min] - b[max] - gap) <= SEAM_EPSILON) {
    nextB[max] = nextA[min] = (b[max] + a[min]) / 2;
  }
}

/** Undo only the documented grid inset between two co-owned, fully facing
 * sides. All comparisons use the original parcels, so extensions never make
 * a new neighbor eligible. Keep the corrected rings local to the decoration. */
function closeCartographicSeams(sources: readonly ParcelSource[]): SourcePolygon[] {
  const rectangles = sources.flatMap((source, index) => {
    const bounds = gridRectangle(source);
    return bounds ? [{ index, entity: source.entity, bounds, expanded: { ...bounds } }] : [];
  });
  for (const [index, a] of rectangles.entries()) {
    for (let next = index + 1; next < rectangles.length; next++) {
      const b = rectangles[next];
      if (a.entity.parentEntityId !== b.entity.parentEntityId || a.entity.projectId !== b.entity.projectId) continue;
      closeFacingSides(a.bounds, b.bounds, a.expanded, b.expanded, 'minX', 'maxX', 'minZ', 'maxZ', OFFICIAL_2026_CARTOGRAPHIC_LOT_GAP.x);
      closeFacingSides(a.bounds, b.bounds, a.expanded, b.expanded, 'minZ', 'maxZ', 'minX', 'maxX', OFFICIAL_2026_CARTOGRAPHIC_LOT_GAP.z);
    }
  }
  const polygons = sources.map(source => source.polygon);
  for (const { index, bounds, expanded } of rectangles) {
    const { minX, minZ, maxX, maxZ } = expanded;
    if (minX === bounds.minX && minZ === bounds.minZ && maxX === bounds.maxX && maxZ === bounds.maxZ) continue;
    const rings: ComponentRings = [[[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]]];
    polygons[index] = { ...polygons[index], rings, area: (maxX - minX) * (maxZ - minZ), edges: edgesOf(rings) };
  }
  return polygons;
}

function pushContour(positions: number[], rings: ComponentRings, members: readonly SourcePolygon[], elevation: number) {
  for (const { start, end } of edgesOf(rings)) {
    const put = (a: Coordinate, b: Coordinate, top: number) => positions.push(a[0], top + CONTOUR_OFFSET, a[1], b[0], top + CONTOUR_OFFSET, b[1]);
    // A union can coalesce collinear parcel edges at different heights. Split
    // that boundary at original endpoints and keep each segment on its lot.
    if (members.every(member => member.elevation === elevation)) {
      put(start, end, elevation);
      continue;
    }
    const dx = end[0] - start[0], dz = end[1] - start[1];
    const length = Math.hypot(dx, dz);
    const spans = members.flatMap(member => member.edges.flatMap(edge => {
      const distance = (point: Coordinate) => ((point[0] - start[0]) * dz - (point[1] - start[1]) * dx) / length;
      if (Math.abs(distance(edge.start)) > 1e-7 || Math.abs(distance(edge.end)) > 1e-7) return [];
      const project = (point: Coordinate) => ((point[0] - start[0]) * dx + (point[1] - start[1]) * dz) / (length * length);
      const a = project(edge.start), b = project(edge.end);
      const from = Math.max(0, Math.min(a, b)), to = Math.min(1, Math.max(a, b));
      return from < to ? [{ from, to, elevation: member.elevation }] : [];
    }));
    const breaks = [...new Set([0, 1, ...spans.flatMap(span => [span.from, span.to])])].sort((a, b) => a - b);
    const point = (t: number): Coordinate => [start[0] + dx * t, start[1] + dz * t];
    for (let index = 1; index < breaks.length; index++) {
      const from = breaks[index - 1], to = breaks[index], middle = (from + to) / 2;
      const owners = spans.filter(span => span.from <= middle && span.to >= middle);
      put(point(from), point(to), owners.length ? Math.max(...owners.map(owner => owner.elevation)) : elevation);
    }
  }
}

/** Identity and scope arrive from the authorized inventory. Geometry only
 * determines which cadastral edges are still exposed and which lots can share a marker. */
export function preparePublicSoldCompanyGeometry(groups: readonly PublicSoldCompanyGroupInput[], entities: readonly MapEntity[], splitDisconnected = false): PublicSoldCompanyGeometry[] {
  if (!groups.length) return [];
  const byId = new Map(entities.map(entity => [entity.id, entity]));
  return groups.flatMap(group => {
    const sources = [...new Set(group.entityIds)].sort().flatMap(id => {
      const entity = byId.get(id);
      const polygon = entity && sourcePolygon(entity);
      return entity && polygon ? [{ entity, polygon }] : [];
    });
    if (!sources.length) return [];
    const polygons = closeCartographicSeams(sources);
    let boundary: ComponentRings[];
    try {
      const [first, ...rest] = polygons.map(polygon => polygon.rings);
      boundary = polygonClipping.union(first, ...rest);
    } catch {
      // Leave the ordinary parcel presentation in place after a clipping failure.
      return [];
    }
    if (!boundary.length) return [];
    const contourPositions: number[] = [];
    const components: PublicSoldCompanyComponent[] = boundary.map(closedRings => {
      const rings = closedRings.map(withoutClosingPoint);
      const members = polygons.filter(polygon => lotPointClearance(polygon.anchor, rings) > 0)
        .sort((a, b) => b.area - a.area);
      const elevation = Math.max(...(members.length ? members : polygons).map(polygon => polygon.elevation));
      pushContour(contourPositions, rings, members, elevation);
      return { rings, members, elevation, area: polygonAreaMapUnits({ coordinates: rings }) };
    }).sort((a, b) => b.area - a.area);
    if (!splitDisconnected || components.length === 1)
      return [{ key: group.key, entityIds: sources.map(source => source.entity.id), components, contourPositions }];
    return components.flatMap(component => {
      const memberPolygons = new Set(component.members);
      const ids = sources.filter((_, index) => memberPolygons.has(polygons[index])).map(({ entity }) => entity.id);
      if (!ids.length) return [];
      const positions: number[] = [];
      pushContour(positions, component.rings, component.members, component.elevation);
      return [{ key: group.key + '/' + ids[0], entityIds: ids, components: [component], contourPositions: positions }];
    });
  });
}

/** Put one confirmation on a real supporting parcel of each connected outline.
 * A grid inset, road or hole can never host a group marker. */
export function groupMarkerAnchor(group: PublicSoldCompanyGeometry, layout: {
  locate(id: string, target?: Coordinate): { point: Coordinate; clearance: number } | null;
}) {
  const bounds = boundsOf(group.components[0].rings[0]);
  const target: Coordinate = [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2];
  let best: { id: string; point: Coordinate; clearance: number } | undefined;
  let distance = Infinity;
  for (const id of group.entityIds) {
    const anchor = layout.locate(id, group.entityIds.length > 1 ? target : undefined);
    if (!anchor) continue;
    const d = Math.hypot(anchor.point[0] - target[0], anchor.point[1] - target[1]);
    if (d < distance) { distance = d; best = { id, ...anchor }; }
  }
  return best;
}
