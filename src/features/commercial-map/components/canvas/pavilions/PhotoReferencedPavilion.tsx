import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { CommercialPavilionMaterials } from '../CommercialPavilion';
import type { CommercialPavilionLayout } from '../../../utils/commercialPavilions';
import { disposeInstancedMesh } from '../../../utils/instancedMeshDisposal';
import {
  createPavilionArchitectureLayout,
  type PavilionArchitectureInstance,
  type PavilionArchitectureMaterial,
} from '../../../utils/pavilionArchitectureLayout';
import { pavilionSurfaceBatches } from './pavilionSurfaceBatches';
import { PavilionGroundInterfaces } from './PavilionGroundInterfaces';
import { useThree } from '@react-three/fiber';
import { useParkAppearance } from '../../../state/parkAppearance';
import { useWarmParkTexture } from '../warmParkTextures';
import { createPavilion3SheetMap, createRidgeVentilator } from './pavilionRoofDetails';
import { pavilionEntranceSlab } from '../../../utils/pavilionEntranceTrim';
import { retainPavilionFinish } from './PavilionArchitectureMaterials';

const NO_RAYCAST = () => undefined;
const SHADOW_MATERIALS = new Set<PavilionArchitectureMaterial>(['wall', 'trim', 'roof', 'brick', 'cladding']);

