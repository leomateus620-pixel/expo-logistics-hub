import fairSymbol from '@/assets/brand/fenasoja-symbol-144.webp';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, Matrix4, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader, Vector3, type PerspectiveCamera } from 'three';
import type { MapEntity } from '../../types';
import { lotPresentationTop } from '../../utils/externalLotPresentation';
import type { RowAnchor } from '../../utils/lotRowAnchors';
import { groundSprite } from './groundMarkerProjection';
import { cessionMarkMaxPixels, fairMarkSizeLimit } from './cessionMarkerSize';
import { createMapSurfaceProjector, levelMapSurface } from './projectMapSurface';

type Marker = { entity: MapEntity; fenasoja: boolean; anchor: RowAnchor };

const noRaycast = () => undefined;

function prohibitionMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.beginPath();
  ctx.arc(48, 48, 43, 0, Math.PI * 2);
  ctx.fillStyle = 'white';
  ctx.fill();
  ctx.strokeStyle = '#b12129';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(48, 48, 37, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(23, 23);
  ctx.lineTo(73, 73);
  ctx.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function CessionMarkers({ entries }: { entries: readonly Marker[] }) {
  const invalidate = useThree((s) => s.invalidate);
  const [logo, setLogo] = useState<Awaited<ReturnType<TextureLoader['loadAsync']>>>();
  const ban = useMemo(prohibitionMap, []);
  useEffect(() => () => ban?.dispose(), [ban]);
  const needsLogo = entries.some((m) => m.fenasoja);
  useEffect(() => {
    if (!needsLogo) { setLogo(undefined); return; }
    let mounted = true;
    const texture = new TextureLoader().load(fairSymbol, () => {
      if (!mounted) return;
      texture.anisotropy = 1;
      setLogo(texture);
      invalidate();
    });
    texture.colorSpace = SRGBColorSpace;
    return () => { mounted = false; texture.dispose(); };
  }, [invalidate, needsLogo]);
  const materials = useMemo(() => ({
    Fenasoja: groundSprite(new SpriteMaterial({ map: logo, toneMapped: false, transparent: true, depthWrite: false })),
    ceded: groundSprite(new SpriteMaterial({ map: ban, toneMapped: false, transparent: true, depthWrite: false })),
  }), [ban, logo]);
  useEffect(() => () => {
    materials.Fenasoja.dispose();
    materials.ceded.dispose();
  }, [materials]);
  const markers = useMemo(() => entries.flatMap(({ entity, fenasoja, anchor }) => {
    const rings = entity.geometry.coordinates;
    const map = fenasoja ? logo : ban;
    if (!map) return [];
    const top = lotPresentationTop(entity);
    const center = new Vector3(anchor.point[0], top + .095, anchor.point[1]);
    const sprite = new Sprite(fenasoja ? materials.Fenasoja : materials.ceded);
    sprite.name = fenasoja ? 'cession-fenasoja' : 'cession-prohibition';
    sprite.position.copy(center);
    sprite.userData.entityId = entity.id;
    // The caller supplies scoped lots. Keep their status ink out of the
    // decorative context pass, which replaces materials on the dedicated map.
    sprite.userData.publicActive = true;
    sprite.renderOrder = 5;
    sprite.visible = false;
    sprite.raycast = noRaycast;
    return [{ id: entity.id, fenasoja, center, sprite, availablePixels: 0, fit: createMapSurfaceProjector(levelMapSurface(rings, top + .095)) }];
  }), [ban, entries, logo, materials]);

  const matrix = useMemo(() => new Matrix4(), []);
  const cameraPoint = useMemo(() => new Vector3(), []);
  const prior = useRef<{ markers: typeof markers; projection: Matrix4; height: number; width: number }>(undefined);
  useEffect(() => { invalidate(); }, [invalidate, markers]);
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const last = prior.current;
    if (last?.markers === markers && last.height === size.height && last.width === size.width && last.projection.equals(matrix)) return;
    prior.current = { markers, height: size.height, width: size.width, projection: (last?.projection ?? new Matrix4()).copy(matrix) };
    let fairPixels = cessionMarkMaxPixels;
    for (const marker of markers) {
      const projected = marker.fit(marker.center, matrix, size.width, size.height, !marker.fenasoja);
      marker.availablePixels = projected ? Math.min(cessionMarkMaxPixels, projected.clearance * 1.65) : 0;
      if (marker.fenasoja && projected) {
        fairPixels = Math.min(fairPixels, fairMarkSizeLimit(projected, size.width, size.height));
      }
    }
    for (const { center, sprite, fenasoja, availablePixels } of markers) {
      const pixels = fenasoja && availablePixels > 0 ? fairPixels : availablePixels;
      sprite.visible = pixels >= 1;
      if (!sprite.visible) continue;
      const depth = (camera as PerspectiveCamera).isPerspectiveCamera
        ? -cameraPoint.copy(center).applyMatrix4(camera.matrixWorldInverse).z : 1;
      const scale = pixels * 2 * depth / (camera.projectionMatrix.elements[5] * size.height);
      sprite.scale.set(scale, scale, 1);
    }
  });
  return <>{markers.map(({ id, sprite }) => <primitive key={id} object={sprite} dispose={null} />)}</>;
}
