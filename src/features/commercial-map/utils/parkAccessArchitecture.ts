import { ruralBuildingRecipe, buildRuralGeometry } from './ruralArchitecture';
import { RURAL_PAVILIONS } from '../data/ruralPavilionReconstruction';
import * as THREE from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { tuparendiLandmarkGeometry } from './tuparendiLandmark';

export type ParkAccessPoint = readonly [number, number];
export type ParkAccessVector3 = readonly [number, number, number];
export type ParkAccessQuaternion = readonly [number, number, number, number];

export type ParkAccessGateKey = 'gate1' | 'gate2' | 'gate3';

export interface ParkAccessGatePlacement {
  key: ParkAccessGateKey;
  anchor: ParkAccessPoint;
  rotationRadians: number;
  width: number;
  depth: number;
  elevation?: number;
}

export interface CosteirosBuildingPlacement {
  anchor: ParkAccessPoint;
  rotationRadians: number;
  width: number;
  depth: number;
  elevation?: number;
}

export interface ParkAccessArchitectureInstance {
  featureId: string;
  position: ParkAccessVector3;
  scale: ParkAccessVector3;
  quaternion: ParkAccessQuaternion;
  color: string;
}

export interface ParkAccessArchitectureModel {
  /** Non-box infill and sculpture share one vertex-colour material and buffer. */
  gables: THREE.BufferGeometry | null;
  opaque: readonly ParkAccessArchitectureInstance[];
  glass: readonly ParkAccessArchitectureInstance[];
  metal: readonly ParkAccessArchitectureInstance[];
  diagnostics: {
    gateCount: number;
    opaqueInstanceCount: number;
    glassInstanceCount: number;
    metalInstanceCount: number;
    estimatedDrawCalls: number;
  };
}

interface LocalBox {
  position: ParkAccessVector3;
  scale: ParkAccessVector3;
  color: string;
  rotation?: ParkAccessVector3;
}

type ArchitectureBatch = 'opaque' | 'glass' | 'metal';

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const MIN_GATE_WIDTH = 1.15;
const MIN_GATE_DEPTH = 0.42;

export const PARK_ACCESS_ARCHITECTURE_REVISION = '2026.9-park-access-architecture.r2';

/**
 * Vertical dimensions are deliberately independent from the gate footprints.
 * The annex photographs are perspective references rather than orthographic
 * elevations, so these are conservative visual targets instead of as-built
 * measurements. Keeping the conversion explicit prevents a wide canopy from
 * becoming as tall as a pavilion simply because its plan footprint is wider.
 */
export const PARK_ACCESS_ARCHITECTURE_VERTICAL_PROFILE = {
  mapUnitsPerMeter: 0.15,
  gate1HeightMeters: 4.4,
  gate2HeightMeters: 4.5,
  gate3HeightMeters: 3.5,
  costeirosEaveHeightMeters: 3.2,
  costeirosRidgeRiseMeters: 1.4,
  confidence: 'DIMENSIONALLY_INFERRED',
} as const;

export const PARK_ACCESS_ARCHITECTURE_PALETTE = {
  navy: '#183247',
  navyDark: '#102735',
  amber: '#e0ad31',
  masonry: '#d5d7d2',
  masonryLight: '#ebece7',
  concrete: '#a9aaa4',
  glass: '#66838a',
  metal: '#263238',
  greenDoor: '#2d6846',
  roof: '#aeb7b8',
  costeirosWall: '#d6d0c3',
  costeirosTrim: '#6f756f',
} as const;

export const PARK_ACCESS_GATE2_IDENTITY = {
  symbolAsset: '/alvorada/fenasoja-symbol-official.png',
  wordmark: 'FENASOJA',
} as const;

/**
 * Architectural identities are intentionally explicit because Annex 4 contains
 * two stacked photographs. The upper photograph is Gate 3; the lower one is
 * Gate 2. Keeping this mapping in a typed contract prevents a future visual
 * refactor from silently swapping them.
 */
