import { useNightMotion } from './useNightMotion';
import { useSceneVegetationEnabled } from './PublicScenePolicyContext';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { buildLateralResidentialRenderPlan, districtBatchesForDisplay, auditLateralResidentialRenderPlan, resolveResidentialDetailVisibility,
  type ResidentialBatchKind, type ResidentialRenderCell } from '../../utils/lateralResidentialGeometry';
import { createResidentialGround, createResidentialSharedAssets } from '../../utils/lateralResidentialAssets';

import { applyPavingFinish, createResidentialElevationGeometry, PAVING_PROGRAM_KEY } from '../../utils/residentialFrontageFinish';
import { applyParkSurfaceDetail } from './parkSurfaceMaterial';

const NO_RAYCAST = () => undefined;
const DETAIL = new Set<ResidentialBatchKind>(['detail', 'glass', 'solar']);
const VEGETATION = new Set<ResidentialBatchKind>(['trunk', 'canopy', 'palm']);
type Assets = ReturnType<typeof createResidentialSharedAssets>;

function DistrictCell({ cell, assets, reducedGraphics, vegetationVisible, nightMode }: {
  cell: ResidentialRenderCell; assets: Assets; reducedGraphics: boolean; vegetationVisible: boolean; nightMode: boolean;
}) {
  const gl = useThree((state) => state.gl);
  const detailVisible = useRef(true);
  const fullPalm = useRef(true);
  const nearShadows = useRef(true);
  const compiled = useMemo(() => {
    const group = new THREE.Group(); group.name = `residential-${cell.id}`;
    const batches: Partial<Record<ResidentialBatchKind, THREE.InstancedMesh>> = {};
    const transform = new THREE.Object3D(); const color = new THREE.Color();
    (Object.entries(districtBatchesForDisplay(cell.batches)) as [ResidentialBatchKind, ResidentialRenderCell['batches'][ResidentialBatchKind]][]).forEach(([kind, instances]) => {
      const geometry = assets.geometries[kind];
      if (!instances.length || !geometry) return;
      const boxes = kind === 'masonry' ? createResidentialElevationGeometry(instances) : geometry;
      const mesh = new THREE.InstancedMesh(boxes, assets.materials[kind], instances.length);
      mesh.name = `${cell.id}-${kind}`; mesh.raycast = NO_RAYCAST;
      mesh.userData.presentationOnly = true;
      if (kind === 'glass') mesh.userData.windowCount = instances.filter(item => item.id.includes('-window-')).length;
      const ordered = kind === 'trunk' ? [...instances].sort((a, b) => Number(b.id.includes('-pole-')) - Number(a.id.includes('-pole-'))) : instances;
      mesh.userData.poleCount = kind === 'trunk' ? ordered.filter((entry) => entry.id.includes('-pole-')).length : 0;
      ordered.forEach((entry, i) => {
        transform.position.set(...entry.position); transform.rotation.set(...entry.rotation, 'YXZ'); transform.scale.set(...entry.scale);
        transform.updateMatrix(); mesh.setMatrixAt(i, transform.matrix); mesh.setColorAt(i, color.set(entry.color));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere(); mesh.computeBoundingBox();
      mesh.receiveShadow = kind !== 'lightPool' && kind !== 'lamp';
      if (kind === 'lightPool') mesh.renderOrder = 3;
      group.add(mesh); batches[kind] = mesh;
    });
    const groundGeometry = createResidentialGround(cell.surfaces);
    const groundMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97, name: `${cell.id}-ground` });
    groundMaterial.onBeforeCompile = applyPavingFinish;
    groundMaterial.customProgramCacheKey = () => PAVING_PROGRAM_KEY;
    const ground = new THREE.Mesh(groundGeometry, groundMaterial); ground.raycast = NO_RAYCAST; ground.receiveShadow = true; group.add(ground);
    return { group, batches, entries: Object.entries(batches) as [ResidentialBatchKind, THREE.InstancedMesh][], groundGeometry, groundMaterial };
  }, [assets, cell]);
  useEffect(() => () => {
    Object.values(compiled.batches).forEach((mesh) => THREE.InstancedMesh.prototype.dispose.call(mesh));
    compiled.batches.masonry?.geometry.dispose();
    compiled.groundGeometry.dispose(); compiled.groundMaterial.dispose();
  }, [compiled]);
  useLayoutEffect(() => {
    // Poles share the trunk batch: keep their infrastructure when crowns are hidden.
    for (const kind of ['canopy', 'palm'] as const) if (compiled.batches[kind]) compiled.batches[kind]!.visible = vegetationVisible;
    if (compiled.batches.trunk) compiled.batches.trunk.count = vegetationVisible ? cell.batches.trunk.length : compiled.batches.trunk.userData.poleCount;
  }, [cell, compiled, vegetationVisible]);
  useLayoutEffect(() => {
    compiled.groundMaterial.emissive.set('#596e77');
    applyParkSurfaceDetail(compiled.groundMaterial, {
      grainFrequency: 39, grainStrength: .16, normalStrength: .08,
      detailFadeStart: 1.8, detailFadeEnd: 9,
    }, reducedGraphics);
  }, [compiled, reducedGraphics]);
  const center = useMemo(() => new THREE.Vector3(cell.center[0], .5, cell.center[1]), [cell]);
  useFrame(({ camera }) => {
    const nightBlend = (assets.materials.lightPool as THREE.ShaderMaterial).uniforms.brightness.value / .65;
    compiled.groundMaterial.emissiveIntensity = .055 * nightBlend;
    // A long block can have a front right beside the eye while its centre
    // is already outside the reduced tier. The existing bounds need no scan.
    const distance = compiled.batches.masonry?.boundingBox?.distanceToPoint(camera.position)
      ?? camera.position.distanceTo(center);
    detailVisible.current = resolveResidentialDetailVisibility(distance, detailVisible.current, reducedGraphics ? 20 : 45, reducedGraphics ? 26 : 53);
    // Leaflets become sub-pixel at overview distances; keep the full curved
    // fronds for close views and the same crown silhouette farther away.
    fullPalm.current = resolveResidentialDetailVisibility(distance, fullPalm.current, 45, 53);
    nearShadows.current = resolveResidentialDetailVisibility(distance, nearShadows.current, 62, 70);
    for (const [kind, mesh] of compiled.entries) {
      if (DETAIL.has(kind)) mesh.visible = detailVisible.current || (kind === 'glass' && (nightMode || nightBlend > .001));
      if (kind === 'lightPool') mesh.visible = nightBlend > .001;
      if (VEGETATION.has(kind) && kind !== 'trunk') mesh.visible = vegetationVisible;
      const cast = !reducedGraphics && nearShadows.current && (
        kind === 'masonry' || kind === 'hipRoof' || kind === 'gableRoof' || kind === 'flatRoof'
        || (kind === 'canopy' && vegetationVisible)
      );
      if (mesh.castShadow !== cast) { mesh.castShadow = cast; gl.shadowMap.needsUpdate = true; }
      if (kind === 'palm') mesh.geometry = fullPalm.current && !reducedGraphics ? assets.geometries.palm! : assets.farPalm!;
    }
  });
  return <primitive object={compiled.group} dispose={null} />;
}

