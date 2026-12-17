import { MIRANTE_COMPLEX } from '../data/miranteComplexReconstruction';

export const ARENA_ACCESS_STRUCTURE_ID = 'arena-front-covered-access' as const;
export const ARENA_ACCESS_STRUCTURE_REVISION = '2026.9-mirante-complex-satellite.2';

export interface ArenaAccessBounds {
  width: number;
  depth: number;
}

export type ArenaAccessVector3 = readonly [number, number, number];
export type ArenaAccessSideWallEnd = 'north' | 'south';

export interface ArenaAccessSegment {
  id: string;
  role: 'V_SUPPORT' | 'ROOF_TRUSS' | 'LONGITUDINAL_TRUSS' | 'RAILING' | 'BIKE_RACK';
  start: ArenaAccessVector3;
  end: ArenaAccessVector3;
  thickness: number;
}

export interface ArenaAccessBox {
  id: string;
  role: 'PLATFORM' | 'ROOF' | 'FASCIA' | 'SIDE_WALL' | 'CONNECTOR' | 'COLUMN';
  position: ArenaAccessVector3;
  scale: ArenaAccessVector3;
  rotation?: ArenaAccessVector3;
}

export interface ArenaAccessLayout {
  id: typeof ARENA_ACCESS_STRUCTURE_ID;
  width: number;
  depth: number;
  baseY: number;
  platform: {
    topY: number;
    thickness: number;
    width: number;
    depth: number;
  };
  roof: {
    eaveY: number;
    ridgeY: number;
    rise: number;
    width: number;
    depth: number;
    halfSpan: number;
    slopeLength: number;
    angle: number;
    thickness: number;
    fasciaHeight: number;
  };
  structure: {
    bayCount: number;
    bayBoundaries: readonly number[];
    frontX: number;
    rearX: number;
    supportThickness: number;
    trussThickness: number;
  };
  sideWall: {
    end: ArenaAccessSideWallEnd;
    thickness: number;
    height: number;
  };
  segments: readonly ArenaAccessSegment[];
  boxes: readonly ArenaAccessBox[];
  diagnostics: {
    primaryDrawCalls: number;
    segmentCount: number;
    boxCount: number;
    shadowCasterBatches: number;
    railTriangles: number;
    triangles: number;
  };
}

export const ARENA_ACCESS_REFERENCE = Object.freeze({
  currentAttachments: Object.freeze(['IMG_0066.jpeg', 'IMG_0067.jpeg']),
  fieldAttachments: Object.freeze(['IMG_9692.jpeg', 'IMG_9693.jpeg']),
  attachmentHashes: Object.freeze({
    currentWide: '060A4D4034722475E0F8B761C2F274243C222375E1D142426CE12EBC66A3353E',
    currentOblique: 'C32E6F70ECB63335ABF025DFCDD5B210068E11D613DE81420390D4A975FE35C0',
    fieldArenaView: 'FA52A5B2E6BAF99E678CA83666EF77779A5CF679D98F67111B62504B13B0376E',
    fieldRoadView: '173C319883E000074EDDE733EE08F9126592C285433B0A8D71568263A1F9444E',
  }),
  observed: Object.freeze([
    'broad light fascia and shallow corrugated roof at sidewalk level',
    'open black steel V supports, roof trusses and a solid north end wall',
    'continuous concrete platform, east railing and hoop bike racks',
    'F17/F18/F21: raised street return at the north wall and a folded fascia around the south corner',
  ]),
  createsMapEntity: false,
  selectable: false,
  placementStatus: 'FIELD_REVIEW_RECOMMENDED',
  placementRule: 'SOUTH_OF_D3_WEST_OF_STAIRS_OUTSIDE_CANONICAL_ROADS',
} as const);