export const PARK_ACCESS_GATE_ARCHITECTURE = {
  gate1: {
    reference: 'annex-1-and-2-interpreted',
    kind: 'restrained-vehicle-arrival-portal',
    verification: 'FIELD_REVIEW_RECOMMENDED',
  },
  gate2: {
    reference: 'annex-4-lower-photograph',
    additionalReference: '9b4b7909-a47a-4109-a891-9574f853878d.jpg',
    kind: 'asymmetric-pedestrian-facade',
    verification: 'REFERENCE_INTERPRETED',
  },
  gate3: {
    reference: 'annex-4-upper-photograph',
    kind: 'multi-bay-vehicle-control-canopy',
    verification: 'REFERENCE_INTERPRETED',
  },
} as const;

function finitePositive(value: number, fallback: number) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function verticalMetersToLocal(meters: number) {
  return meters * PARK_ACCESS_ARCHITECTURE_VERTICAL_PROFILE.mapUnitsPerMeter;
}

function rotateGroundPoint(point: ParkAccessPoint, yaw: number): ParkAccessPoint {
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);
  return [
    point[0] * cosine + point[1] * sine,
    -point[0] * sine + point[1] * cosine,
  ];
}

function worldQuaternion(yaw: number, localRotation: ParkAccessVector3 = [0, 0, 0]) {
  const yawQuaternion = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, yaw);
  const localQuaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(
    localRotation[0],
    localRotation[1],
    localRotation[2],
    'YXZ',
  ));
  const quaternion = yawQuaternion.multiply(localQuaternion).normalize();
  return [quaternion.x, quaternion.y, quaternion.z, quaternion.w] as ParkAccessQuaternion;
}

function toArchitectureInstance(
  featureId: string,
  placement: Pick<ParkAccessGatePlacement, 'anchor' | 'rotationRadians' | 'elevation'>,
  box: LocalBox,
): ParkAccessArchitectureInstance {
  const [offsetX, offsetZ] = rotateGroundPoint([box.position[0], box.position[2]], placement.rotationRadians);
  return {
    featureId,
    position: [
      placement.anchor[0] + offsetX,
      (placement.elevation ?? 0) + box.position[1],
      placement.anchor[1] + offsetZ,
    ],
    scale: box.scale,
    quaternion: worldQuaternion(placement.rotationRadians, box.rotation),
    color: box.color,
  };
}

/** The same placement drives the physical sign backing and its single decal. */
export function parkAccessGate2IdentityPlacement(placement: ParkAccessGatePlacement) {
  const width = Math.max(MIN_GATE_WIDTH, finitePositive(placement.width, 3.3));
  const depth = Math.max(MIN_GATE_DEPTH, finitePositive(placement.depth, 0.825));
  const height = verticalMetersToLocal(PARK_ACCESS_ARCHITECTURE_VERTICAL_PROFILE.gate2HeightMeters);
  return toArchitectureInstance('gate2:identity-panel', placement, {
    position: [width * 0.36, height * 0.88, depth * 0.518],
    scale: [width * 0.24, height * 0.18, 0.016],
    color: PARK_ACCESS_ARCHITECTURE_PALETTE.concrete,
  });
}

function pushBox(
  target: Record<ArchitectureBatch, ParkAccessArchitectureInstance[]>,
  batch: ArchitectureBatch,
  featureId: string,
  placement: Pick<ParkAccessGatePlacement, 'anchor' | 'rotationRadians' | 'elevation'>,
  box: LocalBox,
) {
  if (box.scale.some((value) => !Number.isFinite(value) || value <= 0)) return;
  target[batch].push(toArchitectureInstance(featureId, placement, box));
}

