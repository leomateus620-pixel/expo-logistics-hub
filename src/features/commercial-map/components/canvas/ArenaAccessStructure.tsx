import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_FRONT_LAYOUT, sourceBoundsToLocal } from '../../data/parkEnvironment';
import { ARENA_TERRAIN_TOP_ELEVATION } from '../../data/arenaTerrain';
import {
  ARENA_ACCESS_REFERENCE,
  arenaLatticeDiagonals,
  createArenaAccessLayout,
  type ArenaAccessBox,
  type ArenaAccessSegment,
} from '../../utils/arenaAccessStructure';
import { disposeInstancedMesh } from '../../utils/instancedMeshDisposal';

import { createArenaRails } from './arenaRails';
import { arenaSurface } from './arenaSurface';

const NO_RAYCAST = () => undefined;
const UNIT_X = new THREE.Vector3(1, 0, 0);

interface InstancedTransform {
  matrix: THREE.Matrix4;
}

function boxMatrix(box: ArenaAccessBox) {
  const object = new THREE.Object3D();
  object.position.set(...box.position);
  object.rotation.set(...(box.rotation ?? [0, 0, 0]));
  object.scale.set(...box.scale);
  object.updateMatrix();
  return object.matrix.clone();
}

function beamMatrix(item: ArenaAccessSegment) {
  const start = new THREE.Vector3(...item.start);
  const end = new THREE.Vector3(...item.end);
  const direction = end.clone().sub(start);
  const length = Math.max(0.001, direction.length());
  const quaternion = new THREE.Quaternion().setFromUnitVectors(UNIT_X, direction.normalize());
  return new THREE.Matrix4().compose(
    start.add(end).multiplyScalar(0.5),
    quaternion,
    new THREE.Vector3(length, item.thickness, item.thickness),
  );
}

// X follows the member, Y spans the opening and Z points across the
// passage. Sharing this mesh keeps the V legs open without a draw per bar.
function createArenaLattice(reduced: boolean) {
  const parts: THREE.BoxGeometry[] = [];
  const count = arenaLatticeDiagonals(reduced);
  // Seat both chords on the same base plate.
  parts.push(new THREE.BoxGeometry(.036, 1.18, .8).translate(-.482, 0, 0));
  for (const side of [-1, 1]) {
    parts.push(new THREE.BoxGeometry(1, .17, .36).translate(0, side * .415, 0));
  }
  // Construct diagonals in a nominal 14:1 frame to preserve their gauge.
  for (let i = 0; i < count; i++) {
    const run = 14 / count;
    const angle = Math.atan2(i % 2 ? -.83 : .83, run);
    parts.push(new THREE.BoxGeometry(Math.hypot(run, .83), .11, .22)
      .rotateZ(angle).scale(1 / 14, 1, 1).translate((i + .5) / count - .5, 0, 0));
  }
  const geometry = mergeGeometries(parts)!;
  parts.forEach(p => p.dispose());
  return geometry;
}

function latticeMatrix(item: ArenaAccessSegment) {
  const start = new THREE.Vector3(...item.start);
  const end = new THREE.Vector3(...item.end);
  const along = end.clone().sub(start);
  const across = new THREE.Vector3(0, -along.z, along.y).setLength(item.thickness);
  const matrix = new THREE.Matrix4().makeBasis(along, across, new THREE.Vector3(item.thickness, 0, 0));
  return matrix.setPosition(start.lerp(end, .5));
}

function InstancedBoxes({
  name,
  items,
  material,
  geometry,
  castShadow = false,
  receiveShadow = false,
}: {
  name: string;
  items: readonly InstancedTransform[];
  material: THREE.Material;
  geometry: THREE.BufferGeometry;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    items.forEach(({ matrix }, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [geometry, items, material]);
  const setMesh = useCallback((next: THREE.InstancedMesh | null) => {
    if (ref.current && ref.current !== next) disposeInstancedMesh(ref.current);
    ref.current = next;
  }, []);
  if (!items.length) return null;
  return (
    <instancedMesh
      ref={setMesh}
      name={name}
      args={[geometry, material, items.length]}
      count={items.length}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled
      raycast={NO_RAYCAST}
      userData={ARENA_ACCESS_REFERENCE}
      dispose={null}
    />
  );
}

function opacityMaterial(
  color: string,
  roughness: number,
  metalness: number,
  opacity: number,
) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    transparent: opacity < 0.999,
    opacity,
    depthWrite: opacity > 0.94,
  });
}