export const ARENA_ACCESS_RENDER_BUDGET = Object.freeze({
  maxPrimaryDrawCalls: 7,
  maxSegments: 120,
  maxBoxes: 18,
  maxTriangles: 6_000,
  maxShadowCasterBatches: 3,
  textures: 0,
  animatedObjects: 0,
} as const);

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function segment(
  id: string,
  role: ArenaAccessSegment['role'],
  start: ArenaAccessVector3,
  end: ArenaAccessVector3,
  thickness: number,
): ArenaAccessSegment {
  return { id, role, start, end, thickness };
}

export interface ArenaAccessLayoutOptions {
  sideWallEnd?: ArenaAccessSideWallEnd;
  bayCount?: number;
}

/**
 * Estrutura lateral coberta ("PISTA"): laje fina no nível do passeio, fascia
 * clara, apoios pretos em V e parede cega no norte, encostada ao Mirante.
 * A altura da cobertura acompanha o pavilhão D3 e a Via Expressa — eave
 * ~0.95–1.00, cumeeira na família 1.16, nunca um toldo baixo.
 */
export function createArenaAccessLayout(
  bounds: ArenaAccessBounds,
  terrainTopY: number,
  reducedGraphics = false,
  options: ArenaAccessLayoutOptions = {},
): ArenaAccessLayout {
  const width = Math.max(1.15, bounds.width);
  const depth = Math.max(3.2, bounds.depth);
  const platformTopY = Number.isFinite(terrainTopY) ? terrainTopY : MIRANTE_COMPLEX.levels.deck;
  const platformThickness = 0.028;
  const sideWallEnd = options.sideWallEnd ?? MIRANTE_COMPLEX.lateralStructure.sideWallEnd;
  const bayCount = Math.max(3, Math.round(options.bayCount ?? MIRANTE_COMPLEX.lateralStructure.bayCount));

  const roofClearance = clamp(width * 0.48, 0.78, 0.88);
  const roofEaveY = platformTopY + roofClearance;
  const roofRise = clamp(width * 0.08, 0.12, 0.16);
  const roofHalfSpan = width / 2 + 0.08;
  const roofDepth = depth + 0.12;
  const roofThickness = 0.028;
  const fasciaHeight = clamp(width * 0.095, 0.135, 0.17);
  const bayInset = 0.1;
  const usableDepth = depth - bayInset * 2;
  const bayBoundaries = Array.from(
    { length: bayCount + 1 },
    (_, index) => -depth / 2 + bayInset + usableDepth * (index / bayCount),
  );
  const frontX = -width / 2 + 0.12;
  const rearX = width / 2 - 0.12;
  const supportThickness = 0.068;
  const trussThickness = reducedGraphics ? 0.021 : 0.014;
  const segments: ArenaAccessSegment[] = [];

  [frontX, rearX].forEach((x, faceIndex) => {
    for (let bay = 0; bay < bayCount; bay += 1) {
      const startZ = bayBoundaries[bay];
      const endZ = bayBoundaries[bay + 1];
      const apexZ = (startZ + endZ) / 2;
      const upperY = roofEaveY - fasciaHeight * 0.22;
      segments.push(
        segment(
          `arena-access:v:${faceIndex}:${bay}:a`,
          'V_SUPPORT',
          [x, platformTopY, apexZ],
          [x, upperY, startZ],
          supportThickness,
        ),
        segment(
          `arena-access:v:${faceIndex}:${bay}:b`,
          'V_SUPPORT',
          [x, platformTopY, apexZ],
          [x, upperY, endZ],
          supportThickness,
        ),
      );
    }
  });

  if (!reducedGraphics) {
    [frontX, rearX].forEach((x, faceIndex) => {
      bayBoundaries.forEach((z, boundaryIndex) => {
        segments.push(segment(
          `arena-access:longitudinal:${faceIndex}:${boundaryIndex}`,
          'LONGITUDINAL_TRUSS',
          [x, roofEaveY - fasciaHeight * 0.42, z],
          [x, roofEaveY - fasciaHeight * 0.08, z],
          trussThickness,
        ));
      });
      for (let bay = 0; bay < bayCount; bay += 1) {
        const startZ = bayBoundaries[bay];
        const endZ = bayBoundaries[bay + 1];
        segments.push(
          segment(
            `arena-access:truss:${faceIndex}:${bay}:a`,
            'LONGITUDINAL_TRUSS',
            [x, roofEaveY - fasciaHeight * 0.42, startZ],
            [x, roofEaveY - fasciaHeight * 0.08, endZ],
            trussThickness,
          ),
          segment(
            `arena-access:truss:${faceIndex}:${bay}:b`,
            'LONGITUDINAL_TRUSS',
            [x, roofEaveY - fasciaHeight * 0.08, startZ],
            [x, roofEaveY - fasciaHeight * 0.42, endZ],
            trussThickness,
          ),
        );
      }
    });
  }

  bayBoundaries.forEach((z, index) => {
    const trussY = roofEaveY - fasciaHeight * .84;
    segments.push(
      segment(`arena-access:roof:${index}:lower`, 'ROOF_TRUSS', [frontX, trussY, z], [rearX, trussY, z], trussThickness),
      segment(`arena-access:roof:${index}:a`, 'ROOF_TRUSS', [frontX, trussY, z], [0, roofEaveY + roofRise - 0.03, z], trussThickness),
      segment(`arena-access:roof:${index}:b`, 'ROOF_TRUSS', [0, roofEaveY + roofRise - 0.03, z], [rearX, trussY, z], trussThickness),
    );
  });

  if (!reducedGraphics) {
    // Continuous purlins beneath the sheets, seated on each triangle (F18–19).
    for (let index = -3; index <= 3; index++) {
      const x = roofHalfSpan * index / 4;
      const y = roofEaveY + roofRise * (1 - Math.abs(index) / 4) - roofThickness;
      segments.push(segment(`arena-access:purlin:${index}`, 'LONGITUDINAL_TRUSS',
        [x,y,-depth / 2], [x,y,depth / 2], trussThickness));
    }
  }
  const railingHeight = 0.15;
  const railMinZ = -depth / 2 + (sideWallEnd === 'north' ? 0.22 : 0.08);
  const railMaxZ = depth / 2 - (sideWallEnd === 'south' ? 0.22 : 0.08);
  [0.42, 1].forEach((ratio, index) => {
    const height = railingHeight * ratio;
    segments.push(segment(
      `arena-access:railing:east:${index}`,
      'RAILING',
      [rearX + 0.04, platformTopY + height, railMinZ],
      [rearX + 0.04, platformTopY + height, railMaxZ],
      0.009,
    ));
  });
  const railPostCount = reducedGraphics ? 3 : 5;
  for (let index = 0; index <= railPostCount; index += 1) {
    const z = railMinZ + (railMaxZ - railMinZ) * (index / railPostCount);
    segments.push(segment(
      `arena-access:railing-post:east:${index}`,
      'RAILING',
      [rearX + 0.04, platformTopY, z],
      [rearX + 0.04, platformTopY + railingHeight, z],
      0.01,
    ));
  }

  const rackHeight = 0.085;
  const rackWidth = 0.2;
  [-0.16, 0.12].forEach((zRatio, rackIndex) => {
    const z = depth * zRatio;
    const x = -0.02;
    segments.push(
      segment(
        `arena-access:bike:${rackIndex}:a`,
        'BIKE_RACK',
        [x, platformTopY, z - rackWidth / 2],
        [x, platformTopY + rackHeight, z - rackWidth / 2],
        0.0075,
      ),
      segment(
        `arena-access:bike:${rackIndex}:b`,
        'BIKE_RACK',
        [x, platformTopY + rackHeight, z - rackWidth / 2],
        [x, platformTopY + rackHeight, z + rackWidth / 2],
        0.0075,
      ),
      segment(
        `arena-access:bike:${rackIndex}:c`,
        'BIKE_RACK',
        [x, platformTopY + rackHeight, z + rackWidth / 2],
        [x, platformTopY, z + rackWidth / 2],
        0.0075,
      ),
    );
  });

  const roofSlopeLength = Math.hypot(roofHalfSpan, roofRise);
  const roofAngle = Math.atan2(roofRise, roofHalfSpan);
  const wallThickness = 0.09;
  const sideWallHeight = roofEaveY - platformTopY + fasciaHeight * 0.35;
  const wallZ = sideWallEnd === 'north'
    ? -depth / 2 + wallThickness / 2
    : depth / 2 - wallThickness / 2;
  // F17 / F21 show the end panel facing the street, above the eave.
  // One bay is an estimate. Keep its outer face flush with the existing
  // fascia, clear of the tactile strip, and return it into the end wall.
  const wallSign = sideWallEnd === 'north' ? -1 : 1;
  const returnDepth = bayInset + usableDepth / bayCount;
  const returnHeight = roofClearance + fasciaHeight * 2.28;
  const overhang = roofHalfSpan - width / 2;
  const streetDepth = roofDepth - returnDepth - (roofDepth - depth) / 2;
  // F17. Terminate the sheet *inside* the folded fascia on all three
  // exposed edges. With the full envelope the corrugated edge would show
  // through both the long faces and the top of the sloping end panels.
  const wrap = .06;
  const sheetRun = roofHalfSpan - wrap / 2;
  const sheetInset = .029;
  const sheetCenterY = roofEaveY + roofRise * (1 - sheetRun / (2 * roofHalfSpan));
  // The diagonal ends of the panels have to be housed inside the wrap
  // along their entire thickness, including the lower inside corner.
  const endRun = roofHalfSpan - .039;
  const endY = roofEaveY + roofRise * (1 - endRun / (2 * roofHalfSpan)) - fasciaHeight / 2 + .03;
  const columnSize = 0.055;
  const columnHeight = roofEaveY - platformTopY + 0.02;
  const boxes: ArenaAccessBox[] = [
    {
      id: 'arena-access:platform', role: 'PLATFORM',
      position: [0, platformTopY - platformThickness / 2, 0],
      scale: [width, platformThickness, depth],
    },
    {
      id: 'arena-access:connector-to-stair-landing', role: 'CONNECTOR',
      position: [width / 2 + 0.09, platformTopY - 0.014, 0],
      scale: [0.18, 0.028, depth * 0.92],
    },
    {
      id: 'arena-access:roof:west', role: 'ROOF',
      position: [-sheetRun / 2, sheetCenterY, wallSign * sheetInset / 2],
      scale: [sheetRun / Math.cos(roofAngle), roofThickness, roofDepth - sheetInset],
      rotation: [0, 0, roofAngle],
    },
    {
      id: 'arena-access:roof:east', role: 'ROOF',
      position: [sheetRun / 2, sheetCenterY, wallSign * sheetInset / 2],
      scale: [sheetRun / Math.cos(roofAngle), roofThickness, roofDepth - sheetInset],
      rotation: [0, 0, -roofAngle],
    },
    {
      id: 'arena-access:fascia:road', role: 'FASCIA',
      position: [-roofHalfSpan + wrap / 2, roofEaveY - fasciaHeight / 2 + 0.03, -wallSign * (roofDepth - streetDepth) / 2],
      scale: [wrap, fasciaHeight, streetDepth],
    },
    {
      id: 'arena-access:fascia:arena', role: 'FASCIA',
      position: [roofHalfSpan - wrap / 2, roofEaveY - fasciaHeight / 2 + 0.03, 0],
      scale: [wrap, fasciaHeight, roofDepth],
    },
    {
      id: `arena-access:side-wall:${sideWallEnd}`, role: 'SIDE_WALL',
      position: [0, platformTopY + sideWallHeight / 2, wallZ],
      scale: [width, sideWallHeight, wallThickness],
    },
    {
      id: 'arena-access:street-return', role: 'SIDE_WALL',
      position: [-roofHalfSpan + overhang / 2, platformTopY + returnHeight / 2, wallSign * (depth - returnDepth) / 2],
      scale: [overhang, returnHeight, returnDepth],
    },
    ...[-1, 1].map((side): ArenaAccessBox => ({
      id: `arena-access:fascia:end:${side}`, role: 'FASCIA',
      position: [side * endRun / 2, endY, -wallSign * (roofDepth / 2 - sheetInset)],
      scale: [endRun / Math.cos(roofAngle), fasciaHeight, .05],
      rotation: [0, 0, -side * roofAngle],
    })),
    {
      id: 'arena-access:fascia:ridge', role: 'FASCIA',
      position: [0, roofEaveY + roofRise - fasciaHeight / 2 + .03, -wallSign * (roofDepth / 2 - .012)],
      scale: [.04, fasciaHeight + .006, .024],
    },
    {
      id: 'arena-access:column:road-south', role: 'COLUMN',
      position: [frontX, platformTopY + columnHeight / 2, depth / 2 - 0.08],
      scale: [columnSize, columnHeight, columnSize],
    },
    {
      id: 'arena-access:column:arena-south', role: 'COLUMN',
      position: [rearX, platformTopY + columnHeight / 2, depth / 2 - 0.08],
      scale: [columnSize, columnHeight, columnSize],
    },
  ];

  const latticeCount = segments.filter(s => s.role === 'V_SUPPORT').length + boxes.filter(b => b.role === 'COLUMN').length;
  const extraMembers = arenaLatticeDiagonals(reducedGraphics) + 2;
  const { sides, bends } = arenaTubeProfile(reducedGraphics);
  const rails = segments.filter(s => s.role === 'RAILING').length;
  const racks = segments.filter(s => s.role === 'BIKE_RACK').length / 3;
  // Each capped cylinder costs four triangles per side. A cycle stand
  // has one bent tube plus a low crossbar and two feet.
  const railTriangles = sides * (4 * rails + racks * (2 * bends + 12));
  return {
    id: ARENA_ACCESS_STRUCTURE_ID,
    width,
    depth,
    baseY: platformTopY,
    platform: { topY: platformTopY, thickness: platformThickness, width, depth },
    roof: {
      eaveY: roofEaveY,
      ridgeY: roofEaveY + roofRise,
      rise: roofRise,
      width: roofHalfSpan * 2,
      depth: roofDepth,
      halfSpan: roofHalfSpan,
      slopeLength: roofSlopeLength,
      angle: roofAngle,
      thickness: roofThickness,
      fasciaHeight,
    },
    structure: {
      bayCount,
      bayBoundaries,
      frontX,
      rearX,
      supportThickness,
      trussThickness,
    },
    sideWall: { end: sideWallEnd, thickness: wallThickness, height: sideWallHeight },
    segments,
    boxes,
    diagnostics: {
      primaryDrawCalls: 5,
      railTriangles,
      // The two collision slabs are already drawn by MiranteComplexGrounds.
      triangles: railTriangles + (segments.length - rails - 3 * racks + boxes.filter(b => b.role !== 'PLATFORM' && b.role !== 'CONNECTOR').length
        + latticeCount * extraMembers) * 12,
      segmentCount: segments.length,
      boxCount: boxes.length,
      shadowCasterBatches: reducedGraphics ? 0 : 3,
    },
  };
}


export function arenaTubeProfile(reduced: boolean) {
  return reduced ? { sides: 6, bends: 12 } : { sides: 8, bends: 20 };
}

/** Two chords and a continuous zigzag per post, shared by both faces. */
export function arenaLatticeDiagonals(reduced: boolean) {
  return reduced ? 6 : 12;
}