function buildGate1(
  placement: ParkAccessGatePlacement,
  target: Record<ArchitectureBatch, ParkAccessArchitectureInstance[]>,
  reducedGraphics: boolean,
) {
  const width = Math.max(MIN_GATE_WIDTH, finitePositive(placement.width, 2.4));
  const depth = Math.max(MIN_GATE_DEPTH, finitePositive(placement.depth, 0.82));
  const height = verticalMetersToLocal(PARK_ACCESS_ARCHITECTURE_VERTICAL_PROFILE.gate1HeightMeters);
  const pierWidth = Math.max(0.14, width * 0.075);
  const canopyDepth = Math.max(0.34, depth * 0.72);
  const canopyY = height - height * 0.075;

  pushBox(target, 'opaque', 'gate1:arrival-slab', placement, {
    position: [0, 0.026, 0],
    scale: [width * 1.12, 0.052, depth * 1.52],
    color: PARK_ACCESS_ARCHITECTURE_PALETTE.concrete,
  });
  [-width * 0.43, width * 0.43].forEach((x, index) => {
    pushBox(target, 'opaque', `gate1:pier-${index + 1}`, placement, {
      position: [x, height * 0.42, 0],
      scale: [pierWidth, height * 0.84, depth * 0.46],
      color: PARK_ACCESS_ARCHITECTURE_PALETTE.navy,
    });
  });
  pushBox(target, 'opaque', 'gate1:canopy', placement, {
    position: [0, canopyY, 0],
    scale: [width, height * 0.15, canopyDepth],
    color: PARK_ACCESS_ARCHITECTURE_PALETTE.navy,
  });
  pushBox(target, 'opaque', 'gate1:amber-band', placement, {
    position: [0, canopyY - height * 0.1, canopyDepth * 0.515],
    scale: [width * 1.01, Math.max(0.035, height * 0.038), Math.max(0.025, depth * 0.04)],
    color: PARK_ACCESS_ARCHITECTURE_PALETTE.amber,
  });
  const boothWidth = width * 0.2;
  pushBox(target, 'opaque', 'gate1:control-booth', placement, {
    position: [-width * 0.2, height * 0.29, depth * 0.02],
    scale: [boothWidth, height * 0.56, depth * 0.7],
    color: PARK_ACCESS_ARCHITECTURE_PALETTE.masonry,
  });
  pushBox(target, 'glass', 'gate1:control-window', placement, {
    position: [-width * 0.2, height * 0.38, depth * 0.375],
    scale: [boothWidth * 0.72, height * 0.19, 0.025],
    color: PARK_ACCESS_ARCHITECTURE_PALETTE.glass,
  });
  if (!reducedGraphics) {
    [-width * 0.09, width * 0.16, width * 0.41].forEach((x, index) => {
      pushBox(target, 'metal', `gate1:barrier-${index + 1}`, placement, {
        position: [x, 0.28, -depth * 0.16],
        scale: [Math.max(0.025, width * 0.012), 0.52, Math.max(0.025, depth * 0.035)],
        color: PARK_ACCESS_ARCHITECTURE_PALETTE.metal,
      });
    });
  }
}

/**
 * Avenue-facing ticket house: two open covered passages flank the service core.
 * The photograph establishes the horizontal fascia and inclined buttresses;
 * exact heights, glazing modules and depths remain visual estimates.
 */
