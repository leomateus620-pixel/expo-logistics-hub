import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createSoldLockGeometry } from '../../utils/soldLockGeometry';
import { createSoldCheckGeometry } from '../../utils/soldCheckGeometry';
import { lotPresentationLift } from '../../utils/externalLotPresentation';
import type { Coordinate } from '../../types';
import { isSoldLot, placeSoldLock, type SoldLotSurface, type SoldLockPlacement } from '../../utils/soldLotPresentation';
import { disposeInstancedMesh } from '../../utils/instancedMeshDisposal';
import { preserveStatusMarkerColor } from './commercialStatusInk';
import { createMapSurfaceProjector, levelMapSurface } from './projectMapSurface';
import { applyGroundMarkerDepth } from './groundMarkerProjection';

const NO_RAYCAST = () => undefined;
const NO_OBSTACLES: readonly Coordinate[][] = [];
interface Presentation {
  selectedId?: string | null;
  hoveredId?: string | null;
  opacity?: number;
  infrastructureMode?: boolean;
  matchingIds?: ReadonlySet<string>;
  filtersActive?: boolean;
  publicScene?: boolean;
}
type PlacementCache = WeakMap<SoldLotSurface, SoldLockPlacement | null>;

function useStableObstacles(obstacles: readonly Coordinate[][]) {
  const identity = useRef(obstacles);
  if (obstacles.length !== identity.current.length || obstacles.some((ring, index) => ring !== identity.current[index])) identity.current = obstacles;
  return identity.current;
}

export function SoldLotLocks({ surfaces, obstacles = NO_OBSTACLES, confirmationObstacles = obstacles, ...presentation }: Presentation & {
  surfaces: readonly SoldLotSurface[]; obstacles?: readonly Coordinate[][]; confirmationObstacles?: readonly Coordinate[][];
}) {
  const stableObstacles = useStableObstacles(obstacles);
  const stableConfirmationObstacles = useStableObstacles(confirmationObstacles);
  const placements = useMemo(() => new WeakMap<SoldLotSurface, SoldLockPlacement | null>(), [stableObstacles, stableConfirmationObstacles]);
  const { locks, confirmations, logos } = useMemo(() => {
    const locks: SoldLotSurface[] = [], confirmations: SoldLotSurface[] = [];
    const logos = new Map<string, SoldLotSurface[]>();
    for (const surface of surfaces) {
      (surface.confirmation ? confirmations : locks).push(surface);
      if (!presentation.publicScene && isSoldLot(surface.status) && surface.logoUrl) {
        const group = logos.get(surface.logoUrl) ?? [];
        group.push(surface); logos.set(surface.logoUrl, group);
      }
    }
    return { locks, confirmations, logos };
  }, [surfaces, presentation.publicScene]);
  return <>
    {locks.length > 0 && <SoldMarkerBatch surfaces={locks} confirmation={false} obstacles={stableObstacles} placements={placements} {...presentation} />}
    {confirmations.length > 0 && <SoldMarkerBatch surfaces={confirmations} confirmation obstacles={stableConfirmationObstacles} placements={placements} {...presentation} />}
    {[...logos].map(([url, group]) => <SoldLogoGroup key={url} url={url} surfaces={group} obstacles={stableObstacles} confirmationObstacles={stableConfirmationObstacles} placements={placements} {...presentation} />)}
  </>;
}

function placementFor(surface: SoldLotSurface, placements: PlacementCache, obstacles: readonly Coordinate[][]) {
  if (!placements.has(surface)) placements.set(surface, placeSoldLock(surface, obstacles));
  return placements.get(surface);
}

