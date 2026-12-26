import { PAVILION_COURT_ELEVATION } from '../constants';
import { Euler, Quaternion, Vector3 } from 'three';
import { resolvePavilionArchitecture2026, type PavilionArchitectureProfile } from '../data/pavilionArchitecture2026';
import type { CommercialPavilionLayout } from './commercialPavilions';
import { createAgroindustryElevation, marketSignPose } from './agroindustryElevation';
import { createPavilion5ArchitectureLayout, pavilion5ExteriorSection, pavilion5IdentityPose } from './pavilion5Architecture';

export type PavilionArchitectureMaterial = 'wall' | 'trim' | 'roof' | 'dark' | 'glass' | 'green' | 'white' | 'platform' | 'metal' | 'accent' | 'brick' | 'cladding';
export type ArchitecturePoint = [number, number, number];
export interface PavilionArchitectureInstance {
  position: ArchitecturePoint;
  scale: ArchitecturePoint;
  rotation?: ArchitecturePoint;
}
export interface PavilionArchitectureTriangle {
  material: PavilionArchitectureMaterial;
  vertices: ArchitecturePoint[];
}
export interface PavilionArchitectureLayout {
  profile: PavilionArchitectureProfile;
  batches: Partial<Record<PavilionArchitectureMaterial, PavilionArchitectureInstance[]>>;
  triangles: PavilionArchitectureTriangle[];
  ventilators?: PavilionArchitectureInstance[];
  /** Same datum as the official floor; exterior reconstruction never lifts modules. */
  floorY: number;
  frontZ: number;
  eaveY: number;
  ridgeY: number;
  canopyFrontZ: number | null;
  facadeOpenings: readonly PavilionArchitectureOpening[];
  boxCount: number;
}
export interface PavilionArchitectureOpening { x: number; y: number; width: number; height: number; kind: 'gate' | 'window' }
type ElevationOpening = PavilionArchitectureOpening;
const X_AXIS = new Vector3(1, 0, 0);
const CANOPY_STEEL_RATIO = .18;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Shared edge height used by the single-owner connected-complex flashing. */
export function pavilionArchitectureEaveY(layout: CommercialPavilionLayout): number {
  const height = pavilionArchitectureHeight(layout);
  if (layout.publicIdentifier === 'B1') return height * 0.96;
  if (layout.publicIdentifier === 'B3') return height * .81;
  if (layout.publicIdentifier === 'B10') return height * .803;
  if (layout.publicIdentifier === 'B4') return height * .746;
  if (layout.publicIdentifier === 'B5') return height * .76;
  if (layout.publicIdentifier === 'B6') return height * .871;
  if (layout.publicIdentifier === 'B8') return pavilion5ExteriorSection(layout, height).eaveY;
  return height * 0.79;
}

/** Replaces the inherited sqrt(area) height only in the photographed exterior. */
export function pavilionArchitectureHeight(layout: CommercialPavilionLayout): number {
  const profile = resolvePavilionArchitecture2026(layout.publicIdentifier);
  return profile ? layout.exterior.shell.width * profile.facadeHeightToWidth : layout.height;
}

/**
 * The cadastral front-to-Argentina clearance is ~.24 map units for P8/13/3.
 * Keep projections and canopy feet inside that clearance, without moving roads.
 */
export function pavilionArchitectureCanopyProjection(layout: CommercialPavilionLayout): number {
  const height = pavilionArchitectureHeight(layout);
  const estimated = Math.min(height * 0.36, layout.exterior.shell.depth * 0.19);
  return layout.publicIdentifier === 'B3' ? estimated : Math.min(0.19, estimated);
}

/** F07, F08 and F11. The porch ridge sits to the right of the hall's.
 * Keep these estimates separate from the cadastral opening and the depth
 * limit towards Rua Argentina. The sign brackets follow the lower chord. */
function entranceTruss(id: 'B4' | 'B5', width: number, height: number) {
  const eave = height * (id === 'B4' ? .55 : .593);
  const span = width * (id === 'B4' ? .83 : .88);
  return {
    // Both terminate against the right frame. Even the outermost
    // base plate and knee brace must stay clear of the left gate.
    axis: width * .49 - span / 2, span,
    eave, ridge: eave + height * .14, chord: eave - height * .043,
  };
}