function buildGate2(
  placement: ParkAccessGatePlacement,
  target: Record<ArchitectureBatch, ParkAccessArchitectureInstance[]>,
  _reducedGraphics: boolean,
) {
  const w = Math.max(MIN_GATE_WIDTH, finitePositive(placement.width, 3.3));
  const d = Math.max(MIN_GATE_DEPTH, finitePositive(placement.depth, 0.825));
  const h = verticalMetersToLocal(PARK_ACCESS_ARCHITECTURE_VERTICAL_PROFILE.gate2HeightMeters);
  const p = PARK_ACCESS_ARCHITECTURE_PALETTE;
  const box = (batch: ArchitectureBatch, id: string, position: ParkAccessVector3,
    scale: ParkAccessVector3, color: string, rotation?: ParkAccessVector3) =>
    pushBox(target, batch, 'gate2:' + id, placement, { position, scale, color, rotation });

  box('opaque', 'pedestrian-apron', [0, .043, 0], [w * 1.02, .02, d * 1.42], p.concrete);
  box('opaque', 'roof-slab', [0, h * .88, 0], [w, h * .075, d], p.concrete);
  // Hollow parapet, not a solid building: openings run all the way through.
  box('opaque', 'upper-cap', [0, h * .955, d * .46], [w, h * .14, d * .08], p.masonryLight);
  box('opaque', 'rear-parapet', [0, h * .955, -d * .46], [w, h * .14, d * .08], p.masonryLight);
  for (const side of [-1, 1]) {
    box('opaque', 'side-parapet-' + side, [side * w * .49, h * .955, 0],
      [w * .02, h * .14, d], p.masonryLight);
  }
  box('opaque', 'front-fascia', [0, h * .8, d * .475], [w, h * .16, d * .07], '#929993');
  // Left passage [-.46,-.28], central service [-.23,.23], right passage [.28,.46].
  // Separate rear/side walls give the glazed opening genuine recessed depth.
  box('opaque', 'service-core', [0, h * .4, -d * .425], [w * .46, h * .7, d * .07], p.masonry);
  for (const side of [-1, 1]) {
    box('opaque', 'service-side-wall-' + side, [w * side * .218, h * .4, -d * .13],
      [w * .024, h * .7, d * .66], p.masonry);
  }
  box('opaque', 'window-spandrel', [w * .09, h * .1525, d * .16],
    [w * .24, h * .205, d * .08], p.masonry);
  box('opaque', 'window-lintel', [w * .09, h * .6775, d * .16],
    [w * .24, h * .145, d * .08], p.masonry);
  box('opaque', 'door-lintel', [-w * .132, h * .715, d * .16],
    [w * .196, h * .07, d * .08], p.masonry);
  for (const ratio of [-.225, -.1375, -.045]) {
    box('opaque', 'door-jamb-' + ratio, [w * ratio, h * .36, d * .16],
      [w * .01, h * .61, d * .08], p.masonryLight);
  }
  box('opaque', 'service-plinth', [0, .09, d * .22], [w * .46, .075, d * .1], p.concrete);
  // Buttresses slope in depth as in the photographed side silhouette. All tiers retain them.
  [-.48, -.25, .25, .48].forEach((ratio, i) => {
    box('opaque', 'inclined-fin-' + (i + 1), [w * ratio, h * .425, d * .31],
      [w * .027, h * .8, d * .2], '#949b96', [-.22, 0, 0]);
  });
  // Recessed dark reveal behind frames makes the service window legible from close up.
  box('metal', 'window-reveal', [w * .09, h * .43, -d * .04],
    [w * .24, h * .35, .012], '#424b48');
  box('glass', 'office-window', [w * .09, h * .43, d * .14],
    [w * .224, h * .29, .012], '#708b8c');
  for (const ratio of [-.03, .05, .13, .21]) {
    box('metal', 'window-mullion-' + ratio, [w * ratio, h * .43, d * .17],
      [.016, h * .35, d * .08], p.masonryLight);
  }
  for (const y of [.255, .605]) {
    box('metal', 'window-rail-' + y, [w * .09, h * y, d * .17],
      [w * .25, .022, d * .08], p.masonryLight);
  }
  box('opaque', 'ticket-counter', [w * .09, h * .25, d * .29],
    [w * .26, .025, d * .18], p.masonryLight);
  for (const ratio of [-.185, -.09]) {
    box('metal', 'service-door-' + ratio, [w * ratio, h * .38, d * .145],
      [w * .077, h * .61, .02], '#b1b5ac');
    box('glass', 'door-pane-' + ratio, [w * ratio, h * .47, d * .164],
      [w * .05, h * .12, .016], '#516660');
    box('metal', 'door-handle-' + ratio, [w * (ratio + .023), h * .33, d * .182],
      [.011, .045, .019], p.metal);
  }
  // Short guard returns end at the jambs; no bars close either walking passage.
  for (const side of [-1, 1]) {
    box('metal', 'passage-handrail-' + side, [w * side * .465, h * .3, -d * .08],
      [.018, .022, d * .68], '#666f69');
  }
  target.opaque.push(parkAccessGate2IdentityPlacement(placement));
}

/**
 * Montagens, 2H5A2651 and 2658. The three window centres are measured
 * against the full width of the overhang. The truck exits BESIDE the last
 * booth. Both passages remain open, including the pedestrian collision mesh.
 */
