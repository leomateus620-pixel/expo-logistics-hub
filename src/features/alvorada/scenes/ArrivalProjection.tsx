import { useMemo, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { latitudeLongitudeToVector3, SANTA_ROSA_COORDINATES } from '../geo';
import { smoothRange } from '../timeline';

interface ArrivalProjectionProps {
  caption: RefObject<HTMLSpanElement | null>;
  elapsed: RefObject<number>;
}

const destination = latitudeLongitudeToVector3(
  SANTA_ROSA_COORDINATES.latitude, SANTA_ROSA_COORDINATES.longitude,
);

/**
 * Project the actual destination after the camera moves. Keep type in CSS at
 * native display resolution, independent of the GPU's current pixel budget.
 */
export function ArrivalProjection({ caption, elapsed }: ArrivalProjectionProps) {
  const point = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    const node = caption.current;
    const time = elapsed.current;
    if (!node || time < 2.88) return;
    if (time >= 5.05) {
      if (node.style.opacity !== '0') node.style.opacity = '0';
      return;
    }
    camera.updateMatrixWorld();
    point.copy(destination).project(camera);
    node.style.transform = `translate3d(${point.x * 50}%, ${-point.y * 50}%, 0)`;
    node.style.opacity = String(smoothRange(time, 2.88, 3.33) * (1 - smoothRange(time, 4.67, 5.05)));
  });
  return null;
}
