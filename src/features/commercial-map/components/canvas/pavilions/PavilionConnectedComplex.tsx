import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { MapEntity } from '../../../types';
import { buildPavilionConnectedComplex, type PavilionConstructionJoin } from '../../../utils/pavilionConnectedComplex';

const NO_RAYCAST = () => undefined;

/** One closed construction seam between the two existing side-wall envelopes.
 * Side faces are omitted: their only neighbors are the existing shells. No
 * duplicate coplanar facade, canopy, accessible opening or commercial hitbox.
 */
export function createPavilionJoinGeometry(join: PavilionConstructionJoin) {
  const { minX, maxX, minZ, maxZ, floorY, westEaveY, eastEaveY, thickness } = join;
  const vertices: number[] = [], roofVertices: number[] = [], roofColors: number[] = [];
  const quad = (out: number[], a: number[], b: number[], c: number[], d: number[]) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  const westRear = join.westRearEaveY ?? westEaveY, eastRear = join.eastRearEaveY ?? eastEaveY;
  // Each side continues the adjoining sheet towards a narrow folded valley.
  // B19 has a sloping roof of its own. Its short flashing stays planar.
  const annex = join.identifiers[1] === 'B19';
  const mid = (maxX + minX) / 2, half = Math.min(.026, join.shellGap * .11);
  const front = Math.min(westEaveY, eastEaveY) - .025;
  const back = Math.min(westRear, eastRear) - .025;
  const folds = [
    [minX, westEaveY, westRear],
    ...annex ? [] : [[mid - half, front, back], [mid + half, front, back]],
    [maxX, eastEaveY, eastRear],
  ];
  const colors = annex ? ['#89908c'] : join.identifiers[0] === 'B4'
    ? ['#bbaf99', '#595b56', '#afafa6'] : ['#afafa6', '#595b56', '#ae9282'];
  const fascia = new THREE.Color('#747976');
  for (let i = 0; i < folds.length - 1; i++) {
    const [x0, f0, b0] = folds[i], [x1, f1, b1] = folds[i + 1];
    quad(vertices, [x0, 0, minZ], [x0, f0 - thickness, minZ], [x1, f1 - thickness, minZ], [x1, 0, minZ]);
    quad(vertices, [x1, 0, maxZ], [x1, b1 - thickness, maxZ], [x0, b0 - thickness, maxZ], [x0, 0, maxZ]);
    quad(roofVertices, [x0, f0, minZ], [x0, b0, maxZ], [x1, b1, maxZ], [x1, f1, minZ]);
    quad(roofVertices, [x0, f0 - thickness, minZ], [x0, f0, minZ], [x1, f1, minZ], [x1, f1 - thickness, minZ]);
    quad(roofVertices, [x1, b1 - thickness, maxZ], [x1, b1, maxZ], [x0, b0, maxZ], [x0, b0 - thickness, maxZ]);
    const color = new THREE.Color(colors[i]);
    for (let j = 0; j < 18; j++) {
      const tint = j < 6 ? color : fascia;
      roofColors.push(tint.r, tint.g, tint.b);
    }
  }
  const geometry = (positions: number[]) => {
    const part = new THREE.BufferGeometry();
    part.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    part.computeVertexNormals(); return part;
  };
  // The slab fills only the construction gap and has no side faces: those
  // edges terminate exactly at the existing side walls.
  quad(vertices, [minX, floorY, minZ], [minX, floorY, maxZ], [maxX, floorY, maxZ], [maxX, floorY, minZ]);
  const roof = geometry(roofVertices);
  roof.setAttribute('color', new THREE.Float32BufferAttribute(roofColors, 3));
  return { walls: geometry(vertices), roof };
}

export function PavilionConstructionJoinMesh({ join, opacity, visible }: { join: PavilionConstructionJoin; opacity: number; visible: boolean }) {
  const geometry = useMemo(() => createPavilionJoinGeometry(join), [join]);
  const materials = useMemo(() => ({
    wall: new THREE.MeshStandardMaterial({ color: '#c9c8bf', roughness: .91 }),
    roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .66, metalness: .12 }),
  }), []);
  useEffect(() => {
    for (const material of Object.values(materials)) {
      material.color.set(material === materials.wall ? '#c9c8bf' : '#ffffff').lerp(new THREE.Color('#748078'), (1 - opacity) * .7);
    }
  }, [materials, opacity]);
  useEffect(() => () => {
    geometry.walls.dispose(); geometry.roof.dispose();
  }, [geometry]);
  useEffect(() => () => { materials.wall.dispose(); materials.roof.dispose(); }, [materials]);
  return <group name={join.owner} visible={visible} raycast={NO_RAYCAST} dispose={null}>
    <mesh geometry={geometry.walls} material={materials.wall} receiveShadow raycast={NO_RAYCAST} />
    <mesh geometry={geometry.roof} material={materials.roof} castShadow receiveShadow raycast={NO_RAYCAST} />
  </group>;
}

export const PavilionConnectedComplex = memo(function PavilionConnectedComplex({ entities, visible = true, selectedEntityId = null, layerOpacity = {} }: {
  entities: readonly MapEntity[];
  visible?: boolean;
  selectedEntityId?: string | null;
  layerOpacity?: Readonly<Record<string, number>>;
}) {
  const joins = useMemo(() => buildPavilionConnectedComplex(entities), [entities]);
  const layers = useMemo(() => new Map(entities.map(entity => [entity.id, entity.layerId])), [entities]);
  return <group visible={visible} name="pavilions-3-13-8-construction-joins">
    {joins.map(join => {
      const opacity = Math.min(...join.entityIds.map(id => layerOpacity[layers.get(id) ?? ''] ?? 1));
      return <PavilionConstructionJoinMesh key={join.id} join={join} opacity={opacity} visible={opacity > .015 && !join.entityIds.includes(selectedEntityId ?? '')} />;
    })}
  </group>;
});
