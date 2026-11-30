import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createCommercialPavilionLayout,
  resolveCommercialPavilionDefinition,
  type CommercialPavilionLayout,
} from '../../utils/commercialPavilions';
import { readPavilionPlan } from '../../utils/loadPavilionPlan';
import exteriorOpenings from '../../data/pavilionExteriorOpenings.json';
import type { CommercialPavilionOfficialAccessPlan } from '../../utils/commercialPavilions';
import type { StrategicLandmarkBounds } from '../../utils/landmarks';
import { createCommercialPavilionTexture } from './commercialPavilionTextures';
import { CommercialPavilionModuleLayer } from './CommercialPavilionModuleLayer';
import type { CommercialPavilionModuleVisualState } from '../../utils/pavilionModuleCommercial';
import { resolvePavilionArchitecture2026 } from '../../data/pavilionArchitecture2026';
import { PhotoReferencedPavilion } from './pavilions/PhotoReferencedPavilion';
import { pavilionArchitectureSignPose } from '../../utils/pavilionArchitectureLayout';

const NO_RAYCAST = () => undefined;
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

type Vector3Tuple = [number, number, number];

interface InstanceTransform {
  position: Vector3Tuple;
  scale: Vector3Tuple;
  rotation?: Vector3Tuple;
}

export interface CommercialPavilionMaterials {
  wall: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  platform: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  brick?: THREE.MeshStandardMaterial;
  cladding?: THREE.MeshStandardMaterial;
}

