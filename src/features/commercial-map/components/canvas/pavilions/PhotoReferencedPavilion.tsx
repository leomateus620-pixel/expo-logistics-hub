import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { CommercialPavilionMaterials } from '../CommercialPavilion';
import type { CommercialPavilionLayout } from '../../../utils/commercialPavilions';
import { disposeInstancedMesh } from '../../../utils/instancedMeshDisposal';
import {
  createPavilionArchitectureLayout,
  type PavilionArchitectureInstance,
  type PavilionArchitectureMaterial,
  type PavilionArchitectureLayout,
} from '../../../utils/pavilionArchitectureLayout';
import { PavilionGroundInterfaces } from './PavilionGroundInterfaces';
import { useThree } from '@react-three/fiber';
import { useParkAppearance } from '../../../state/parkAppearance';
import { useWarmParkTexture } from '../warmParkTextures';
import { retainPavilionFinish } from './PavilionArchitectureMaterials';

const NO_RAYCAST = () => undefined;
const SHADOW_MATERIALS = new Set<PavilionArchitectureMaterial>(['wall', 'trim', 'roof', 'brick', 'cladding']);

function ArchitectureInstances({ geometry, material, items, castShadow, finish }: {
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
  return <instancedMesh name={`pavilion-finish:${finish}`} ref={setMesh} args={[geometry, material, items.length]}
    castShadow={castShadow} receiveShadow raycast={NO_RAYCAST} dispose={null} />;
}

/** Combine the few boxes that share a finish with a gable or vent.
 * All other batches remain instanced. Positions stay local so both the
 * standard and Ultra finishes can project continuous metric coordinates. */
export function pavilionSurfaceBatches(architecture: PavilionArchitectureLayout, box: THREE.BoxGeometry) {
  const boxes = { ...architecture.batches };
  const groups = new Map<PavilionArchitectureMaterial, number[]>();
  for (const {material, vertices} of architecture.triangles) {
    const points = groups.get(material) ?? [];
    for (const point of vertices) points.push(...point);
    groups.set(material, points);
  }
  const point = new THREE.Vector3();
  const object = new THREE.Object3D();
  const index = box.index!;
  const surfaces = [...groups].map(([key, points]) => {
    for (const item of boxes[key] ?? []) {
      object.position.set(...item.position);
      object.rotation.set(...(item.rotation ?? [0, 0, 0]));
      object.scale.set(...item.scale);
      object.updateMatrix();
      for (let i = 0; i < index.count; i++) {
        point.fromBufferAttribute(box.attributes.position, index.getX(i)).applyMatrix4(object.matrix);
        points.push(point.x, point.y, point.z);
      }
    }
    delete boxes[key];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const uv = new Float32Array(points.length / 3 * 2);
    for (let i=0, j=0; i<points.length; i+=3) {
      uv[j++] = points[i];
      uv[j++] = points[i+1];
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return { key, geometry };
  });
  return { boxes, surfaces };
}

/** Static architectural shell, reused by the real exterior renderer and QA. */
export const PhotoReferencedPavilion = memo(function PhotoReferencedPavilion({ layout, materials, showDetail, cutaway, foundationDepth = 0 }: {
  layout: CommercialPavilionLayout;
  materials: CommercialPavilionMaterials;
  showDetail: boolean;
  cutaway: boolean;
  foundationDepth?: number;
}) {
  const architecture = useMemo(() => createPavilionArchitectureLayout(layout, showDetail, foundationDepth), [layout, showDetail, foundationDepth]);
  const warm = useParkAppearance() === 'warm-natural';
  const metal = useWarmParkTexture('metal', warm && showDetail && !cutaway);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    if (!warm || cutaway) return;
    const { roof, wall, glass } = materials;
    const releases = [
      retainPavilionFinish(roof, {
        bumpScale: .0021, roughness: .61, metalness: .07,
        ...(metal && roof.map ? { map: metal, tileMetres: 1.6 } : {}),
      }),
      retainPavilionFinish(wall, { bumpScale: .0012, roughness: .94 }),
      retainPavilionFinish(glass, { roughness: .23 }),
    ];
    invalidate();
    return () => {
      releases.forEach(release => release());
      invalidate();
    };
  }, [warm, cutaway, materials, metal, invalidate]);
  const unitBoxGeometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const batches = useMemo(() => architecture && pavilionSurfaceBatches(architecture, unitBoxGeometry),
    [architecture, unitBoxGeometry]);
  useEffect(() => () => unitBoxGeometry.dispose(), [unitBoxGeometry]);
  useEffect(() => () => batches?.surfaces.forEach(item => item.geometry.dispose()), [batches]);
  if (!batches) return null;
  const materialFor = (key: PavilionArchitectureMaterial) => (materials as unknown as Record<string, typeof materials.wall | undefined>)[key] ?? materials.wall;
  return <group name={`architecture-2026:${layout.publicIdentifier}`} dispose={null}>
    {!cutaway && <>
      {(Object.entries(batches.boxes) as [PavilionArchitectureMaterial, PavilionArchitectureInstance[]][]).map(([key, items]) => (
        <ArchitectureInstances key={key} finish={key} geometry={unitBoxGeometry} material={materialFor(key)} items={items} castShadow={SHADOW_MATERIALS.has(key)} />
      ))}
      {batches.surfaces.map(item => <mesh key={item.key} name={`pavilion-finish:${item.key}`} geometry={item.geometry} material={materialFor(item.key)}
        castShadow receiveShadow raycast={NO_RAYCAST} dispose={null} />)}
    </>}
    <PavilionGroundInterfaces layout={layout} materials={materials} cutaway={cutaway} />
  </group>;
});