function buildGate3(
  placement: ParkAccessGatePlacement,
  target: Record<ArchitectureBatch, ParkAccessArchitectureInstance[]>,
  reducedGraphics: boolean,
) {
  const w = Math.max(MIN_GATE_WIDTH, finitePositive(placement.width, 2.43));
  const d = Math.max(MIN_GATE_DEPTH, finitePositive(placement.depth, .75));
  const h = verticalMetersToLocal(PARK_ACCESS_ARCHITECTURE_VERTICAL_PROFILE.gate3HeightMeters);
  const bearing = h * .78;
  const face = d * .312;
  const charcoal = '#37403f', ivory = '#e6e3d6', zinc = '#707570';
  const box = (batch: ArchitectureBatch, id: string, position: ParkAccessVector3,
    scale: ParkAccessVector3, color: string, rotation?: ParkAccessVector3) =>
    pushBox(target, batch, 'gate3:' + id, placement, { position, scale, color, rotation });

  // A shallow slab and two folded, sloping edges. The exposed back of the
  // flat deck appears in DJI_0503. The large advertising board is seasonal.
  box('opaque', 'canopy', [0, bearing + .018, 0], [w, .036, d * .76], '#817c70');
  for (const side of [-1, 1]) {
    const rise = h - bearing, run = d * .112;
    box('metal', 'eave-' + side, [0, bearing + rise / 2, side * (d * .38 + run / 2)],
      [w, .012, Math.hypot(rise, run)], '#67726e', [side * Math.atan2(rise, run), 0, 0]);
    box('metal', 'roof-edge-' + side, [0, bearing + rise / 2, side * d * .378],
      [w, rise, .012], charcoal);
    box('metal', 'coping-' + side, [w * .495 * side, bearing + .058, 0],
      [w * .01, .058, d * .76], zinc);
  }
  box('opaque', 'office', [-w * .301, bearing / 2, 0], [w * .254, bearing, face * 2], '#3c484a');
  box('metal', 'service-reveal', [-w * .257, bearing * .605, face + .005],
    [w * .15, bearing * .357, .013], ivory);
  box('glass', 'service-window', [-w * .257, bearing * .605, face + .015],
    [w * .145, bearing * .332, .012], '#15282c');
  const bay = .098 * w;
  for (const [i, ratio] of [-.125, .124, .374].entries()) {
    const x = ratio * w;
    const id = i + 1;
    const top = reducedGraphics ? bearing : bearing - .026;
    box('opaque', 'booth-' + id, [x, top / 2, 0], [bay, top, face * 2], '#c4c3b6');
    if (!reducedGraphics) box('opaque', 'booth-trim-' + id, [x, top + .013, 0], [bay, .026, face * 2], charcoal);
    if (!reducedGraphics) box('metal', 'sill-course-' + id, [x, .024, 0], [bay + .003, .048, face * 2 + .004], '#8b8d80');
    for (const side of [-1, 1]) {
      const y = bearing * .584;
      const length = bay * .72;
      const z = side * (face + .014);
      if (!reducedGraphics || side > 0) box('metal', 'frame-' + id + '-' + side, [x, y, z - side * .01],
        [length + .02, bearing * .51, .012], ivory);
      box('glass', (side === 1 ? 'front-window-' : 'rear-window-') + id, [x, y, z],
        [length, bearing * .458, .012], '#294247');
      if (!reducedGraphics || side > 0) box('metal', 'rail-' + id + '-' + side, [x, y, z + side * .008],
        [length, .008, .009], ivory);
      const divisions = reducedGraphics ? (side === 1 ? 2 : 1) : (side === 1 ? 4 : 2);
      for (let j = 1; j < divisions; j++) {
        box('metal', `mullion-${id}-${side}-${j}`, [x + length * (j / divisions - .5), y, z + side * .008],
          [.007, bearing * .46, .009], ivory);
      }
      // The first unit abuts the office on the left. The other corners
      // carry the dark upright frames visible between the light brick walls.
      if (side < 0 && i === 0) continue;
      const edge = x + side * bay / 2;
      if (!reducedGraphics) box('metal', `outer-post-${id}-${side}`, [edge, bearing / 2, face - .009],
        [.022, bearing, .025], charcoal);
      if (side === (i === 0 ? 1 : -1)) {
        box('metal', 'door-' + id, [edge + side * .005, .162, -.09],
          [.015, .324, .147], '#727d74');
      }
      if (!reducedGraphics) box('glass', `side-light-${id}-${side}`, [edge + side * .006, y, .095],
        [.013, .16, .144], '#354f53');
    }
  }
  // The left return meets the office wall. Leave the right-hand bypass free.
  const fenceLength = .092 * w;
  for (const y of [.045, .225]) {
    box('metal', 'fence-left-rail-' + y, [-.428 * w - fenceLength / 2, y, 0],
      [fenceLength, .012, .013], charcoal);
  }
  for (let i = reducedGraphics ? 4 : 1; i <= 4; i++) {
    box('metal', 'fence-left-post-' + i, [-.428 * w - fenceLength * i / 4, .118, 0],
      [.01, .236, .011], charcoal);
  }
}