function PavilionInstances({
  material,
  items,
  castShadow = false,
  receiveShadow = false,
}: {
  material: THREE.Material;
  items: InstanceTransform[];
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    if (!mesh.current) return;
    const object = new THREE.Object3D();
    items.forEach((item, index) => {
      object.position.set(...item.position);
      object.rotation.set(...(item.rotation ?? [0, 0, 0]));
      object.scale.set(...item.scale);
      object.updateMatrix();
      mesh.current?.setMatrixAt(index, object.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingBox();
    mesh.current.computeBoundingSphere();
  }, [items]);

  if (!items.length) return null;
  return (
    <instancedMesh
      ref={mesh}
      args={[UNIT_BOX, material, items.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      raycast={NO_RAYCAST}
      dispose={null}
    />
  );
}

function createIdentityTexture(pavilionNumber: number, activity: string, photographed = false) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = photographed ? 512 : 768;
  canvas.height = photographed ? 128 : 192;
  const context = canvas.getContext('2d');
  if (!context) return null;

  context.fillStyle = photographed ? '#193e36' : '#f2f0e8';
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (photographed) {
    context.textBaseline = 'middle';
    context.fillStyle = '#a8c56d';
    context.font = '900 104px Arial, sans-serif';
    context.fillText(String(pavilionNumber).padStart(2, '0'), 18, 70);
    context.fillStyle = '#eceee6';
    if (pavilionNumber === 5) {
      context.font = '800 43px Arial, sans-serif';
      context.fillText(activity.toLocaleUpperCase('pt-BR'), 152, 59, 340);
      context.font = '600 23px Arial, sans-serif';
      context.fillText('FLORISTERÍAS', 154, 99, 336);
    } else {
      context.font = '700 25px Arial, sans-serif';
      context.fillText('PAVILHÃO', 166, 35);
      context.font = '800 39px Arial, sans-serif';
      context.fillText('COMÉRCIO', 166, 84, 324);
    }
  } else {
  context.fillStyle = '#173f2d';
  context.fillRect(0, 0, 18, canvas.height);
  context.fillStyle = '#d8ad37';
  context.fillRect(18, 0, 10, canvas.height);
  context.textBaseline = 'middle';
  context.fillStyle = '#173f2d';
  context.font = '900 74px Arial, sans-serif';
  context.fillText(`PAVILHÃO ${pavilionNumber}`, 62, 76);
  context.fillStyle = '#5a6660';
  context.font = '700 29px Arial, sans-serif';
  context.fillText(activity.toLocaleUpperCase('pt-BR'), 66, 139);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  return texture;
}

function PavilionIdentity({
  number,
  activity,
  position,
  width,
  photographed = false,
  rotation = [0, 0, 0],
  supportDepth = 0,
  supportAnchorY = 0,
  publicIdentifier,
}: {
  number: number;
  activity: string;
  position: Vector3Tuple;
  width: number;
  photographed?: boolean;
  rotation?: Vector3Tuple;
  supportDepth?: number;
  supportAnchorY?: number;
  publicIdentifier: string;
}) {
  const texture = useMemo(() => createIdentityTexture(number, activity, photographed), [activity, number, photographed]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: texture ? '#ffffff' : '#f2f0e8',
    map: texture,
    roughness: 0.62,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }), [texture]);
  const frameGeometry = useMemo(() => {
    if (!photographed) return new THREE.BoxGeometry(width + 0.1, width * 0.25 + 0.1, 0.07).translate(0, 0, -0.035);
    const height = width / 4;
    const border = height * 0.035, depth = height * 0.075, gap = height * 0.01;
    const parts = [new THREE.BoxGeometry(width + border * 2, height + border * 2, depth).translate(0, 0, -gap - depth / 2)];
    const bracketDepth = supportDepth - depth - gap;
    if (bracketDepth > 0) for (const side of [-1, 1]) parts.push(new THREE.BoxGeometry(height * 0.05, height * 0.32, bracketDepth)
      .translate(side * width * 0.34, supportAnchorY, -(supportDepth + depth + gap) / 2));
    const geometry = mergeGeometries(parts, false)!;
    parts.forEach(part => part.dispose());
    return geometry;
  }, [photographed, supportAnchorY, supportDepth, width]);
  const faceGeometry = useMemo(() => new THREE.PlaneGeometry(width, width * 0.25), [width]);
  const frameMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4d5654', roughness: 0.62, metalness: 0.16 }), []);

  useEffect(() => () => {
    texture?.dispose();
    material.dispose();
  }, [material, texture]);
  useEffect(() => () => frameGeometry.dispose(), [frameGeometry]);
  useEffect(() => () => faceGeometry.dispose(), [faceGeometry]);
  useEffect(() => () => frameMaterial.dispose(), [frameMaterial]);

  return (
    <group name={`pavilion-identity:${publicIdentifier}`} position={position} rotation={rotation} raycast={NO_RAYCAST} dispose={null}>
      <mesh name="pavilion-identity-support" geometry={frameGeometry} material={frameMaterial} castShadow dispose={null} />
      <mesh name="pavilion-identity-face" geometry={faceGeometry} material={material} dispose={null} />
    </group>
  );
}

function GableRoofAcrossX({
  centerX,
  width,
  depth,
  eaveY,
  ridgeY,
  thickness,
  materials,
  ridgeVent = false,
}: {
  centerX: number;
  width: number;
  depth: number;
  eaveY: number;
  ridgeY: number;
  thickness: number;
  materials: CommercialPavilionMaterials;
  ridgeVent?: boolean;
}) {
  const rise = Math.max(0.12, ridgeY - eaveY);
  const halfSpan = width / 2;
  const slopeLength = Math.hypot(halfSpan, rise);
  const angle = Math.atan2(rise, halfSpan);
  const plates = useMemo<InstanceTransform[]>(() => [
    {
      position: [centerX - width / 4, eaveY + rise / 2, 0],
      scale: [slopeLength + 0.06, thickness, depth],
      rotation: [0, 0, angle],
    },
    {
      position: [centerX + width / 4, eaveY + rise / 2, 0],
      scale: [slopeLength + 0.06, thickness, depth],
      rotation: [0, 0, -angle],
    },
  ], [angle, centerX, depth, eaveY, rise, slopeLength, thickness, width]);

  return (
    <>
      <PavilionInstances material={materials.roof} items={plates} castShadow receiveShadow />
      <mesh position={[centerX, ridgeY + thickness * 0.45, 0]} material={materials.metal} raycast={NO_RAYCAST} castShadow>
        <boxGeometry args={[0.12, thickness * 1.15, depth + 0.03]} />
      </mesh>
      {ridgeVent && (
        <group position={[centerX, ridgeY + 0.13, 0]} raycast={NO_RAYCAST}>
          <mesh material={materials.dark} castShadow>
            <boxGeometry args={[Math.min(width * 0.2, 0.62), 0.18, depth * 0.72]} />
          </mesh>
          <mesh position={[0, 0.12, 0]} material={materials.roof} castShadow>
            <boxGeometry args={[Math.min(width * 0.28, 0.78), 0.07, depth * 0.78]} />
          </mesh>
        </group>
      )}
    </>
  );
}

function GableRoofAcrossZ({
  width,
  depth,
  eaveY,
  ridgeY,
  thickness,
  materials,
}: {
  width: number;
  depth: number;
  eaveY: number;
  ridgeY: number;
  thickness: number;
  materials: CommercialPavilionMaterials;
}) {
  const rise = Math.max(0.12, ridgeY - eaveY);
  const halfSpan = depth / 2;
  const slopeLength = Math.hypot(halfSpan, rise);
  const angle = Math.atan2(rise, halfSpan);
  const plates = useMemo<InstanceTransform[]>(() => [
    {
      position: [0, eaveY + rise / 2, -depth / 4],
      scale: [width, thickness, slopeLength + 0.06],
      rotation: [-angle, 0, 0],
    },
    {
      position: [0, eaveY + rise / 2, depth / 4],
      scale: [width, thickness, slopeLength + 0.06],
      rotation: [angle, 0, 0],
    },
  ], [angle, depth, eaveY, rise, slopeLength, thickness, width]);

  return (
    <>
      <PavilionInstances material={materials.roof} items={plates} castShadow receiveShadow />
      <mesh position={[0, ridgeY + thickness * 0.45, 0]} material={materials.metal} raycast={NO_RAYCAST} castShadow>
        <boxGeometry args={[width + 0.03, thickness * 1.15, 0.12]} />
      </mesh>
    </>
  );
}

function PavilionRoof({
  layout,
  materials,
  showDetail,
}: {
  layout: CommercialPavilionLayout;
  materials: CommercialPavilionMaterials;
  showDetail: boolean;
}) {
  const { roof } = layout.exterior;

  if (layout.publicIdentifier === 'B1') {
    return (
      <>
        <GableRoofAcrossZ {...roof} materials={materials} />
        {showDetail && (
          <mesh position={[0, roof.eaveY + roof.rise * 0.58, 0]} material={materials.glass} raycast={NO_RAYCAST}>
            <boxGeometry args={[roof.width * 0.42, 0.025, roof.depth * 0.13]} />
          </mesh>
        )}
      </>
    );
  }

  if (layout.publicIdentifier === 'B2' || layout.publicIdentifier === 'B6') {
    const sectionCount = layout.publicIdentifier === 'B2' ? 2 : 3;
    const sectionWidth = roof.width / sectionCount;
    return (
      <>
        {Array.from({ length: sectionCount }, (_, index) => {
          const centerX = -roof.width / 2 + sectionWidth * (index + 0.5);
          return (
            <group key={centerX}>
              <GableRoofAcrossX
                centerX={centerX}
                width={sectionWidth * 0.96}
                depth={roof.depth}
                eaveY={roof.eaveY}
                ridgeY={roof.ridgeY - (layout.publicIdentifier === 'B2' ? index * 0.035 : 0)}
                thickness={roof.thickness}
                materials={materials}
              />
            </group>
          );
        })}
      </>
    );
  }

  if (layout.publicIdentifier === 'B3') {
    const sectionCount = 4;
    const sectionWidth = roof.width / sectionCount;
    const slopeLength = Math.hypot(sectionWidth, roof.rise);
    const angle = Math.atan2(roof.rise, sectionWidth);
    return (
      <>
        {Array.from({ length: sectionCount }, (_, index) => {
          const centerX = -roof.width / 2 + sectionWidth * (index + 0.5);
          const highEdgeX = centerX + sectionWidth / 2 - 0.035;
          return (
            <group key={centerX}>
              <mesh
                position={[centerX, roof.eaveY + roof.rise / 2, 0]}
                rotation={[0, 0, -angle]}
                material={materials.roof}
                raycast={NO_RAYCAST}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[slopeLength + 0.05, roof.thickness, roof.depth]} />
              </mesh>
              <mesh
                position={[highEdgeX, roof.eaveY + roof.rise * 0.54, 0]}
                material={showDetail ? materials.glass : materials.metal}
                raycast={NO_RAYCAST}
              >
                <boxGeometry args={[0.055, roof.rise * 0.82, roof.depth * 0.94]} />
              </mesh>
            </group>
          );
        })}
      </>
    );
  }

  if (layout.publicIdentifier === 'B5') {
    const rise = roof.ridgeY - roof.eaveY;
    const slopeLength = Math.hypot(roof.width, rise);
    const angle = Math.atan2(rise, roof.width);
    return (
      <>
        <mesh
          position={[0, roof.eaveY + rise / 2, 0]}
          rotation={[0, 0, -angle]}
          material={materials.roof}
          raycast={NO_RAYCAST}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[slopeLength + 0.08, roof.thickness, roof.depth]} />
        </mesh>
        <mesh position={[roof.width * 0.44, roof.ridgeY - 0.08, 0]} material={materials.glass} raycast={NO_RAYCAST}>
          <boxGeometry args={[0.08, 0.28, roof.depth * 0.78]} />
        </mesh>
        <mesh position={[roof.width * 0.48, roof.ridgeY + 0.03, 0]} material={materials.metal} raycast={NO_RAYCAST} castShadow>
          <boxGeometry args={[0.08, 0.1, roof.depth]} />
        </mesh>
      </>
    );
  }

  return (
    <GableRoofAcrossX
      centerX={0}
      width={roof.width}
      depth={roof.depth}
      eaveY={roof.eaveY}
      ridgeY={roof.ridgeY}
      thickness={roof.thickness}
      materials={materials}
      ridgeVent={layout.publicIdentifier === 'B4'}
    />
  );
}