export const ArenaAccessStructure = memo(function ArenaAccessStructure({
  reducedGraphics,
  opacity,
}: {
  reducedGraphics: boolean;
  opacity: number;
}) {
  const { gl, invalidate } = useThree();
  const bounds = useMemo(
    () => sourceBoundsToLocal(ARENA_FRONT_LAYOUT.accessCanopy.sourceBounds),
    [],
  );
  const layout = useMemo(
    () => createArenaAccessLayout(bounds, ARENA_TERRAIN_TOP_ELEVATION, reducedGraphics),
    [bounds, reducedGraphics],
  );
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const lattice = useMemo(() => createArenaLattice(reducedGraphics), [reducedGraphics]);
  useEffect(() => () => lattice.dispose(), [lattice]);
  const rails = useMemo(() => createArenaRails(layout, reducedGraphics), [layout, reducedGraphics]);
  useEffect(() => () => rails.dispose(), [rails]);
  const normalizedOpacity = THREE.MathUtils.clamp(opacity, 0, 1);
  const materials = useMemo(() => ({
    roof: arenaSurface(opacityMaterial('#b8b8b1', .84, .06, normalizedOpacity), 'sheet', reducedGraphics),
    light: arenaSurface(opacityMaterial('#e6e2d6', .86, .02, normalizedOpacity), 'fascia', reducedGraphics),
    rails: opacityMaterial('#8b9294', .47, .42, normalizedOpacity),
    steel: opacityMaterial('#353c3f', 0.56, 0.12, normalizedOpacity),
  }), [normalizedOpacity, reducedGraphics]);

  const transforms = useMemo(() => {
    const forBoxes = (roles: readonly ArenaAccessBox['role'][]) => layout.boxes
      .filter((item) => roles.includes(item.role))
      .map((item) => ({ matrix: boxMatrix(item) }));
    return {
      // MiranteComplexGrounds covers the whole terrace, including this
      // footprint. PLATFORM and CONNECTOR still inform pedestrian collision.
      roof: forBoxes(['ROOF']),
      light: forBoxes(['FASCIA', 'SIDE_WALL']),
      supports: [
        ...layout.segments.filter(s => s.role === 'V_SUPPORT').map(s => ({ matrix: latticeMatrix(s) })),
        ...layout.boxes.filter(b => b.role === 'COLUMN').map(({position: [x,y,z], scale: [width,height]}) => ({
          matrix: latticeMatrix({id: 'column', role: 'V_SUPPORT', thickness: width,
            start: [x, y - height / 2, z], end: [x, y + height / 2, z]}),
        })),
      ],
      steel: layout.segments.filter(s => s.role === 'ROOF_TRUSS' || s.role === 'LONGITUDINAL_TRUSS').map((item) => ({ matrix: beamMatrix(item) })),
    };
  }, [layout]);

  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate, layout, opacity]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => {
    Object.values(materials).forEach((material) => material.dispose());
  }, [materials]);

  const castShadow = !reducedGraphics && normalizedOpacity > 0.72;
  return (
    <group
      name="conexao-coberta-escadaria-arena"
      position={[bounds.centerX, 0, bounds.centerZ]}
      raycast={NO_RAYCAST}
      userData={ARENA_ACCESS_REFERENCE}
      dispose={null}
    >
      <InstancedBoxes
        name="cobertura-corrugada-conexao-arena"
        items={transforms.roof}
        material={materials.roof}
        geometry={geometry}
        castShadow={castShadow}
        receiveShadow
      />
      <InstancedBoxes
        name="fascia-e-parede-lateral-conexao-arena"
        items={transforms.light}
        material={materials.light}
        geometry={geometry}
        castShadow={castShadow}
        receiveShadow
      />
      <mesh
        name="guarda-corpo-e-bicicletarios-conexao-arena"
        geometry={rails}
        material={materials.rails}
        receiveShadow
        raycast={NO_RAYCAST}
        userData={ARENA_ACCESS_REFERENCE}
        dispose={null}
      />
      <InstancedBoxes
        name="trelicas-conexao-arena"
        items={transforms.steel}
        material={materials.steel}
        geometry={geometry}
        receiveShadow
      />
      <InstancedBoxes
        name="apoios-v-e-trelicas-conexao-arena"
        items={transforms.supports}
        material={materials.steel}
        geometry={lattice}
        receiveShadow
        castShadow={castShadow}
      />
    </group>
  );
});
