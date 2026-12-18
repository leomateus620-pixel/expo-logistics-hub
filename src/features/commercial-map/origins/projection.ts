import type { MunicipalityOriginSummary, OriginsFramePreset } from './types';

// Projection constants — MUST stay strictly identical to scripts/brazilCartography generator.
const LNG_0 = -54.0;
const LAT_0 = -24.0;
const SCALE = 24.0;

/** Verified official coordinates of Parque de Exposições Alfredo Leandro Carlson (Santa Rosa/RS). */
export const FENASOJA_PARK_COORDS = {
  lat: -27.84502,
  lng: -54.47892,
  label: 'Parque de Exposições Alfredo Leandro Carlson',
  ibgeCode: '4317202',
} as const;

export interface MapPoint {
  x: number;
  y: number;
}

export interface MapViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clampLat(lat: number): number {
  return Math.max(-60, Math.min(75, lat));
}

function mercatorYDeg(lat: number): number {
  const rad = (clampLat(lat) * Math.PI) / 180;
  return (Math.log(Math.tan(Math.PI / 4 + rad / 2)) * 180) / Math.PI;
}

const Y_0 = mercatorYDeg(LAT_0);

/** Unified conformal Web Mercator projection shared by IBGE polygons, markers, arcs, and road routes. */
export function projectLngLat(lng: number, lat: number): MapPoint {
  return {
    x: (lng - LNG_0) * SCALE,
    y: -(mercatorYDeg(lat) - Y_0) * SCALE,
  };
}

/** Geodesic great-circle distance (Haversine, WGS84 mean radius = 6371.0088 km). */
export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const km = 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
  return Math.round(km * 10) / 10;
}

/**
 * Computes a viewBox from geographic bounds with generous editorial padding,
 * matching the container's aspect ratio so RS and Southern Brazil are never squashed.
 */
export function viewBoxFromGeoBounds(
  bounds: { minLng: number; maxLng: number; minLat: number; maxLat: number },
  aspectRatio: number,
  paddingFactor = 0.14,
): MapViewBox {
  const topLeft = projectLngLat(bounds.minLng, bounds.maxLat);
  const bottomRight = projectLngLat(bounds.maxLng, bounds.minLat);
  const rawW = Math.max(24, bottomRight.x - topLeft.x);
  const rawH = Math.max(24, bottomRight.y - topLeft.y);
  const cx = (topLeft.x + bottomRight.x) / 2;
  const cy = (topLeft.y + bottomRight.y) / 2;

  let width = rawW * (1 + paddingFactor * 2);
  let height = rawH * (1 + paddingFactor * 2);

  const safeAspect = Number.isFinite(aspectRatio) && aspectRatio > 0.25 ? aspectRatio : 1.5;
  if (width / height < safeAspect) {
    width = height * safeAspect;
  } else {
    height = width / safeAspect;
  }

  return {
    x: cx - width / 2,
    y: cy - height / 2,
    width,
    height,
  };
}

export const FRAME_GEO_BOUNDS: Record<Exclude<OriginsFramePreset, 'origens'>, { minLng: number; maxLng: number; minLat: number; maxLat: number }> = {
  // Sul + São Paulo: frames RS, SC, PR, and SP clearly with generous space around RS.
  'sul-sp': { minLng: -58.4, maxLng: -43.8, minLat: -34.1, maxLat: -19.6 },
  // Rio Grande do Sul close-up: resolves Santa Rosa, Santo Cristo, Três de Maio, Santo Ângelo, interior & metro.
  rs: { minLng: -57.9, maxLng: -49.4, minLat: -33.9, maxLat: -26.8 },
  // Brasil inteiro: complete 27 UFs silhouette.
  brasil: { minLng: -74.5, maxLng: -33.8, minLat: -34.3, maxLat: 5.8 },
};