function wallSegmentsAroundEntrances(
  layout: CommercialPavilionLayout,
  entrances: CommercialPavilionLayout['exterior']['facade']['entrances'],
  wallZ: number,
  visibleHeight = layout.exterior.shell.height,
): InstanceTransform[] {
  const { shell, slab } = layout.exterior;
  const wallHeight = Math.min(
    visibleHeight,
    Math.max(0.2, entrances[0]?.height ?? visibleHeight),
  );
  const ranges = entrances
    .map((entrance) => [entrance.centerX - entrance.width / 2, entrance.centerX + entrance.width / 2] as const)
    .sort(([left], [right]) => left - right);
  const pieces: InstanceTransform[] = [];
  let cursor = -shell.width / 2;
  ranges.forEach(([left, right]) => {
    if (left - cursor > 0.045) {
      pieces.push({
        position: [(cursor + left) / 2, slab.height + wallHeight / 2, wallZ],
        scale: [left - cursor, wallHeight, 0.1],
      });
    }
    cursor = right;
  });
  if (shell.width / 2 - cursor > 0.045) {
    pieces.push({
      position: [(cursor + shell.width / 2) / 2, slab.height + wallHeight / 2, wallZ],
      scale: [shell.width / 2 - cursor, wallHeight, 0.1],
    });
  }
  const upperHeight = visibleHeight - wallHeight;
  if (upperHeight > 0.045) {
    pieces.push({
      position: [0, slab.height + wallHeight + upperHeight / 2, wallZ],
      scale: [shell.width, upperHeight, 0.1],
    });
  }
  return pieces;
}