export const LateralResidentialDistrict = memo(function LateralResidentialDistrict({
  reducedGraphics, vegetationVisible = true, nightMode = false, visible = true,
}: { reducedGraphics: boolean; vegetationVisible?: boolean; nightMode?: boolean; visible?: boolean }) {
  const vegetationEnabled = useSceneVegetationEnabled();
  const assets = useMemo(() => createResidentialSharedAssets(vegetationEnabled), [vegetationEnabled]);
  const cells = useMemo(() => buildLateralResidentialRenderPlan(undefined, vegetationEnabled), [vegetationEnabled]);
  const audit = useMemo(() => auditLateralResidentialRenderPlan(cells), [cells]);
  useEffect(() => () => assets.dispose(), [assets]);
  const invalidate = useThree((state) => state.invalidate);
  const blend = useRef(nightMode ? 1 : 0);
  const motion = useNightMotion(nightMode);
  const emissives = useMemo(() => Object.entries(assets.materials).flatMap(([kind, material]) => {
    if (!(material instanceof THREE.MeshStandardMaterial)) return [];
    material.emissive.set(kind === 'glass' || kind === 'lamp' ? '#ffd18a' : kind.startsWith('pool') ? '#249caf' : '#506779');
    return [{ material, peak: kind === 'lamp' ? 1.8 : kind === 'glass' ? .55 : kind.startsWith('pool') ? .22 : .055 }];
  }), [assets]);
  useEffect(() => { invalidate(); }, [invalidate, nightMode]);
  useFrame((_state, delta) => {
    const target = nightMode ? 1 : 0;
    const next = motion.reduced ? target : THREE.MathUtils.damp(blend.current, target, nightMode ? 2.2 : 2.9, motion.delta(delta));
    blend.current = Math.abs(next - target) < .0015 ? target : next;
    (assets.materials.lightPool as THREE.ShaderMaterial).uniforms.brightness.value = .65 * blend.current;
    for (const { material, peak } of emissives) material.emissiveIntensity = peak * blend.current;
    if (blend.current !== target) invalidate();
  });
  return <group name="lateral-residential-district" visible={visible} dispose={null} userData={{ presentationOnly: true, ...audit }}>
    {cells.map((cell) => <DistrictCell key={cell.id} cell={cell} assets={assets} reducedGraphics={reducedGraphics} vegetationVisible={vegetationVisible} nightMode={nightMode} />)}
  </group>;
});
