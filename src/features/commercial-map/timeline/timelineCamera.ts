import type { PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three-stdlib';
import type { MutableRefObject } from 'react';

export function captureTimelineView(camera: PerspectiveCamera, controls: OrbitControls) {
  const position = camera.position.clone(),
    quaternion = camera.quaternion.clone(),
    target = controls.target.clone();
  const lens = {
    fov: camera.fov,
    zoom: camera.zoom,
    near: camera.near,
    far: camera.far,
    view: camera.view && { ...camera.view },
  };
  const distance = position.distanceTo(target);
  const limits = {
    minDistance: Math.min(controls.minDistance, distance),
    maxDistance: Math.max(controls.maxDistance, distance),
  };
  const angles = {
    minPolarAngle: controls.minPolarAngle,
    maxPolarAngle: controls.maxPolarAngle,
    minAzimuthAngle: controls.minAzimuthAngle,
    maxAzimuthAngle: controls.maxAzimuthAngle,
  };
  return { position, quaternion, target, lens, limits, angles };
}
export type TimelineView = ReturnType<typeof captureTimelineView>;
export type TimelineViewReader = MutableRefObject<(() => TimelineView | null) | null>;
