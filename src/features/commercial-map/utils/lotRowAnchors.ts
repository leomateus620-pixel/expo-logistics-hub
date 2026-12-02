import type { Coordinate } from '../types';
import { OFFICIAL_2026_CARTOGRAPHIC_LOT_GAP } from '../data/officialExterior2026';
import { lotPointClearance, safeLotAnchor } from './soldLotPresentation';

export interface RowParcel {
  id: string;
  block: string;
  rings: Coordinate[][];
  gridParent?: string;
}
export interface RowAnchor {
  point: Coordinate;
  clearance: number;
}
const dot = (a: Coordinate, b: Coordinate) => a[0] * b[0] + a[1] * b[1];
const extent = (points: Coordinate[], axis: Coordinate) => {
  let min = Infinity, max = -Infinity;
  for (const p of points) { const t = dot(p, axis); min = Math.min(min, t); max = Math.max(max, t); }
  return { min, max, middle: (min + max) / 2 };
};
const median = (values: number[]) => {
  values.sort((a, b) => a - b);
  return (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
};
const perp = ([x, z]: Coordinate): Coordinate => [-z, x];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function parcel(source: RowParcel) {
  const ring = source.rings[0];
  if (!ring?.length || !ring.every(p => p.every(Number.isFinite))) return [];
  const x = extent(ring, [1, 0]), z = extent(ring, [0, 1]);
  const center: Coordinate = [x.middle, z.middle];
  const edges = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    if (length < 1e-5) return [];
    const tangent: Coordinate = [dx / length, dz / length];
    return [{ a, b, length, tangent, normal: perp(tangent) }];
  });
  return [{ ...source, ring, x, z, center, edges }];
}
type Parcel = ReturnType<typeof parcel>[number];
type Join = { a: Parcel; b: Parcel; axis: Coordinate; overlap: number; drift: number };
const CAD_PRECISION = .002;

function sharedSide(a: Parcel, b: Parcel): Join | undefined {
  // Only the official grid inset can bridge a nonzero gap. A street, a corner
  // or proximity between centroids does not establish adjacency.
  const grid = a.gridParent && a.gridParent === b.gridParent;
  const gap = grid ? Math.max(OFFICIAL_2026_CARTOGRAPHIC_LOT_GAP.x, OFFICIAL_2026_CARTOGRAPHIC_LOT_GAP.z) : 0;
  if (a.x.max + gap + CAD_PRECISION < b.x.min || b.x.max + gap + CAD_PRECISION < a.x.min ||
      a.z.max + gap + CAD_PRECISION < b.z.min || b.z.max + gap + CAD_PRECISION < a.z.min) return;
  let best: Join | undefined;
  for (const first of a.edges) {
    const { normal, tangent } = first;
    const boundary = dot(first.a, normal);
    if ((dot(a.center, normal) - boundary) * (dot(b.center, normal) - boundary) >= 0) continue;
    const ar = extent(a.ring, tangent), br = extent(b.ring, tangent);
    const depth = Math.min(ar.max - ar.min, br.max - br.min);
    const drift = Math.abs(ar.middle - br.middle) / depth;
    if (drift > .6) continue;
    for (const second of b.edges) {
      if (Math.abs(dot(tangent, second.tangent)) < .998) continue;
      const distance = Math.max(Math.abs(dot(second.a, normal) - boundary), Math.abs(dot(second.b, normal) - boundary));
      const expected = Math.abs(normal[0]) > .999 ? OFFICIAL_2026_CARTOGRAPHIC_LOT_GAP.x :
        Math.abs(normal[1]) > .999 ? OFFICIAL_2026_CARTOGRAPHIC_LOT_GAP.z : 0;
      if (distance > CAD_PRECISION && !(grid && Math.abs(distance - expected) < CAD_PRECISION)) continue;
      const left = extent([first.a, first.b], tangent), right = extent([second.a, second.b], tangent);
      const overlap = Math.min(left.max, right.max) - Math.max(left.min, right.min);
      if (overlap < depth * .30 || (best && best.overlap >= overlap)) continue;
      const sign = Math.abs(normal[0]) >= Math.abs(normal[1]) ? Math.sign(normal[0]) : Math.sign(normal[1]);
      best = { a, b, axis: [normal[0] * sign, normal[1] * sign], overlap, drift };
    }
  }
  return best;
}

function contiguousRows(parcels: Parcel[]) {
  const joins: Join[] = [];
  for (const [i, a] of parcels.entries()) for (let j = i + 1; j < parcels.length; j++) {
    const join = sharedSide(a, parcels[j]);
    if (join) joins.push(join);
  }
  const directions: Coordinate[] = [];
  for (const { axis } of joins) if (!directions.some(dir => Math.abs(dot(axis, dir)) > .98)) directions.push(axis);
  const rows: { members: Parcel[]; axis: Coordinate; weight: number }[] = [];
  for (const dir of directions) {
    // At a T-junction keep mutual neighbours on either side. This prevents a
    // double-depth parcel from stitching together two parallel rows.
    const sides = new Map<Parcel, Map<number, Join>>();
    const score = (j: Join) => j.overlap / (1 + j.drift * 4);
    for (const link of joins.filter(j => Math.abs(dot(j.axis, dir)) > .97)) {
      for (const [p, q] of [[link.a, link.b], [link.b, link.a]]) {
        const side = Math.sign(dot(q.center, dir) - dot(p.center, dir));
        const links = sides.get(p) ?? new Map<number, Join>();
        const other = links.get(side);
        if (!other || score(link) > score(other)) links.set(side, link);
        sides.set(p, links);
      }
    }
    const visited = new Set<Parcel>();
    for (const p of sides.keys()) {
      if (visited.has(p)) continue;
      const members = [p], links = new Set<Join>(); visited.add(p);
      for (const member of members) for (const join of sides.get(member)!.values()) {
        const next = member === join.a ? join.b : join.a;
        if (![...sides.get(next)!.values()].includes(join)) continue;
        links.add(join);
        if (!visited.has(next)) { visited.add(next); members.push(next); }
      }
      if (!links.size) continue;
      let dx = 0, dz = 0, weight = 0;
      for (const j of links) {
        const w = j.overlap * Math.sign(dot(j.axis, dir));
        dx += w * j.axis[0]; dz += w * j.axis[1]; weight += score(j);
      }
      const length = Math.hypot(dx, dz);
      rows.push({ members, axis: [dx / length, dz / length], weight });
    }
  }
  return rows.sort((a, b) => b.members.length - a.members.length || b.weight - a.weight);
}

