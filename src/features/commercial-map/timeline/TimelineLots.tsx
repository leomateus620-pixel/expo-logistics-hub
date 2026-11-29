import { useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { useStore } from 'zustand';
import * as THREE from 'three';
import { stockColor } from './timelinePalette';
import type { Shape } from './timeline';
import type { ReplaySession } from './replaySession';

function geometry(shapes: Shape[]) {
  const faces: number[] = [];
  const edges: number[] = [];
  const ranges = shapes.map((shape) => {
    const rings = shape.rings.map((r) => r.map(([x, z]) => new THREE.Vector2(x, z)));
    const triangles = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
    const points = rings.flat();
    const face = faces.length / 3,
      edge = edges.length / 3;
    for (const triangle of triangles)
      for (const i of triangle) faces.push(points[i].x, shape.height + 0.012, points[i].y);
    for (const ring of rings)
      ring.forEach((p, i) => {
        const next = ring[(i + 1) % ring.length];
        edges.push(p.x, shape.height + 0.025, p.y, next.x, shape.height + 0.025, next.y);
      });
    return { face, edge, endFace: faces.length / 3, endEdge: edges.length / 3 };
  });
  function buffer(positions: number[]) {
    return new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      .setAttribute(
        'color',
        new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3).setUsage(
          THREE.DynamicDrawUsage,
        ),
      );
  }
  return { surface: buffer(faces), outline: buffer(edges), ranges };
}
export function TimelineLots({ session }: { session: ReplaySession }) {
  const { frame, selected, flash } = useStore(session.store);
  const invalidate = useThree((s) => s.invalidate);
  const shapes = useRef<Shape[]>([]);
  const polygons = frame?.polygons;
  if (
    polygons &&
    (polygons.length !== shapes.current.length || polygons.some((p, i) => p.shape !== shapes.current[i]))
  ) {
    shapes.current = polygons.map((p) => p.shape);
  }
  const resources = useMemo(() => geometry(shapes.current), [shapes.current]);
  const last = useRef<{ fill: string; edge: string }[]>([]);
  useLayoutEffect(() => {
    last.current = [];
    return () => {
      resources.surface.dispose();
      resources.outline.dispose();
    };
  }, [resources]);
  useLayoutEffect(() => {
    const chosen = new Set(frame?.cards.find((c) => c.id === selected)?.lots);
    const scratch = new THREE.Color();
    function paint(mesh: THREE.BufferGeometry, start: number, end: number, color: string) {
      const attr = mesh.getAttribute('color') as THREE.BufferAttribute;
      scratch.set(color);
      for (let i = start; i < end; i++) attr.setXYZ(i, scratch.r, scratch.g, scratch.b);
      attr.addUpdateRange(start * 3, (end - start) * 3);
      attr.needsUpdate = true;
    }
    polygons?.forEach(({ shape, status }, i) => {
      const r = resources.ranges[i],
        active = chosen.has(shape.lot) || (!selected && flash.has(shape.lot));
      const fill = stockColor(status),
        edge = active ? '#ffffff' : '#394c42';
      if (last.current[i]?.fill !== fill) paint(resources.surface, r.face, r.endFace, fill);
      if (last.current[i]?.edge !== edge) paint(resources.outline, r.edge, r.endEdge, edge);
      last.current[i] = { fill, edge };
    });
    invalidate();
  }, [polygons, frame, selected, flash, resources, invalidate]);
  // A separate bright perimeter remains readable on high-DPI displays where GL lines are one pixel.
  const emphasis = useMemo(() => {
    const ids = new Set(frame?.cards.find((c) => c.id === selected)?.lots ?? flash);
    const triangles: number[] = [];
    for (const p of polygons ?? [])
      if (ids.has(p.shape.lot))
        for (const ring of p.shape.rings) {
          ring.forEach(([x, z], i) => {
            const [u, v] = ring[(i + 1) % ring.length],
              length = Math.hypot(u - x, v - z);
            if (!length) return;
            const dx = ((v - z) / length) * 0.14,
              dz = ((x - u) / length) * 0.14,
              y = p.shape.height + 0.04;
            triangles.push(
              x - dx,
              y,
              z - dz,
              x + dx,
              y,
              z + dz,
              u + dx,
              y,
              v + dz,
              x - dx,
              y,
              z - dz,
              u + dx,
              y,
              v + dz,
              u - dx,
              y,
              v - dz,
            );
          });
        }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(triangles, 3));
  }, [polygons, selected, frame, flash]);
  useLayoutEffect(() => () => emphasis.dispose(), [emphasis]);
  return (
    <group>
      <mesh geometry={resources.surface}>
        <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <lineSegments geometry={resources.outline}>
        <lineBasicMaterial vertexColors toneMapped={false} />
      </lineSegments>
      <mesh geometry={emphasis}>
        <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}