export function computePresetViewBox(
  preset: OriginsFramePreset,
  municipalities: readonly MunicipalityOriginSummary[],
  aspectRatio: number,
): MapViewBox {
  if (preset === 'origens' && municipalities.length > 0) {
    let minLng: number = FENASOJA_PARK_COORDS.lng;
    let maxLng: number = FENASOJA_PARK_COORDS.lng;
    let minLat: number = FENASOJA_PARK_COORDS.lat;
    let maxLat: number = FENASOJA_PARK_COORDS.lat;
    for (const m of municipalities) {
      if (m.lng < minLng) minLng = m.lng;
      if (m.lng > maxLng) maxLng = m.lng;
      if (m.lat < minLat) minLat = m.lat;
      if (m.lat > maxLat) maxLat = m.lat;
    }
    const spanLng = Math.max(1.8, maxLng - minLng);
    const spanLat = Math.max(1.6, maxLat - minLat);
    const cx = (minLng + maxLng) / 2;
    const cy = (minLat + maxLat) / 2;
    return viewBoxFromGeoBounds(
      {
        minLng: cx - spanLng / 2,
        maxLng: cx + spanLng / 2,
        minLat: cy - spanLat / 2,
        maxLat: cy + spanLat / 2,
      },
      aspectRatio,
      0.18,
    );
  }
  const key: Exclude<OriginsFramePreset, 'origens'> = preset === 'origens' ? 'sul-sp' : preset;
  return viewBoxFromGeoBounds(FRAME_GEO_BOUNDS[key], aspectRatio, key === 'brasil' ? 0.08 : 0.1);
}

export function clampViewBox(vb: MapViewBox): MapViewBox {
  const minW = 16;
  const maxW = 4600;
  const aspect = vb.width / Math.max(1, vb.height);
  const width = Math.max(minW, Math.min(maxW, vb.width));
  const height = width / Math.max(0.25, aspect);
  const cx = Math.max(-2600, Math.min(2600, vb.x + vb.width / 2));
  const cy = Math.max(-2200, Math.min(1800, vb.y + vb.height / 2));
  return { x: cx - width / 2, y: cy - height / 2, width, height };
}

/**
 * Stylized geodesic connection curve from an external municipality to the Parque de Exposições.
 * Gentle deterministic bow keeps overlapping corridors readable without pretending to be a highway.
 */
export function buildGeodesicArcPath(origin: MapPoint, target: MapPoint): { d: string; approxLength: number } {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01) {
    return { d: `M${origin.x.toFixed(2)},${origin.y.toFixed(2)}`, approxLength: 0 };
  }
  // Gentle curve perpendicular to the segment, bowing slightly north-west for clean fan convergence.
  const nx = -dy / dist;
  const ny = dx / dist;
  const sign = dx >= 0 ? -1 : 1;
  const curvature = Math.min(dist * 0.16, 46) * sign;
  const cx = (origin.x + target.x) / 2 + nx * curvature;
  const cy = (origin.y + target.y) / 2 + ny * curvature;
  return {
    d: `M${origin.x.toFixed(2)},${origin.y.toFixed(2)} Q${cx.toFixed(2)},${cy.toFixed(2)} ${target.x.toFixed(2)},${target.y.toFixed(2)}`,
    approxLength: dist * 1.06,
  };
}

/** Projects a server-stored road route GeoJSON coordinate array ([lng, lat][]) into an SVG path. */
export function buildRoadRoutePath(coordinates: readonly [number, number][]): { d: string; approxLength: number } {
  if (coordinates.length < 2) return { d: '', approxLength: 0 };
  let length = 0;
  let prev: MapPoint | null = null;
  const segments: string[] = [];
  for (let i = 0; i < coordinates.length; i++) {
    const pt = projectLngLat(coordinates[i][0], coordinates[i][1]);
    if (prev) length += Math.hypot(pt.x - prev.x, pt.y - prev.y);
    segments.push(`${i === 0 ? 'M' : 'L'}${pt.x.toFixed(2)},${pt.y.toFixed(2)}`);
    prev = pt;
  }
  return { d: segments.join(''), approxLength: length };
}

/** Moderate area-proportional marker radius in screen pixels (with strict readable floor). */
export function computeMarkerRadiusPx(cnpjCount: number, isHeadquarters: boolean): number {
  if (isHeadquarters) return 7.6;
  const scaled = 3.2 + Math.sqrt(Math.max(1, cnpjCount)) * 1.55;
  return Math.max(4.4, Math.min(11.5, Number(scaled.toFixed(2))));
}