export interface PavilionArchitectureSignPose {
  width: number;
  height: number;
  position: ArchitecturePoint;
  rotation: ArchitecturePoint;
  /** Back of the two mounting brackets terminates on this architectural face. */
  supportSurfaceZ: number;
  supportDepth: number;
  supportAnchorY: number;
  mounting: 'wall-frame' | 'eave-fascia' | 'canopy-truss' | 'folded-fascia';
}

/**
 * Physical signs sit on the outward face of their support. Placing a sign at
 * the wall datum behind an overhang lets the fascia/columns cut its lettering
 * from normal oblique viewpoints, even when the front elevation looks clear.
 */
export function pavilionArchitectureSignPose(layout: CommercialPavilionLayout): PavilionArchitectureSignPose {
  const width = layout.exterior.shell.width, depth = layout.exterior.shell.depth;
  const h = pavilionArchitectureHeight(layout), front = layout.exterior.shell.frontZ;
  if (layout.publicIdentifier === 'B8') return pavilion5IdentityPose(layout, h);
  if (layout.publicIdentifier === 'B10') return marketSignPose(layout, h);
  const thickness = clamp(Math.min(width, depth) * 0.018, 0.045, 0.095);
  const frame = clamp(Math.min(width, depth) * 0.028, 0.055, 0.15);
  const canopyFront = front + pavilionArchitectureCanopyProjection(layout);
  let x = 0.17 * width, y = h * 0.70, height = h * 0.10;
  let supportSurfaceZ = front;
  let mounting: PavilionArchitectureSignPose['mounting'] = 'wall-frame';
  let angle = 0;
  if (layout.publicIdentifier === 'B3') {
    x = width * 0.22; y = pavilionArchitectureEaveY(layout) - h * 0.04;
    height = h * 0.11; supportSurfaceZ = canopyFront + frame * 0.4; mounting = 'eave-fascia';
  } else if (layout.publicIdentifier === 'B4' || layout.publicIdentifier === 'B5') {
    const canopy = entranceTruss(layout.publicIdentifier, width, h);
    x = canopy.axis; height = h * .11; y = canopy.chord + height / 2;
    supportSurfaceZ = canopyFront + frame * CANOPY_STEEL_RATIO / 2; mounting = 'canopy-truss';
  } else if (layout.publicIdentifier === 'B6') {
    // Inside one fold, clear of both support posts and the adjacent fold joint.
    x = width * 0.235; y = h * 0.84; height = h * 0.105;
    angle = Math.atan2(h * 0.04, width * 0.17);
    supportSurfaceZ = canopyFront + thickness / 2; mounting = 'folded-fascia';
  }
  const supportDepth = height * 0.30 + (mounting === 'wall-frame' ? thickness * 1.325 : 0);
  // On an open truss the brackets fasten to its real lower chord, rather
  // than terminating in the empty triangular space behind the lettering.
  const supportAnchorY = mounting === 'canopy-truss' ? -height * .5 : 0;
  return { width: height * 4, height, position: [x, y, supportSurfaceZ + supportDepth], rotation: [0, 0, angle],
    supportSurfaceZ, supportDepth, supportAnchorY, mounting };
}

/**
 * Static photo-derived presentation geometry, in the existing local coordinate
 * system. The projected accesses remain authoritative in B10. No commercial
 * geometry or selection identifier is rewritten.
 */