function buildCosteiros(
  placement: CosteirosBuildingPlacement,
  target: Record<ArchitectureBatch, ParkAccessArchitectureInstance[]>,
  reducedGraphics: boolean,
) {
  const spec = RURAL_PAVILIONS.testDrive;
  const recipe = ruralBuildingRecipe(
    'testDrive',
    Math.max(0.76, finitePositive(placement.width, 1.75)),
    Math.max(0.58, finitePositive(placement.depth, 0.96)),
    spec.eaveHeight + spec.roofRise,
    !reducedGraphics,
  );
  // Keep the existing placement, picking and three instanced material batches.
  // Replace the former solid white box; never append a second building.
  for (const part of recipe.boxes) {
    pushBox(target, part.batch, `costeiros:${part.id}`, placement, part);
  }
  const gables=buildRuralGeometry({...recipe,boxes:[]});
  gables.glass.dispose();gables.metal.dispose();
  gables.opaque.rotateY(placement.rotationRadians);
  gables.opaque.translate(placement.anchor[0],placement.elevation??0,placement.anchor[1]);
  return gables.opaque;
}

export function buildParkAccessArchitectureModel(
  gates: readonly ParkAccessGatePlacement[],
  costeiros: CosteirosBuildingPlacement | null,
  options: { reducedGraphics?: boolean; junctionGround?: number } = {},
): ParkAccessArchitectureModel {
  const target: Record<ArchitectureBatch, ParkAccessArchitectureInstance[]> = {
    opaque: [],
    glass: [],
    metal: [],
  };
  const reducedGraphics = options.reducedGraphics ?? false;
  const seenGates = new Set<ParkAccessGateKey>();
  gates.forEach((gate) => {
    if (seenGates.has(gate.key)) return;
    seenGates.add(gate.key);
    if (gate.key === 'gate1') buildGate1(gate, target, reducedGraphics);
    if (gate.key === 'gate2') buildGate2(gate, target, reducedGraphics);
    if (gate.key === 'gate3') buildGate3(gate, target, reducedGraphics);
  });
  let gables = costeiros ? buildCosteiros(costeiros, target, reducedGraphics) : null;
  if (options.junctionGround !== undefined) {
    const sign = tuparendiLandmarkGeometry(options.junctionGround, reducedGraphics);
    if (gables) {
      // The shared, untextured material reads only vertex colours and normals.
      gables.deleteAttribute('ruralSurface');
      gables.deleteAttribute('uv');
      const joined = mergeBufferGeometries([gables, sign], false);
      gables.dispose();
      sign.dispose();
      gables = joined;
    } else gables = sign;
  }

  return {
    gables,
    opaque: target.opaque,
    glass: target.glass,
    metal: target.metal,
    diagnostics: {
      gateCount: seenGates.size,
      opaqueInstanceCount: target.opaque.length,
      glassInstanceCount: target.glass.length,
      metalInstanceCount: target.metal.length,
      estimatedDrawCalls: [target.opaque.length, target.glass.length, target.metal.length]
        .filter((count) => count > 0).length + (gables ? 1 : 0) + (seenGates.has('gate2') ? 1 : 0),
    },
  };
}