/** Intersect an entire row line with the real polygon, holes and obstructions.
 * A group target may approach a shared side but stays inside an original lot. */
function anchorOnLine(p: RowParcel, axis: Coordinate, offset: number, desired?: Coordinate, obstacles: Coordinate[][] = []): RowAnchor | null {
  const normal = perp(axis), intersections: number[] = [];
  for (const ring of [...p.rings, ...obstacles]) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const an = dot(a, normal), bn = dot(b, normal);
    if ((an <= offset) === (bn <= offset)) continue;
    const t = (offset - an) / (bn - an);
    intersections.push(dot(a, axis) + t * (dot(b, axis) - dot(a, axis)));
  }
  intersections.sort((a, b) => a - b);
  let best: RowAnchor | null = null, bestScore = -Infinity;
  for (let i = 1; i < intersections.length; i++) {
    const lo = intersections[i - 1], hi = intersections[i], width = hi - lo;
    if (width <= 1e-6) continue;
    const along = desired ? clamp(dot(desired, axis), lo + width * .24, hi - width * .24) : (lo + hi) / 2;
    const point: Coordinate = [along * axis[0] + offset * normal[0], along * axis[1] + offset * normal[1]];
    const clearance = lotPointClearance(point, p.rings, obstacles);
    const score = desired ? -Math.hypot(point[0] - desired[0], point[1] - desired[1]) : clearance;
    if (clearance > 1e-6 && score > bestScore) { best = { point, clearance }; bestScore = score; }
  }
  return best;
}

export function buildLotRowLayout(sources: readonly RowParcel[], obstacles: readonly Coordinate[][] = []) {
  const byId = new Map<string, { parcel: Parcel; axis: Coordinate; offset: number; obstacles: Coordinate[][] }>();
  const blocks = new Map<string, Parcel[]>();
  for (const p of sources.flatMap(parcel).sort((a, b) => a.id.localeCompare(b.id, 'en'))) {
    const members = blocks.get(p.block) ?? []; members.push(p); blocks.set(p.block, members);
  }
  const bounds = obstacles.filter(r => r.length >= 3).map(ring => ({ ring, x: extent(ring, [1, 0]), z: extent(ring, [0, 1]) }));
  const add = (p: Parcel, axis: Coordinate, offset: number) => {
    const nearby = bounds.filter(o => o.x.max > p.x.min && o.x.min < p.x.max && o.z.max > p.z.min && o.z.min < p.z.max);
    byId.set(p.id, { parcel: p, axis, offset, obstacles: nearby.map(o => o.ring) });
  };
  for (const members of blocks.values()) {
    for (const row of contiguousRows(members)) {
      // A short crossing chain must not replace a settled longer row.
      if (row.members.some(p => byId.has(p.id))) continue;
      const spans = row.members.map(p => extent(p.ring, perp(row.axis)));
      const low = Math.max(...spans.map(s => s.min + (s.max - s.min) * .16));
      const high = Math.min(...spans.map(s => s.max - (s.max - s.min) * .16));
      const middle = median(spans.map(s => s.middle));
      const offset = low <= high ? clamp(middle, low, high) : middle;
      row.members.forEach(p => add(p, row.axis, offset));
    }
    for (const p of members) if (!byId.has(p.id)) add(p, [1, 0], p.z.middle);
  }
  function locate(id: string, desired?: Coordinate): RowAnchor | null {
    const row = byId.get(id);
    if (!row) return null;
    const { parcel: p, axis, offset, obstacles: nearby } = row;
    const onAxis = anchorOnLine(p, axis, offset, desired, nearby);
    if (onAxis) return onAxis;
    // At a concavity or obstruction, the nearest valid parallel slice wins.
    // Projected vertices delimit every interval where the polygon can change.
    const cuts = [...new Set([...p.rings, ...nearby].flatMap(r => r.map(v => dot(v, perp(axis)))))].sort((a, b) => a - b);
    const slices = cuts.slice(1).map((hi, i) => clamp(offset, cuts[i] + (hi - cuts[i]) * .12, hi - (hi - cuts[i]) * .12))
      .sort((a, b) => Math.abs(a - offset) - Math.abs(b - offset));
    for (const slice of slices) { const point = anchorOnLine(p, axis, slice, desired, nearby); if (point) return point; }
    return safeLotAnchor(p.rings, nearby);
  }
  return { locate };
}