function wallSegmentsAroundSideEntrances(
  layout: CommercialPavilionLayout,
  entrances: CommercialPavilionLayout['exterior']['facade']['leftEntrances'],
  wallX: number,
  visibleHeight = layout.exterior.shell.height,
): InstanceTransform[] {
  const { shell, slab } = layout.exterior;
  const wallHeight = Math.min(
    visibleHeight,
    Math.max(0.2, entrances[0]?.height ?? visibleHeight),
  );
  const ranges = entrances
    .map((entrance) => [entrance.centerZ - entrance.depth / 2, entrance.centerZ + entrance.depth / 2] as const)
    .sort(([near], [far]) => near - far);
  const pieces: InstanceTransform[] = [];
  let cursor = -shell.depth / 2;
  ranges.forEach(([near, far]) => {
    if (near - cursor > 0.045) {
      pieces.push({
        position: [wallX, slab.height + wallHeight / 2, (cursor + near) / 2],
        scale: [0.1, wallHeight, near - cursor],
      });
    }
    cursor = far;
  });
  if (shell.depth / 2 - cursor > 0.045) {
    pieces.push({
      position: [wallX, slab.height + wallHeight / 2, (cursor + shell.depth / 2) / 2],
      scale: [0.1, wallHeight, shell.depth / 2 - cursor],
    });
  }
  const upperHeight = visibleHeight - wallHeight;
  if (upperHeight > 0.045) {
    pieces.push({
      position: [wallX, slab.height + wallHeight + upperHeight / 2, 0],
      scale: [0.1, upperHeight, shell.depth],
    });
  }
  return pieces;
}

function facadeWallSegments(layout: CommercialPavilionLayout): InstanceTransform[] {
  return wallSegmentsAroundEntrances(
    layout,
    layout.exterior.facade.entrances,
    layout.exterior.facade.frontZ,
  );
}