function ArchitectureInstances({ geometry, material, items, castShadow, finish, frameRanges, tints }: {
  frameRanges?: ReturnType<typeof pavilionSurfaceBatches>['frameRanges'];
  tints?: CommercialPavilionMaterials['frameTints'];
  finish: PavilionArchitectureMaterial;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: PavilionArchitectureInstance[];
  castShadow: boolean;
}) {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const setMesh = useCallback((next: THREE.InstancedMesh | null) => {
    if (mesh.current && mesh.current !== next) disposeInstancedMesh(mesh.current);
    mesh.current = next;
  }, []);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    const object = new THREE.Object3D();
    items.forEach((item, index) => {
      object.position.set(...item.position);
      object.scale.set(...item.scale);
      object.rotation.set(...(item.rotation ?? [0, 0, 0]));
      object.updateMatrix();
      mesh.current!.setMatrixAt(index, object.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingBox();
    mesh.current.computeBoundingSphere();
  }, [items]);
  useLayoutEffect(() => {
    const node = mesh.current;
    if (!node || !frameRanges || !tints) return;
    const neutral = new THREE.Color(1, 1, 1);
    for (let i = 0; i < items.length; i++) {
      node.setColorAt(i, i < frameRanges.metalAt ? neutral : i < frameRanges.accentAt ? tints.metal : tints.accent);
    }
    if (node.instanceColor) node.instanceColor.needsUpdate = true;
  }, [items, tints, frameRanges]);
  return <instancedMesh name={`pavilion-finish:${finish}`} ref={setMesh} args={[geometry, material, items.length]}
    castShadow={castShadow} receiveShadow raycast={NO_RAYCAST} dispose={null} />;
}

/** Static architectural shell, reused by the real exterior renderer and QA. */
export const PhotoReferencedPavilion = memo(function PhotoReferencedPavilion({ layout, materials, showDetail, cutaway, foundationDepth = 0 }: {
  layout: CommercialPavilionLayout;
  materials: CommercialPavilionMaterials;
  showDetail: boolean;
  cutaway: boolean;
  foundationDepth?: number;
}) {
  const architecture = useMemo(() => cutaway ? null : createPavilionArchitectureLayout(layout, showDetail, foundationDepth),
    [cutaway, layout, showDetail, foundationDepth]);
  const id = layout.publicIdentifier;
  const { width, depth } = layout.exterior.shell;
  const repaired = useMemo(() => id === 'B6' ? createPavilion3SheetMap(width, depth) : null, [id, width, depth]);
  const ventGeometry = useMemo(() => id === 'B4' || id === 'B6' ? createRidgeVentilator() : null, [id]);
  const marketFloor = useMemo(() => id === 'B10' && !cutaway ? pavilionEntranceSlab(layout) : null, [id, cutaway, layout]);
  useEffect(() => () => repaired?.map.dispose(), [repaired]);
  useEffect(() => () => ventGeometry?.dispose(), [ventGeometry]);
  useEffect(() => () => marketFloor?.dispose(), [marketFloor]);
  const warm = useParkAppearance() === 'warm-natural';
  const metal = useWarmParkTexture('metal', warm && showDetail && !cutaway && !repaired);
  const invalidate = useThree(state => state.invalidate);
  const shadows = useThree(state => state.gl.shadowMap);
  const lattice = layout.publicIdentifier === 'B4' || layout.publicIdentifier === 'B5';
  // The external pass caches depth. A detailed truss can enter or leave
  // without a change to the light, the viewport or the shadow window.
  useLayoutEffect(() => {
    if (!lattice) return;
    shadows.needsUpdate = true;
    invalidate();
    return () => { shadows.needsUpdate = true; };
  }, [lattice, cutaway, showDetail, shadows, invalidate]);
  useEffect(() => {
    if (!repaired || cutaway) return;
    const release = retainPavilionFinish(materials.roof, { ...repaired, roughness: .77, metalness: .04 });
    invalidate();
    return release;
  }, [repaired, cutaway, materials, invalidate]);
  useEffect(() => {
    if (!warm || cutaway) return;
    const { roof, wall, glass } = materials;
    const releases = [
      retainPavilionFinish(roof, {
        bumpScale: .0021, roughness: repaired ? .77 : .61, metalness: repaired ? .04 : .07,
        ...(!repaired && metal && roof.map ? { map: metal, tileMetres: 1.6 } : {}),
      }),
      retainPavilionFinish(wall, { bumpScale: .0012, roughness: .94 }),
      retainPavilionFinish(glass, { roughness: .23 }),
    ];
    invalidate();
    return () => {
      releases.forEach(release => release());
      invalidate();
    };
  }, [warm, cutaway, materials, metal, repaired, invalidate]);
  const unitBoxGeometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const batches = useMemo(() => architecture && pavilionSurfaceBatches(architecture, unitBoxGeometry),
    [architecture, unitBoxGeometry]);
  useEffect(() => () => unitBoxGeometry.dispose(), [unitBoxGeometry]);
  useEffect(() => () => batches?.surfaces.forEach(item => item.geometry.dispose()), [batches]);
  const materialFor = (key: PavilionArchitectureMaterial) => (materials as unknown as Record<string, typeof materials.wall | undefined>)[key] ?? materials.wall;
  return <group name={`architecture-2026:${layout.publicIdentifier}`} dispose={null}>
    {batches && <>
      {marketFloor && <mesh name="pavilion-finish:platform" geometry={marketFloor} material={materials.platform}
        receiveShadow raycast={NO_RAYCAST} dispose={null} />}
      {ventGeometry && architecture?.ventilators?.length ? <ArchitectureInstances finish="metal"
        geometry={ventGeometry} material={materials.metal} items={architecture.ventilators} castShadow /> : null}
      {(Object.entries(batches.boxes) as [PavilionArchitectureMaterial, PavilionArchitectureInstance[]][]).map(([key, items]) => (
        <ArchitectureInstances key={key} finish={key} frameRanges={key === 'trim' ? batches.frameRanges : undefined}
          tints={key === 'trim' ? materials.frameTints : undefined} geometry={unitBoxGeometry} material={materialFor(key)} items={items} castShadow={SHADOW_MATERIALS.has(key) || (lattice && key === 'metal')} />
      ))}
      {batches.surfaces.map(item => <mesh key={item.key} name={`pavilion-finish:${item.key}`} geometry={item.geometry} material={materialFor(item.key)}
        castShadow receiveShadow raycast={NO_RAYCAST} dispose={null} />)}
    </>}
    <PavilionGroundInterfaces layout={layout} materials={materials} cutaway={cutaway} floor={batches?.floor} />
  </group>;
});