function SoldMarkerBatch({ surfaces, confirmation, obstacles, placements, selectedId, hoveredId, opacity = 1, infrastructureMode = false, matchingIds, filtersActive, publicScene }: Presentation & {
  surfaces: readonly SoldLotSurface[]; confirmation: boolean;
  obstacles: readonly Coordinate[][]; placements: PlacementCache;
}) {
  const invalidate = useThree(state => state.invalidate);
  const resources = useMemo(() => {
    const geometry = confirmation ? createSoldCheckGeometry() : createSoldLockGeometry();
    // Only the external confirmation seal uses an unlit status colour. The
    // original pavilion/other-consumer locks retain their lit metal material.
    const material = confirmation
      ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .48, metalness: .16, polygonOffset: false, polygonOffsetFactor: -3, polygonOffsetUnits: -4 });
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, surfaces.length));
    mesh.name = confirmation ? 'sold-lot-confirmations' : 'sold-lot-locks'; mesh.raycast = NO_RAYCAST;
    mesh.count = 0; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return { mesh, geometry, material };
  }, [surfaces.length, confirmation]);
  useLayoutEffect(() => {
    const material = resources.material;
    const restoreInk = !publicScene && material instanceof THREE.MeshBasicMaterial ? preserveStatusMarkerColor(material) : undefined;
    const compile = material.onBeforeCompile, render = material.onBeforeRender, key = material.customProgramCacheKey;
    applyGroundMarkerDepth(material);
    return () => {
      material.onBeforeCompile = compile; material.onBeforeRender = render; material.customProgramCacheKey = key;
      restoreInk?.();
    };
  }, [publicScene, resources]);
  const positioned = useMemo(() => surfaces.flatMap(surface => {
    if (!isSoldLot(surface.status) || surface.hideMarker || (confirmation && infrastructureMode)) return [];
    const placement = placementFor(surface, placements, obstacles);
    if (!placement) return [];
    const center = new THREE.Vector3(...placement.position);
    center.y += lotPresentationLift(selectedId === surface.id, hoveredId === surface.id);
    const fit = createMapSurfaceProjector(levelMapSurface(surface.geometry.coordinates, center.y));
    return [{ id: surface.id, center, fit, clearance: placement.clearance }];
  }), [surfaces, confirmation, infrastructureMode, placements, obstacles, selectedId, hoveredId]);
  const last = useRef<{ positioned: typeof positioned; matrix: THREE.Matrix4; width: number; height: number }>(undefined);
  const scratch = useMemo(() => ({ projection: new THREE.Matrix4(), matrix: new THREE.Matrix4(), eye: new THREE.Vector3() }), []);
  useFrame(({ camera, size }) => {
    const mesh = resources.mesh;
    mesh.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    const projection = scratch.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    if (last.current?.positioned === positioned && last.current.width === size.width && last.current.height === size.height &&
        last.current.matrix.equals(projection)) return;
    last.current = { positioned, matrix: (last.current?.matrix ?? new THREE.Matrix4()).copy(projection), width: size.width, height: size.height };
    for (const [i, marker] of positioned.entries()) {
      const { center } = marker;
      const projected = marker.fit(center, projection, size.width, size.height);
      const depth = (camera as THREE.PerspectiveCamera).isPerspectiveCamera
        ? -scratch.eye.copy(center).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z : 1;
      const worldPerPixel = 2 * depth / (camera.projectionMatrix.elements[5] * size.height);
      const diameter = Math.min(confirmation ? 19 : 16, (projected?.clearance ?? 0) * 1.56);
      const scale = Math.max(0, Math.min(diameter * worldPerPixel / 1.12, marker.clearance * 1.5));
      mesh.setMatrixAt(i, scratch.matrix.makeScale(scale, scale, scale).setPosition(center));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  useLayoutEffect(() => {
    const color = new THREE.Color();
    const ids = positioned.map(p => p.id);
    const count = ids.length;
    for (const [i, id] of ids.entries()) {
      color.setScalar(confirmation && filtersActive && !matchingIds?.has(id) && selectedId !== id ? .60 : 1);
      if (confirmation) resources.mesh.setColorAt(i, color);
    }
    // Instance radii vary with the visible pose. The lot batch already owns picking.
    resources.mesh.frustumCulled = false;
    resources.mesh.count = count;
    resources.mesh.userData.lotIds = ids;
    resources.mesh.instanceMatrix.needsUpdate = true;
    if (resources.mesh.instanceColor) resources.mesh.instanceColor.needsUpdate = true;
    resources.material.opacity = confirmation ? opacity : 1;
    const transparent = resources.material.opacity < .995;
    if (resources.material.transparent !== transparent) { resources.material.transparent = transparent; resources.material.needsUpdate = true; }
    resources.material.depthWrite = resources.material.opacity > .42;
    invalidate();
  }, [positioned, resources, selectedId, confirmation, opacity, matchingIds, filtersActive, invalidate]);
  useEffect(() => () => { disposeInstancedMesh(resources.mesh); resources.geometry.dispose(); resources.material.dispose(); }, [resources]);
  return <primitive object={resources.mesh} dispose={null} />;
}

function SoldLogoGroup({ url, surfaces, obstacles, confirmationObstacles, placements, selectedId, hoveredId, opacity = 1, infrastructureMode = false }: Presentation & {
  url: string; surfaces: SoldLotSurface[]; obstacles: readonly Coordinate[][]; confirmationObstacles: readonly Coordinate[][]; placements: PlacementCache;
}) {
  const invalidate = useThree(state => state.invalidate);
  const assets = useMemo(() => {
    const texture = new THREE.Texture(); texture.colorSpace = THREE.SRGBColorSpace;
    const geometry = new THREE.PlaneGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, surfaces.length));
    mesh.name = 'sold-lot-logos'; mesh.raycast = NO_RAYCAST;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return { mesh, geometry, material, texture };
  }, [surfaces.length]);
  useEffect(() => {
    let live = true;
    const image = new Image(); assets.mesh.visible = false;
    image.onload = () => { if (!live) return; assets.texture.image = image; assets.texture.needsUpdate = true; assets.mesh.visible = true; invalidate(); };
    image.onerror = () => { if (live) { assets.mesh.visible = false; invalidate(); } };
    image.src = url;
    return () => { live = false; image.src = ''; };
  }, [assets, url, invalidate]);
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), scale = new THREE.Vector3();
    let count = 0;
    const ids: string[] = [];
    for (const surface of surfaces) {
      if (surface.confirmation && infrastructureMode) continue;
      const placement = placementFor(surface, placements, surface.confirmation ? confirmationObstacles : obstacles);
      if (!placement) continue;
      position.fromArray(placement.position);
      const size = surface.confirmation
        ? Math.min(placement.scale * .6, placement.clearance * .5)
        : Math.max(.06, Math.min(placement.scale * 1.25, placement.clearance * 1.45));
      if (surface.confirmation) position.z += placement.clearance * .64;
      position.y += placement.scale * .12 + .015 + (surface.confirmation ? lotPresentationLift(selectedId === surface.id, hoveredId === surface.id) : 0);
      scale.set(size, size, 1); matrix.compose(position, rotation, scale);
      assets.mesh.setMatrixAt(count++, matrix);
      ids.push(surface.id);
    }
    assets.material.opacity = surfaces.some(surface => surface.confirmation) ? opacity : 1;
    assets.mesh.count = count; assets.mesh.instanceMatrix.needsUpdate = true;
    assets.mesh.userData.lotIds = ids;
    assets.mesh.computeBoundingBox(); assets.mesh.computeBoundingSphere(); invalidate();
  }, [assets, surfaces, obstacles, confirmationObstacles, placements, selectedId, hoveredId, opacity, infrastructureMode, invalidate]);
  useEffect(() => () => { disposeInstancedMesh(assets.mesh); assets.geometry.dispose(); assets.material.dispose(); assets.texture.dispose(); }, [assets]);
  return <primitive object={assets.mesh} dispose={null} />;
}