export interface ProjectedMunicipalityNode {
  municipality: MunicipalityOriginSummary;
  x: number;
  y: number;
  screenX: number;
  screenY: number;
  radiusPx: number;
}

export interface MunicipalityCluster {
  id: string;
  members: ProjectedMunicipalityNode[];
  municipalityCount: number;
  cnpjCount: number;
  x: number;
  y: number;
  screenX: number;
  screenY: number;
  bounds: { minLng: number; maxLng: number; minLat: number; maxLat: number };
}

/**
 * Far-zoom clustering ONLY when zoom is wide (viewBox width > 640 SVG units) and markers overlap in screen px.
 * Headquarters and the currently selected municipality NEVER get swallowed into a cluster.
 * Clusters are explicitly labeled by number of municipalities (never as companies).
 */
export function clusterProjectedMunicipalities(
  nodes: readonly ProjectedMunicipalityNode[],
  viewBoxWidth: number,
  selectedIbgeCode: string | null,
): { singles: ProjectedMunicipalityNode[]; clusters: MunicipalityCluster[] } {
  // At Sul+SP (~680 SVG units) and closer zooms, keep all municipalities individually selectable on the map.
  // Cluster dense neighbors only at far zoom (Brasil / world context >= 900 SVG units).
  if (viewBoxWidth < 900) {
    return { singles: [...nodes], clusters: [] };
  }

  const thresholdPx = viewBoxWidth > 1100 ? 28 : 20;
  const singles: ProjectedMunicipalityNode[] = [];
  const candidates: ProjectedMunicipalityNode[] = [];

  for (const node of nodes) {
    if (node.municipality.isHeadquarters || node.municipality.ibgeCode === selectedIbgeCode) {
      singles.push(node);
    } else {
      candidates.push(node);
    }
  }

  // Greedy screen-space clustering ordered by CNPJ count descending so regional poles anchor clusters.
  candidates.sort((a, b) => b.municipality.cnpjCount - a.municipality.cnpjCount);
  const visited = new Set<string>();
  const clusters: MunicipalityCluster[] = [];

  for (const anchor of candidates) {
    if (visited.has(anchor.municipality.ibgeCode)) continue;
    visited.add(anchor.municipality.ibgeCode);
    const group: ProjectedMunicipalityNode[] = [anchor];

    for (const other of candidates) {
      if (visited.has(other.municipality.ibgeCode)) continue;
      const d = Math.hypot(anchor.screenX - other.screenX, anchor.screenY - other.screenY);
      if (d <= thresholdPx) {
        visited.add(other.municipality.ibgeCode);
        group.push(other);
      }
    }

    if (group.length === 1) {
      singles.push(anchor);
    } else {
      let sumX = 0;
      let sumY = 0;
      let sumSX = 0;
      let sumSY = 0;
      let cnpjTotal = 0;
      let minLng = Infinity;
      let maxLng = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;
      for (const m of group) {
        sumX += m.x;
        sumY += m.y;
        sumSX += m.screenX;
        sumSY += m.screenY;
        cnpjTotal += m.municipality.cnpjCount;
        minLng = Math.min(minLng, m.municipality.lng);
        maxLng = Math.max(maxLng, m.municipality.lng);
        minLat = Math.min(minLat, m.municipality.lat);
        maxLat = Math.max(maxLat, m.municipality.lat);
      }
      clusters.push({
        id: `cluster:${group.map((g) => g.municipality.ibgeCode).sort().join(',')}`,
        members: group,
        municipalityCount: group.length,
        cnpjCount: cnpjTotal,
        x: sumX / group.length,
        y: sumY / group.length,
        screenX: sumSX / group.length,
        screenY: sumSY / group.length,
        bounds: { minLng, maxLng, minLat, maxLat },
      });
    }
  }

  return { singles, clusters };
}