function rearWallSegments(
  layout: CommercialPavilionLayout,
  visibleHeight = layout.exterior.shell.height,
): InstanceTransform[] {
  return wallSegmentsAroundEntrances(
    layout,
    layout.exterior.facade.rearEntrances,
    layout.exterior.shell.backZ,
    visibleHeight,
  );
}

function PavilionShell({
  layout,
  materials,
  showDetail,
  cutaway,
}: {
  layout: CommercialPavilionLayout;
  materials: CommercialPavilionMaterials;
  showDetail: boolean;
  cutaway: boolean;
}) {
  const { slab, shell, facade, structure } = layout.exterior;
  const wallThickness = Math.max(0.08, structure.columnSize * 0.64);
  const envelope = useMemo<InstanceTransform[]>(() => {
    if (!cutaway) {
      return [
        ...rearWallSegments(layout),
        ...wallSegmentsAroundSideEntrances(
          layout,
          facade.leftEntrances,
          -shell.width / 2 + wallThickness / 2,
        ),
        ...wallSegmentsAroundSideEntrances(
          layout,
          facade.rightEntrances,
          shell.width / 2 - wallThickness / 2,
        ),
        ...facadeWallSegments(layout),
      ];
    }
    const cutawayHeight = Math.min(0.5, shell.height * 0.22);
    return [
      ...wallSegmentsAroundEntrances(
        layout,
        facade.rearEntrances,
        shell.backZ,
        cutawayHeight,
      ),
      ...wallSegmentsAroundEntrances(
        layout,
        facade.entrances,
        facade.frontZ,
        cutawayHeight,
      ),
      ...wallSegmentsAroundSideEntrances(
        layout,
        facade.leftEntrances,
        -shell.width / 2 + wallThickness / 2,
        cutawayHeight,
      ),
      ...wallSegmentsAroundSideEntrances(
        layout,
        facade.rightEntrances,
        shell.width / 2 - wallThickness / 2,
        cutawayHeight,
      ),
    ];
  }, [
    cutaway,
    facade.entrances,
    facade.frontZ,
    facade.leftEntrances,
    facade.rearEntrances,
    facade.rightEntrances,
    layout,
    shell,
    wallThickness,
  ]);
  const doors = useMemo<InstanceTransform[]>(() => cutaway ? [] : [
    ...facade.entrances,
    ...facade.rearEntrances,
    ...facade.leftEntrances,
    ...facade.rightEntrances,
  ].map((entrance) => ({
    position: entrance.edge === 'front' || entrance.edge === 'rear'
      ? [
          entrance.centerX,
          entrance.centerY,
          entrance.centerZ + (entrance.edge === 'rear' ? 0.065 : -0.065),
        ]
      : [
          entrance.centerX + (entrance.edge === 'left' ? 0.065 : -0.065),
          entrance.centerY,
          entrance.centerZ,
        ],
    scale: entrance.edge === 'front' || entrance.edge === 'rear'
      ? [entrance.width * 0.92, entrance.height * 0.94, entrance.depth]
      : [entrance.width, entrance.height * 0.94, entrance.depth * 0.92],
  })), [
    cutaway,
    facade.entrances,
    facade.leftEntrances,
    facade.rearEntrances,
    facade.rightEntrances,
  ]);
  const frontColumns = useMemo<InstanceTransform[]>(() => {
    if (cutaway) return [];
    const columns = [
      -shell.width / 2 + structure.columnSize / 2,
      ...facade.dividerXs,
      shell.width / 2 - structure.columnSize / 2,
    ];
    return columns.map((x) => ({
      position: [x, structure.columnCenterY, facade.frontZ + 0.045],
      scale: [structure.columnSize, structure.columnHeight, structure.columnSize],
    }));
  }, [cutaway, facade.dividerXs, facade.frontZ, shell.width, structure]);
  const sideColumns = useMemo<InstanceTransform[]>(() => {
    if (!showDetail || cutaway) return [];
    const zValues = structure.columnZs.filter((_, index) => index > 0 && index < structure.columnZs.length - 1);
    return zValues.flatMap((z) => ([-1, 1] as const).flatMap((side) => {
      const sideEntrances = side < 0 ? facade.leftEntrances : facade.rightEntrances;
      if (sideEntrances.some((entrance) => (
        Math.abs(z - entrance.centerZ) < entrance.depth / 2 + structure.columnSize
      ))) return [];
      return [{
        position: [side * (shell.width / 2 - structure.columnSize / 2), structure.columnCenterY, z],
        scale: [structure.columnSize, structure.columnHeight, structure.columnSize],
      }];
    }));
  }, [
    cutaway,
    facade.leftEntrances,
    facade.rightEntrances,
    shell.width,
    showDetail,
    structure,
  ]);
  const canopies = useMemo<InstanceTransform[]>(() => cutaway ? [] : facade.entrances.map((entrance) => ({
    position: [
      entrance.centerX,
      entrance.centerY + entrance.height / 2 + 0.08,
      facade.frontZ + (layout.publicIdentifier === 'B1' ? 0.28 : 0.2),
    ],
    scale: [
      entrance.width * (layout.publicIdentifier === 'B1' ? 1.22 : 1.08),
      0.1,
      layout.publicIdentifier === 'B1' ? 0.62 : 0.42,
    ],
  })), [cutaway, facade.frontZ, facade.entrances, layout.publicIdentifier]);

  return (
    <>
      <mesh
        position={[0, slab.centerY, 0]}
        material={materials.platform}
        raycast={NO_RAYCAST}
        receiveShadow
        castShadow
      >
        <boxGeometry args={[slab.width, slab.height, slab.depth]} />
      </mesh>
      <PavilionInstances material={materials.wall} items={envelope} castShadow receiveShadow />
      <PavilionInstances material={materials.dark} items={doors} receiveShadow />
      <PavilionInstances material={materials.trim} items={frontColumns} castShadow receiveShadow />
      <PavilionInstances material={materials.trim} items={sideColumns} castShadow receiveShadow />
      <PavilionInstances material={materials.accent} items={canopies} castShadow receiveShadow />
      {!cutaway && facade.centralMass && (
        <mesh
          position={[facade.centralMass.centerX, facade.centralMass.centerY, facade.centralMass.centerZ]}
          material={materials.trim}
          raycast={NO_RAYCAST}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[
            facade.centralMass.width,
            facade.centralMass.height,
            facade.centralMass.depth,
          ]} />
        </mesh>
      )}
    </>
  );
}