export function createPavilionArchitectureLayout(layout: CommercialPavilionLayout, detail = true, foundationDepth = 0): PavilionArchitectureLayout | null {
  const profile = resolvePavilionArchitecture2026(layout.publicIdentifier);
  if (!profile) return null;
  const h = pavilionArchitectureHeight(layout);
  if (profile.id === 'B8') return createPavilion5ArchitectureLayout(layout, profile, h, detail, foundationDepth);
  const batches: PavilionArchitectureLayout['batches'] = {};
  const triangles: PavilionArchitectureTriangle[] = [];
  const ventilators: PavilionArchitectureInstance[] = [];
  const { shell, slab } = layout.exterior;
  const w = shell.width, d = shell.depth;
  const base = slab.height;
  const front = shell.frontZ;
  const thickness = clamp(Math.min(w, d) * 0.018, 0.045, 0.095);
  const frame = clamp(Math.min(w, d) * 0.028, 0.055, 0.15);
  const box = (material: PavilionArchitectureMaterial, position: ArchitecturePoint, scale: ArchitecturePoint, rotation?: ArchitecturePoint) => {
    if (scale.some(value => !Number.isFinite(value) || value <= 0)) return;
    (batches[material] ??= []).push({ position, scale, ...(rotation ? { rotation } : {}) });
  };
  const beam = (material: PavilionArchitectureMaterial, from: ArchitecturePoint, to: ArchitecturePoint, size = frame * 0.34) => {
    const delta = new Vector3(...to).sub(new Vector3(...from));
    const length = delta.length();
    if (length < 0.0001) return;
    const rotation = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(X_AXIS, delta.normalize()));
    box(material, from.map((value, i) => (value + to[i]) / 2) as ArchitecturePoint,
      [length, size, size], [rotation.x, rotation.y, rotation.z]);
  };
  // Keep the downslope direction on the local X axis of every roof box.
  // Ultra reads those same transforms for its rake, gutters and downpipes.
  const gable = (centerX: number, span: number, eave: number, ridge: number, depth: number, centerZ = 0, fill = false, offset = 0) => {
    const rise = ridge - eave, half = span / 2, ridgeX = centerX + offset;
    for (const side of [-1, 1]) {
      const run = half - side * offset;
      box('roof', [ridgeX + side * run / 2, eave + rise / 2, centerZ],
        [Math.hypot(run, rise), h * .015, depth], [0, 0, -side * Math.atan2(rise, run)]);
    }
    const cap = profile.id === 'B6' ? frame * .236 : frame * .52;
    box('metal', [ridgeX, ridge + h * .008, centerZ], [cap, h * .018, depth]);
    if (!fill) return;
    for (const side of [-1, 1]) {
      const z = side * (depth / 2 - thickness * .45);
      triangles.push({ material: 'cladding', vertices: [
        [centerX - side * half, eave, z], [centerX + side * half, eave, z], [ridgeX, ridge, z],
      ] });
      const face = z + side * thickness;
      const gauge = frame * (profile.id === 'B6' ? .27 : .61);
      beam('trim', [centerX - half, eave, face], [ridgeX, ridge, face], gauge);
      beam('trim', [ridgeX, ridge, face], [centerX + half, eave, face], gauge);
    }
  };
  const longitudinalGable = (eave: number, ridge: number) => {
    const rise = ridge - eave;
    const overhang = Math.min((layout.width - w) / 2, .09);
    const length = w + 2 * overhang;
    for (const side of [-1, 1]) {
      box('roof', [0, eave + rise / 2, side * d / 4], [Math.hypot(front, rise), h * .014, length],
        [side * Math.atan2(rise, front), -Math.PI / 2, 0]);
      const x = side * (w / 2 - thickness * .3);
      triangles.push({ material: 'wall', vertices: [
        [x, eave, side * front], [x, eave, -side * front], [x, ridge, 0],
      ] });
      for (const end of [-1, 1]) {
        const edge = side * length / 2;
        beam('metal', [edge, eave, end * front], [edge, ridge, 0], frame * .25);
      }
    }
    box('metal', [0, ridge + h * .007, 0], [length, h * .014, frame * .55]);
  };
  const vent = (x: number, y: number, z: number, height: number, diameter: number) => {
    ventilators.push({ position: [x, y, z], scale: [diameter, height, diameter] });
  };
  const eave = pavilionArchitectureEaveY(layout);
  if (profile.id === 'B10') {
    longitudinalGable(eave, h);
    return createAgroindustryElevation(layout, profile, eave, h, detail, batches, triangles);
  }
  const gateHeightBasis = (h - base) * 0.99;
  const openings: ElevationOpening[] = profile.gates.map(gate => ({
    x: gate.x * w, y: base + gate.height * gateHeightBasis / 2,
    width: gate.width * w, height: gate.height * gateHeightBasis, kind: 'gate',
  }));
  const window = (x: number, width: number, bottom: number, height: number) => {
    openings.push({ x: x * w, y: base + (bottom + height / 2) * (h - base), width: width * w, height: height * (h - base), kind: 'window' });
  };
  let ridge = h * .99;
  if (profile.id === 'B1') ridge = h * .985;
  if (profile.id === 'B3') {
    ridge = h;
    for (const x of [-0.42, -0.285, -0.15, -0.015, 0.09, 0.40]) window(x, x === 0.09 ? 0.06 : 0.106, 0.39, 0.28);
  }
  if (profile.id === 'B4') for (let i = 0; i < 6; i++) window((i - 2.5) * .151, .14, .52, .121);
  if (profile.id === 'B6') {
    ridge = h * .967;
    window(-0.365, 0.22, 0.23, 0.40);
    window(-0.155, 0.15, 0.25, 0.36);
    window(0.435, 0.09, 0.28, 0.31);
  }

  /** Fill the wall around true visual recesses; never place a full wall behind glass. */
  const elevation = (span: number, top: number, holes: ElevationOpening[], transform: (x: number, y: number) => ArchitecturePoint,
    sideWall = false, materialAt: (x: number) => PavilionArchitectureMaterial = () => 'wall') => {
    const xs = [...new Set([-span / 2, span / 2, ...holes.flatMap(hole => [hole.x - hole.width / 2, hole.x + hole.width / 2])])]
      .filter(x => x >= -span / 2 && x <= span / 2).sort((a, b) => a - b);
    const ys = [...new Set([base, top, ...holes.flatMap(hole => [hole.y - hole.height / 2, hole.y + hole.height / 2])])]
      .filter(y => y >= base && y <= top).sort((a, b) => a - b);
    for (let xi = 0; xi < xs.length - 1; xi++) for (let yi = 0; yi < ys.length - 1; yi++) {
      const x = (xs[xi] + xs[xi + 1]) / 2, y = (ys[yi] + ys[yi + 1]) / 2;
      if (holes.some(hole => Math.abs(x - hole.x) < hole.width / 2 && Math.abs(y - hole.y) < hole.height / 2)) continue;
      box(materialAt(x), transform(x, y), sideWall
        ? [thickness, ys[yi + 1] - ys[yi], xs[xi + 1] - xs[xi]]
        : [xs[xi + 1] - xs[xi], ys[yi + 1] - ys[yi], thickness]);
    }
  };
  // The same pale painted masonry returns around both ends of P8/P13.
  // One finish per shell avoids a second draw for unmarked side walls.
  const masonry = profile.id === 'B3' || profile.id === 'B4' || profile.id === 'B5' ? 'brick' : 'wall';
  const facadeMaterial = (x: number): PavilionArchitectureMaterial => {
    if (profile.id === 'B3') return Math.abs(x / w - 0.22) < 0.125 ? 'wall' : 'brick';
    return masonry;
  };
  elevation(w, eave, openings, (x, y) => [x, y, front - thickness / 2], false, facadeMaterial);
  // Unphotographed elevations deliberately remain restrained. B1 alone has a
  // documented long-side high-window rhythm; do not mirror the front four times.
  const sideWindows: ElevationOpening[] = profile.id === 'B1'
    ? Array.from({ length: 9 }, (_, index) => ({
        x: -d / 2 + d * (index + 0.5) / 9, y: h * 0.73,
        width: d * 0.074, height: h * 0.14, kind: 'window' as const,
      })) : [];
  for (const side of [-1, 1]) {
    const documentedWindows = side < 0 ? sideWindows : [];
    elevation(d, eave, documentedWindows, (z, y) => [side * (w / 2 - thickness / 2), y, z], true,
      () => masonry);
    for (const opening of documentedWindows) {
      const x = side * (w / 2 - thickness * 0.5);
      box('glass', [x, opening.y, opening.x], [thickness * 0.34, opening.height, opening.width]);
      if (detail) {
        for (const y of [opening.y - opening.height / 2, opening.y + opening.height / 2]) box('metal',
          [side * w / 2, y, opening.x], [thickness * 0.6, frame * 0.22, opening.width]);
        for (const z of [opening.x - opening.width / 2, opening.x, opening.x + opening.width / 2]) box('metal',
          [side * w / 2, opening.y, z], [thickness * 0.6, opening.height, frame * 0.22]);
      }
    }
    // Surface-mounted perimeter structure remains outside the commercial clear envelope.
    const bayCount = profile.id === 'B1' ? 9 : Math.max(3, Math.min(7, Math.round(d / Math.max(0.5, w * 0.16))));
    for (let i = 0; i <= bayCount; i++) {
      const z = -d / 2 + d * i / bayCount;
      box('trim', [side * (w / 2 - frame * 0.15), (base + eave) / 2, z], [frame * 0.7, eave - base, frame * 0.75]);
    }
    box('trim', [side * (w / 2 - frame * 0.12), base + h * 0.055, 0], [frame * 0.78, h * 0.11, d]);
  }
  box(masonry, [0, (base + eave) / 2, -d / 2 + thickness / 2], [w - thickness * 2, eave - base, thickness]);
  // The slab is an internal floor, flush with walls, not an enlarged display plinth.
  const floorW = w - thickness, floorD = d - thickness;
  box('platform', [0, slab.centerY, 0], [floorW, slab.height, floorD]);
  if (profile.id === 'B3' || profile.id === 'B4' || profile.id === 'B5') {
    // All three face local +Z (world -Z). The courtyard stops exactly at
    // the cadastral outline. Fill the inset up to the slab in this same
    // platform batch, independently of the number of canopy footings.
    const nose = layout.depth / 2;
    const end = floorD / 2;
    const top = PAVILION_COURT_ELEVATION;
    box('platform', [0, top / 2, (nose + end) / 2], [layout.width, top, nose - end]);
    for (const side of [-1, 1]) {
      // West of P12 the court continues to Benvenuto. The other returns
      // end one map unit from Argentina, as in the former Ultra detail.
      const back = side > 0 && profile.id === 'B3' ? -end : Math.max(-end, nose - 1);
      box('platform', [side * (layout.width + floorW) / 4, top / 2, (end + back) / 2],
        [(layout.width - floorW) / 2, top, end - back]);
    }
  }

  for (const opening of openings) {
    const isWindow = opening.kind === 'window';
    const material = isWindow ? 'glass' : 'dark';
    box(material, [opening.x, opening.y, front - thickness * 0.68], [opening.width, opening.height, thickness * 0.45]);
    const stile = isWindow ? frame * 0.24 : frame * 0.40;
    for (const x of [opening.x - opening.width / 2, opening.x + opening.width / 2]) box(isWindow && profile.id === 'B3' ? 'metal' : 'trim',
      [x, opening.y, front + thickness * 0.12], [stile, opening.height + stile, thickness * 0.8]);
    for (const y of [opening.y - opening.height / 2, opening.y + opening.height / 2]) box(isWindow && profile.id === 'B3' ? 'metal' : 'trim',
      [opening.x, y, front + thickness * 0.12], [opening.width, stile, thickness * 0.8]);
    if (isWindow) {
      const columns = profile.id === 'B6' ? 6 : 4;
      // Coarse mullions are kept at reduced quality because they identify these facades.
      for (let i = 1; i < columns; i++) box(profile.id === 'B3' ? 'metal' : 'trim',
        [opening.x - opening.width / 2 + opening.width * i / columns, opening.y, front + thickness * 0.15],
        [stile * 0.55, opening.height, thickness * 0.5]);
      const rows = profile.id === 'B6' ? 3 : 2;
      for (let i = 1; i < rows; i++) box(profile.id === 'B3' ? 'metal' : 'trim',
        [opening.x, opening.y - opening.height / 2 + opening.height * i / rows, front + thickness * 0.15],
        [opening.width, stile * 0.55, thickness * 0.5]);
      if (detail) box('metal', [opening.x, opening.y - opening.height / 2 - stile * 0.75, front + thickness * 0.45],
        [opening.width + stile, stile * 0.75, thickness * 1.4]);
    } else {
      box('dark', [opening.x, opening.y, front - thickness * 0.1], [frame * 0.22, opening.height, thickness * 0.36]);
      box('dark', [opening.x, opening.y + opening.height * 0.16, front - thickness * 0.09], [opening.width, frame * 0.14, thickness * 0.34]);
      if (detail) for (let i = 1; i < 9; i++) box('dark',
        [opening.x - opening.width / 2 + opening.width * i / 9, opening.y, front - thickness * 0.06],
        [frame * 0.07, opening.height, thickness * 0.2]);
    }
  }

  let canopyFront: number | null = null;
  if (profile.id === 'B1') {
    const top = h * 1.03;
    // Photographed rectangular frame hides the uncertain roof completely at the front.
    box('wall', [0, (eave + top) / 2, front - thickness / 2], [w, top - eave, thickness]);
    for (const x of [-0.49, -0.315, -0.065, 0.06, 0.28, 0.49]) box('trim', [w * x, (base + top) / 2, front + thickness * 0.42], [frame, top - base, thickness * 1.5]);
    for (const ratio of [0.52, 0.87, 1.02]) box('trim', [0, h * ratio, front + thickness * 0.50], [w, frame * 1.10, thickness * 1.65]);
    beam('trim', [-w / 2, h * 0.85, front + thickness * 0.52], [w * 0.06, h * 0.76, front + thickness * 0.52], frame * 0.8);
    box('trim', [0, h * 0.51, front + thickness], [w, frame * 0.65, thickness * 2.8]);
    // Low concealed roof, no invented triangular front or doorway awnings.
    gable(0, w, eave, ridge, d, 0, false);
    for (const side of [-1, 1]) box('trim', [side * w / 2, h * 0.98, 0], [thickness, h * 0.14, d]);
  } else if (profile.id === 'B3') {
    // DJI_0027 shows the end gable looking towards P8. A continuous
    // longitudinal ridge replaces all four assumed northlights.
    longitudinalGable(eave, ridge);
    for (const side of [-1, 1]) {
      box('accent', [side * (w / 2 + .002), h * .755, 0], [.008, h * .06, d]);
      box('wall', [side * w / 2, eave - h * .023, 0], [thickness * .3, h * .114, d * .18]);
      box('metal', [0, eave - h * .011, side * front], [w, h * .022, frame * .44]);
    }
    const projection = pavilionArchitectureCanopyProjection(layout);
    canopyFront = front + projection;
    const canopyY = eave;
    const fall = h * .025;
    box('roof', [0, canopyY - fall / 2, front + projection / 2],
      [w + thickness * 2, h * .022, Math.hypot(projection, fall)], [Math.atan2(fall, projection), 0, 0]);
    box('trim', [0, canopyY - h * 0.055, canopyFront], [w, h * 0.09, frame * 0.8]);
    box('accent', [0, h * 0.755, front + thickness * 0.1], [w, h * 0.06, thickness * 0.9]);
    for (const x of [-0.49, -0.345, -0.21, -0.075, 0.06, 0.345, 0.49]) {
      box('trim', [x * w, (base + eave) / 2, front + thickness * 0.4], [frame, eave - base, thickness * 1.5]);
      beam('trim', [x * w, canopyY - h * 0.10, front], [x * w, canopyY - h * 0.025, canopyFront], frame * 0.45);
      if (detail) beam('trim', [x * w, h * 0.68, front], [x * w, canopyY - h * 0.025, canopyFront - projection * 0.18], frame * 0.32);
    }
  } else if (profile.id === 'B4' || profile.id === 'B5') {
    // DJI_0712 and DJI_0010 show the ridge of 13 left of centre and
    // the canopy peak to its right. Their axes must stay independent.
    const offset = profile.id === 'B5' ? -.075 : 0;
    gable(0, w, eave, ridge, d, 0, true, w * offset);
    const topAt = (x: number) =>
      ridge - Math.abs(x - offset) / (.5 - Math.sign(x - offset) * offset) * (ridge - eave);
    if (profile.id === 'B4') {
      for (const x of [-.167, .167]) {
        const top = topAt(x);
        box('trim', [x * w, (eave + top) / 2, front + thickness * .8], [frame * .37, top - eave, thickness * .6]);
      }
      // All seven units are visible in DJI_0027, on staggered seats.
      for (let i = 0; i < 7; i++) {
        const x = (i % 2 ? .029 : -.029);
        vent(w * x, topAt(x) - .012, d * (.44 - i * .145), .139, .088);
      }
    } else {
      const low = h * .679;
      for (const x of [-.42, -.26, -.13, .044, .21, .365]) {
        const high = Math.min(topAt(x - .026), topAt(x + .026)) - h * .035;
        box('accent', [x * w, (low + high) / 2, front + thickness * .58],
          [w * .052, high - low, thickness * .08]);
      }
    }
    const upperBandBottom = profile.id === 'B4' ? h * .717 : h * .665;
    box('cladding', [0, (eave + upperBandBottom) / 2, front + thickness * 0.2], [w - frame, eave - upperBandBottom, thickness * 0.65]);
    box('trim', [0, upperBandBottom, front + thickness * 0.6], [w, frame * 0.85, thickness]);
    for (const x of [-.49, .49]) box('trim', [x * w, (base + eave) / 2, front + thickness * 0.3], [frame, eave - base, thickness * 1.3]);
    if (profile.id === 'B5') {
      const center = (openings[0].x + openings[0].width / 2 + openings[1].x - openings[1].width / 2) / 2;
      box('trim', [center, (base + upperBandBottom) / 2, front + thickness * .16],
        [frame * .54, upperBandBottom - base, thickness * .65]);
    }
    // One wide, pitched canopy. Its triangulation is batched into the same
    // steel draw call as the facade, never one React object per diagonal.
    const { axis, span: canopyW, eave: canopyEave, ridge: canopyRidge, chord: chordY } = entranceTruss(profile.id, w, h);
    const left = axis - canopyW / 2, right = axis + canopyW / 2;
    const projection = pavilionArchitectureCanopyProjection(layout);
    canopyFront = front + projection;
    gable(axis, canopyW, canopyEave, canopyRidge, projection, front + projection / 2, false);
    const steel = frame * CANOPY_STEEL_RATIO;
    // F07/08/11. Both canopies have a folded drip edge and transverse
    // purlins. Preserve the distinct widths and the Argentina setback.
    for (const side of [-1, 1]) {
      beam('trim', [axis, canopyRidge, canopyFront], [axis + side * canopyW / 2, canopyEave, canopyFront], steel * 1.22);
      if (detail) for (const fraction of [.25, .5, .75]) {
        const x = axis + side * fraction * canopyW / 2;
        const y = canopyRidge - (canopyRidge - canopyEave) * fraction - steel;
        beam('metal', [x, y, front], [x, y, canopyFront], steel * .58);
      }
    }
    // F07/F08/F11. Two shallow triangular webs leave the middle of the
    // gable open. The lower tie is level, the other follows the two slopes.
    // Keep the fold and both seats even when reducing the number of braces.
    // Both lattices meet at each seat. A constant upper depth would
    // drive the diagonal through the lower row near both outside posts.
    const tieY = chordY + h * .028;
    const seats = [left, axis, right];
    const faceZ = canopyFront;
    beam('metal', [left, chordY, faceZ], [right, chordY, faceZ], steel);
    beam('metal', [left, tieY, faceZ], [right, tieY, faceZ], steel * .70);
    for (const side of [0, 1]) {
      const x0 = seats[side], x1 = seats[side + 1];
      const y0 = side ? canopyRidge : canopyEave;
      const y1 = side ? canopyEave : canopyRidge;
      const web0 = side ? canopyRidge - h * .035 : tieY;
      const web1 = side ? tieY : canopyRidge - h * .035;
      beam('metal', [x0, web0, faceZ], [x1, web1, faceZ], steel * .72);
      beam('metal', [x0, y0 - steel, front], [x1, y1 - steel, front], steel);
      const cells = detail ? 16 : 8;
      const web = (index: number) => web0 + (web1 - web0) * index / cells;
      for (let i = 0; i < cells; i++) {
        const along = (x1 - x0) / cells;
        const rise = (y1 - y0) / cells;
        const x = x0 + i * along, y = y0 + i * rise;
        const gauge = steel * (detail ? .45 : .65);
        beam('metal', [x, i % 2 ? chordY : tieY, faceZ],
          [x + along, i % 2 ? tieY : chordY, faceZ], gauge);
        beam('metal', [x, i % 2 ? web(i) : y, faceZ],
          [x + along, i % 2 ? y + rise : web(i + 1), faceZ], gauge);
      }
    }
    // A 3 cm seat on the exterior pavement, below the interior gate sill.
    const seat = Math.min(base, PAVILION_COURT_ELEVATION + .0045);
    for (const x of [left, right]) {
      const postZ = canopyFront - Math.min(0.03, projection * 0.12);
      // The open lattice is readable close up. Both levels use one metal
      // batch, the same footing and the same outside dimensions.
      const half = steel, flange = steel * .35;
      if (detail) {
        for (const side of [-1, 1]) {
          box('metal', [x + side * (half - flange / 2), (seat + chordY) / 2, postZ],
            [flange, chordY - seat, steel * 1.35]);
        }
        const bays = 8;
        for (let i = 0; i < bays; i++) {
          const sign = i % 2 ? 1 : -1;
          const y = seat + (chordY - seat) * i / bays;
          const next = seat + (chordY - seat) * (i + 1) / bays;
          beam('metal', [x + sign * (half - flange / 2), y, postZ],
            [x - sign * (half - flange / 2), next, postZ], flange);
        }
        for (const y of [seat + flange / 2, chordY - flange / 2])
          box('metal', [x, y, postZ], [2 * half, flange, steel * 1.35]);
      } else {
        box('metal', [x, (seat + chordY) / 2, postZ], [2 * half, chordY - seat, steel * 1.35]);
      }
      box('platform', [x, seat / 2, postZ], [steel * 2.55, seat, steel * 2.55]);
      if (detail) beam('metal', [x, chordY - h * .11, postZ], [x, chordY, front + projection * .56], steel * .72);
      beam('metal', [x, chordY, front], [x, chordY, canopyFront], steel);
      beam('metal', [x, canopyEave, front], [x, canopyEave, canopyFront], steel);
      for (let i = 0; i < 4; i++) {
        const z0 = front + projection * i / 4, z1 = front + projection * (i + 1) / 4;
        beam('metal', [x, i % 2 ? canopyEave : chordY, z0], [x, i % 2 ? chordY : canopyEave, z1], steel * 0.72);
      }
    }
  } else {
    // DJI_0487: shallow valleys with capped and rotary vents alternating.
    // The third span on the B19 side uses a different generation of sheets.
    const span = w / 3;
    for (let i = 0; i < 3; i++) {
      const center = (i - 1) * span;
      gable(center, span, eave, ridge, d, 0, true);
      if (i < 2) {
        const valley = center + span / 2;
        box('metal', [valley, eave + .006, 0], [.045, .014, d]);
        if (detail) for (const side of [-1, 1])
          box('metal', [valley + side * .02, eave + .014, 0], [.005, .018, d]);
      }
      for (let j = 0; j < 7; j++) {
        const capped = (j + i) % 2 === 0;
        vent(center, ridge + .009, d * (.406 - j * .134), capped ? .052 : .105, capped ? .064 : .084);
      }
    }
    const projection = pavilionArchitectureCanopyProjection(layout);
    canopyFront = front + projection;
    const nodes = [-0.5, -0.29, -0.06, 0.15, 0.32, 0.5];
    const levels = [0.87, 0.91, 0.84, 0.82, 0.86, 0.80];
    for (let i = 0; i < nodes.length - 1; i++) {
      const dx = (nodes[i + 1] - nodes[i]) * w, dy = (levels[i + 1] - levels[i]) * h;
      const length = Math.hypot(dx, dy), angle = Math.atan2(dy, dx);
      const centerX = (nodes[i] + nodes[i + 1]) * w / 2, y = (levels[i] + levels[i + 1]) * h / 2;
      box('roof', [centerX, y - h * 0.03, front + projection / 2], [length, h * 0.018, projection], [0, 0, angle]);
      box('cladding', [centerX, y, canopyFront], [length, h * 0.115, thickness], [0, 0, angle]);
      beam('trim', [nodes[i] * w, levels[i] * h - h * 0.06, canopyFront + thickness / 2],
        [nodes[i + 1] * w, levels[i + 1] * h - h * 0.06, canopyFront + thickness / 2], frame * 0.4);
    }
    for (const x of [-0.49, -0.245, -0.055, 0.135, 0.185, 0.355, 0.49]) {
      box('trim', [x * w, h * 0.43, front + thickness * 0.25], [frame * 0.85, h * 0.78, thickness * 1.4]);
      beam('trim', [x * w, h * 0.77, front], [x * w, h * 0.80, canopyFront], frame * 0.6);
    }
    // Dark plinth is interrupted at gates; never form a barrier at a threshold.
    for (const [a, b] of [[-0.5, -0.06], [0.135, 0.185], [0.355, 0.5]]) box('trim',
      [(a + b) * w / 2, base + h * 0.075, front], [(b - a) * w, h * 0.15, thickness * 1.3]);
  }
  if (detail) {
    // Gutters/downpipes stay on outer edges, clear of doors and canopies.
    for (const side of [-1, 1]) box('metal', [side * (w / 2 - frame * 0.45), (base + eave) / 2, front + thickness],
      [frame * 0.22, eave - base, frame * 0.22]);
  }
  return { profile, batches, triangles, ventilators, floorY: layout.interior.floorY, frontZ: front, eaveY: eave, ridgeY: ridge,
    canopyFrontZ: canopyFront, facadeOpenings: openings, boxCount: Object.values(batches).reduce((count, items) => count + items.length, 0) };
}