export interface EditorialLabelPlacement {
  ibgeCode: string;
  name: string;
  uf: string;
  cnpjCount: number;
  isHeadquarters: boolean;
  isSelected: boolean;
  screenX: number;
  screenY: number;
  offsetX: number;
  offsetY: number;
  anchor: 'start' | 'end';
}

/**
 * Deterministic collision-free label selector:
 * Always labels Santa Rosa (HQ) and the selected municipality; adds a selective set of relevant
 * poles whose screen-space pill boxes do not collide or obscure the interior.
 */
export function selectEditorialLabels(
  singles: readonly ProjectedMunicipalityNode[],
  selectedIbgeCode: string | null,
  viewportWidth: number,
  viewportHeight: number,
  maxSecondaryLabels = 7,
): EditorialLabelPlacement[] {
  const placed: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const results: EditorialLabelPlacement[] = [];

  const sorted = [...singles].sort((a, b) => {
    const aPriority = a.municipality.ibgeCode === selectedIbgeCode ? 3 : a.municipality.isHeadquarters ? 2 : 1;
    const bPriority = b.municipality.ibgeCode === selectedIbgeCode ? 3 : b.municipality.isHeadquarters ? 2 : 1;
    if (aPriority !== bPriority) return bPriority - aPriority;
    return b.municipality.cnpjCount - a.municipality.cnpjCount;
  });

  const candidateOffsets: ReadonlyArray<{ dx: number; dy: number; anchor: 'start' | 'end' }> = [
    { dx: 12, dy: -10, anchor: 'start' },
    { dx: -12, dy: -10, anchor: 'end' },
    { dx: 12, dy: 18, anchor: 'start' },
    { dx: -12, dy: 18, anchor: 'end' },
  ];

  let secondaryCount = 0;

  for (const node of sorted) {
    const isSelected = node.municipality.ibgeCode === selectedIbgeCode;
    const isHq = node.municipality.isHeadquarters;
    const mustPlace = isSelected || isHq;
    if (!mustPlace && secondaryCount >= maxSecondaryLabels) continue;
    if (
      node.screenX < 18 ||
      node.screenX > viewportWidth - 18 ||
      node.screenY < 18 ||
      node.screenY > viewportHeight - 18
    ) {
      continue;
    }

    const pillW = Math.min(180, Math.max(82, node.municipality.name.length * 6.8 + 44));
    const pillH = 24;

    let chosen: { dx: number; dy: number; anchor: 'start' | 'end'; box: { x1: number; y1: number; x2: number; y2: number } } | null = null;

    for (const opt of candidateOffsets) {
      const x1 = opt.anchor === 'start' ? node.screenX + opt.dx : node.screenX + opt.dx - pillW;
      const x2 = x1 + pillW;
      const y1 = node.screenY + opt.dy - pillH / 2;
      const y2 = y1 + pillH;

      const outOfBounds = x1 < 8 || x2 > viewportWidth - 8 || y1 < 8 || y2 > viewportHeight - 8;
      if (outOfBounds && !mustPlace) continue;

      const overlaps = placed.some(
        (b) => !(x2 + 6 < b.x1 || x1 - 6 > b.x2 || y2 + 5 < b.y1 || y1 - 5 > b.y2),
      );
      if (!overlaps) {
        chosen = { ...opt, box: { x1, y1, x2, y2 } };
        break;
      }
    }

    if (!chosen && mustPlace) {
      const fallback = candidateOffsets[0];
      const x1 = node.screenX + fallback.dx;
      const y1 = node.screenY + fallback.dy - pillH / 2;
      chosen = { ...fallback, box: { x1, y1, x2: x1 + pillW, y2: y1 + pillH } };
    }

    if (chosen) {
      placed.push(chosen.box);
      if (!mustPlace) secondaryCount += 1;
      results.push({
        ibgeCode: node.municipality.ibgeCode,
        name: node.municipality.name,
        uf: node.municipality.uf,
        cnpjCount: node.municipality.cnpjCount,
        isHeadquarters: isHq,
        isSelected,
        screenX: node.screenX,
        screenY: node.screenY,
        offsetX: chosen.dx,
        offsetY: chosen.dy,
        anchor: chosen.anchor,
      });
    }
  }

  return results;
}