function PavilionDetail({
  layout,
  materials,
}: {
  layout: CommercialPavilionLayout;
  materials: CommercialPavilionMaterials;
}) {
  const { facade, shell } = layout.exterior;
  const louvers = useMemo<InstanceTransform[]>(() => {
    const count = layout.publicIdentifier === 'B4' ? 7 : layout.publicIdentifier === 'B3' ? 8 : 5;
    return Array.from({ length: count }, (_, index) => ({
      position: [
        -shell.width * 0.34 + (shell.width * 0.68 * index) / Math.max(1, count - 1),
        shell.height * 0.72,
        shell.backZ - 0.065,
      ] as Vector3Tuple,
      scale: [Math.max(0.12, shell.width * 0.045), 0.04, 0.035] as Vector3Tuple,
    }));
  }, [layout.publicIdentifier, shell]);
  const bollards = useMemo<InstanceTransform[]>(() => facade.entrances.flatMap((entrance) => ([
    {
      position: [entrance.centerX - entrance.width * 0.42, 0.2, facade.frontZ + 0.35] as Vector3Tuple,
      scale: [0.07, 0.38, 0.07] as Vector3Tuple,
    },
    {
      position: [entrance.centerX + entrance.width * 0.42, 0.2, facade.frontZ + 0.35] as Vector3Tuple,
      scale: [0.07, 0.38, 0.07] as Vector3Tuple,
    },
  ])), [facade]);

  return (
    <>
      <PavilionInstances material={materials.dark} items={louvers} />
      <PavilionInstances material={materials.metal} items={bollards} castShadow />
    </>
  );
}

