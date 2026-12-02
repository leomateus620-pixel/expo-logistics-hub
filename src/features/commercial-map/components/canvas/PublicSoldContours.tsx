import { memo, useEffect, useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { PublicSoldCompanyGeometry } from '../../public/publicSoldCompanyGeometry';

const EDGE = new THREE.Color('#204da1');
const FOCUSED_EDGE = new THREE.Color('#7bc9ff');
const noRaycast = () => undefined;

function createContours(groups: PublicSoldCompanyGeometry[]) {
  const positions: number[] = [];
  const ranges = new Map<string, [number, number]>();
  for (const group of groups) {
    const start = positions.length / 3;
    for (const point of group.contourPositions) positions.push(point);
    ranges.set(group.key, [start, positions.length / 3]);
  }
  const geometry = new THREE.BufferGeometry();
  const colors = new THREE.BufferAttribute(new Float32Array(positions.length), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', colors);
  const mesh = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, toneMapped: false }));
  mesh.name = 'public-sold-company-contours';
  mesh.raycast = noRaycast;
  let previous = new Set<string>();
  const paint = (key: string, color: THREE.Color) => {
    const [start, end] = ranges.get(key) ?? [0, 0];
    for (let index = start; index < end; index++) colors.setXYZ(index, color.r, color.g, color.b);
  };
  for (const group of groups) paint(group.key, EDGE);
  return { mesh, highlight: (...keys: (string | undefined)[]) => {
    const active = new Set(keys.filter((key): key is string => Boolean(key)));
    for (const key of previous) if (!active.has(key)) paint(key, EDGE);
    for (const key of active) if (!previous.has(key)) paint(key, FOCUSED_EDGE);
    if (active.size !== previous.size || [...active].some(key => !previous.has(key))) colors.needsUpdate = true;
    previous = active;
  } };
}

export const PublicSoldContours = memo(function PublicSoldContours({ groups, hoveredEntityId, selectedEntityId }: {
  groups: PublicSoldCompanyGeometry[];
  hoveredEntityId: string | null;
  selectedEntityId: string | null;
}) {
  const invalidate = useThree(state => state.invalidate);
  const contours = useMemo(() => createContours(groups), [groups]);
  const groupByEntity = useMemo(() => new Map(groups.flatMap(g => g.entityIds.map(id => [id, g.key] as const))), [groups]);
  useLayoutEffect(() => {
    contours.highlight(groupByEntity.get(selectedEntityId ?? ''), groupByEntity.get(hoveredEntityId ?? ''));
    invalidate();
  }, [contours, groupByEntity, hoveredEntityId, invalidate, selectedEntityId]);
  useEffect(() => () => {
    contours.mesh.geometry.dispose();
    contours.mesh.material.dispose();
  }, [contours]);
  return <primitive object={contours.mesh} dispose={null} />;
});
