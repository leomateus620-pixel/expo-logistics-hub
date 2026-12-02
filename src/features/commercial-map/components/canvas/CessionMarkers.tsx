import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, Matrix4, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader, Vector3, type PerspectiveCamera } from 'three';
import type { MapEntity } from '../../types';
import { lotPresentationTop } from '../../utils/externalLotPresentation';
import { safeLotAnchor } from '../../utils/soldLotPresentation';
import { createMapSurfaceProjector, levelMapSurface } from './projectMapSurface';

type Marker = { entity: MapEntity; fenasoja: boolean };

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
    const texture = new TextureLoader().load(import.meta.env.BASE_URL + 'maps/fenasoja-cession-marker.webp', () => {
      if (!mounted) return;
      setLogo(texture);
      invalidate();
    });
    texture.colorSpace = SRGBColorSpace;
    return () => { mounted = false; texture.dispose(); };
  }, [invalidate, needsLogo]);
  const materials = useMemo(() => ({
    Fenasoja: new SpriteMaterial({ map: logo, toneMapped: false, transparent: true, depthWrite: false }),
    ceded: new SpriteMaterial({ map: ban, toneMapped: false, transparent: true, depthWrite: false }),
  }), [ban, logo]);
  useEffect(() => () => {
    materials.Fenasoja.dispose();
    materials.ceded.dispose();
  }, [materials]);
  const markers = useMemo(() => entries.flatMap(({ entity, fenasoja }) => {
    const rings = entity.geometry.coordinates;
    const anchor = safeLotAnchor(rings);
    const map = fenasoja ? logo : ban;
    if (!anchor || !map) return [];
    const top = lotPresentationTop(entity);
    const center = new Vector3(anchor.point[0], top + .025, anchor.point[1]);
    const sprite = new Sprite(fenasoja ? materials.Fenasoja : materials.ceded);
    sprite.name = fenasoja ? 'cession-fenasoja' : 'cession-prohibition';
    sprite.position.copy(center);
    sprite.visible = false;
    sprite.raycast = noRaycast;
    return [{ id: entity.id, center, sprite, fit: createMapSurfaceProjector(levelMapSurface(rings, top + .025)) }];
  }), [ban, entries, logo, materials]);

  const matrix = useMemo(() => new Matrix4(), []);
  const cameraPoint = useMemo(() => new Vector3(), []);
  const prior = useRef<{ markers: typeof markers; projection: Matrix4; height: number; width: number }>();
  useEffect(() => { invalidate(); }, [invalidate, markers]);
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const last = prior.current;
    if (last?.markers === markers && last.height === size.height && last.width === size.width && last.projection.equals(matrix)) return;
    prior.current = { markers, height: size.height, width: size.width, projection: (last?.projection ?? new Matrix4()).copy(matrix) };
    for (const { center, sprite, fit } of markers) {
      const projected = fit(center, matrix, size.width, size.height);
      const pixels = Math.min(34, Math.floor((projected?.clearance ?? 0) * 1.55));
      sprite.visible = pixels >= 6;
      if (!sprite.visible) continue;
      const depth = (camera as PerspectiveCamera).isPerspectiveCamera
        ? -cameraPoint.copy(center).applyMatrix4(camera.matrixWorldInverse).z : 1;
      const scale = pixels * 2 * depth / (camera.projectionMatrix.elements[5] * size.height);
      sprite.scale.set(scale, scale, 1);
    }
  });
  return <>{markers.map(({ id, sprite }) => <primitive key={id} object={sprite} dispose={null} />)}</>;
}