export const CommercialPavilion = memo(function CommercialPavilion({
  publicIdentifier,
  bounds,
  height,
  materials,
  showDetail,
  showFocusDetail,
  moduleStateById,
  exteriorLift = 0,
}: {
  publicIdentifier: string;
  bounds: StrategicLandmarkBounds;
  height: number;
  materials: CommercialPavilionMaterials;
  showDetail: boolean;
  showFocusDetail: boolean;
  moduleStateById?: ReadonlyMap<string, CommercialPavilionModuleVisualState>;
  exteriorLift?: number;
}) {
  const definition = resolveCommercialPavilionDefinition({ publicIdentifier });
  const architecture = resolvePavilionArchitecture2026(publicIdentifier);
  const modulePlan = showFocusDetail ? readPavilionPlan(publicIdentifier) : null;
  const openings = definition && exteriorOpenings[definition.publicIdentifier] as CommercialPavilionOfficialAccessPlan | null;
  const layout = useMemo(() => definition
    ? createCommercialPavilionLayout(bounds, definition, height, modulePlan ?? openings)
    : null, [bounds, definition, height, modulePlan, openings]);
  const textures = useMemo(() => ({
    concrete: architecture ? null : createCommercialPavilionTexture('concrete'),
    zinc: architecture ? null : createCommercialPavilionTexture('zinc'),
  }), [architecture]);

  // Program-defining maps must be installed before the scene warmup sibling's
  // layout effect. Installing them passively compiled five cold variants in
  // the first presented draw on the measured renderer.
  useLayoutEffect(() => {
    // Photographed buildings have a single dedicated material/texture owner.
    // Do not let the legacy shell install or clear maps owned by that library.
    if (architecture) return;
    materials.wall.bumpMap = textures.concrete;
    materials.wall.bumpScale = 0.012;
    materials.roof.map = textures.zinc;
    materials.roof.bumpMap = textures.zinc;
    materials.roof.bumpScale = 0.008;
    // Weathered galvanised sheet: a touch more sheen so ridges catch the 24°
    // key and roofs stop reading as flat paint. Colours are untouched.
    materials.roof.roughness = 0.58;
    materials.roof.metalness = 0.26;
    materials.platform.bumpMap = textures.concrete;
    materials.platform.bumpScale = 0.01;
    materials.wall.needsUpdate = true;
    materials.roof.needsUpdate = true;
    materials.platform.needsUpdate = true;
    return () => {
      materials.wall.bumpMap = null;
      materials.roof.map = null;
      materials.roof.bumpMap = null;
      materials.platform.bumpMap = null;
      textures.concrete?.dispose();
      textures.zinc?.dispose();
    };
  }, [architecture, materials, textures]);

  if (!definition || !layout) return null;
  const identityWidth = THREE.MathUtils.clamp(
    definition.pavilionNumber === 14 ? layout.width * 0.24 : layout.exterior.facade.entrances[0].width * 0.86,
    0.92,
    2.55,
  );
  const identityX = definition.pavilionNumber === 13 ? -layout.width * 0.22 : 0;
  const identityY = definition.pavilionNumber === 14
    ? Math.min(layout.height * 0.72, layout.exterior.facade.centralMass?.height ?? layout.height * 0.72)
    : Math.min(layout.exterior.roof.eaveY - 0.18, layout.height * 0.73);
  const architecturalSign = architecture ? pavilionArchitectureSignPose(layout) : null;

  return (
    <group position={[0, showFocusDetail ? 0 : exteriorLift, 0]} dispose={null}>
      {(!architecture || showFocusDetail) && <PavilionShell
          layout={layout}
          materials={materials}
          showDetail={showDetail}
          cutaway={showFocusDetail}
        />}
      {architecture && <PhotoReferencedPavilion layout={layout} materials={materials} showDetail={showDetail} cutaway={showFocusDetail} foundationDepth={exteriorLift} />}
      {!architecture && !showFocusDetail && <PavilionRoof layout={layout} materials={materials} showDetail={showDetail} />}
      {!architecture && showDetail && !showFocusDetail && <PavilionDetail layout={layout} materials={materials} />}
      {showFocusDetail && modulePlan && (
        <CommercialPavilionModuleLayer
          layout={layout}
          plan={modulePlan}
          mode="cutaway"
          moduleStateById={moduleStateById}
        />
      )}
      {(showDetail || Boolean(architecture)) && !showFocusDetail && (
        <PavilionIdentity
          publicIdentifier={publicIdentifier}
          number={definition.pavilionNumber}
          activity={definition.activity}
          width={architecturalSign?.width ?? identityWidth}
          photographed={Boolean(architecture)}
          rotation={architecturalSign?.rotation}
          supportDepth={architecturalSign?.supportDepth}
          supportAnchorY={architecturalSign?.supportAnchorY}
          position={architecturalSign?.position ?? [
            identityX,
            identityY,
            layout.exterior.facade.frontZ + 0.125 + (layout.exterior.facade.centralMass?.depth ?? 0) * 0.48,
          ]}
        />
      )}
    </group>
  );
});
