import { useEffect, useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import {
  acquirePavilionArchitectureTextures,
  installPavilionMetricUV,
  releasePavilionArchitectureTextures,
} from "./pavilions/PavilionArchitectureMaterials";
import { installRecessedGlass } from "../../utils/recessedGlass";
import { disposeInstancedMesh } from "../../utils/instancedMeshDisposal";

import type { Surface, shellParts } from "./shellParts";
type Materials = Record<Surface, THREE.MeshStandardMaterial>;
const NO_RAYCAST = () => undefined;
const cube = new THREE.BoxGeometry();
const triangle = new THREE.BufferGeometry();
triangle.setAttribute(
  "position",
  new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0], 3),
);
triangle.computeVertexNormals();
triangle.setAttribute(
  "uv",
  new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2),
);

export function BuildingShell({
  parts,
  materials,
  detail,
  ribsAcrossX,
  wallFinish,
  shadows = true,
}: {
  parts: ReturnType<typeof shellParts>;
  materials: Materials;
  detail: boolean;
  ribsAcrossX: boolean;
  wallFinish: "paint" | "brick";
  shadows?: boolean;
}) {
  const { roof, wall, glass } = materials;
  useLayoutEffect(() => {
    const textures = acquirePavilionArchitectureTextures();
    roof.map = roof.bumpMap = textures.zinc;
    roof.bumpScale = 0.00065;
    installPavilionMetricUV(roof, true, ribsAcrossX);
    wall.map = wall.bumpMap = textures[wallFinish];
    wall.bumpScale = wallFinish === "brick" ? 0.0012 : 0.00032;
    installPavilionMetricUV(wall);
    installRecessedGlass(glass);
    wall.needsUpdate = roof.needsUpdate = true;
    return () => {
      wall.map = wall.bumpMap = roof.map = roof.bumpMap = null;
      releasePavilionArchitectureTextures();
    };
  }, [roof, wall, glass, wallFinish, ribsAcrossX]);
  const meshes = useMemo(() => {
    const tmp = new THREE.Object3D(),
      colour = new THREE.Color();
    return [...parts.batches].map(([name, b]) => {
      const mesh = new THREE.InstancedMesh(
        b.wedge ? triangle : cube,
        materials[b.material],
        b.items.length,
      );
      const items = [...b.items].sort(
        (a, b) => Number(a.detail) - Number(b.detail),
      );
      const base = items.findIndex((i) => i.detail);
      items.forEach(({ at, size, angle, tint }, i) => {
        tmp.position.set(...at);
        tmp.scale.set(...size);
        tmp.rotation.set(...angle);
        tmp.updateMatrix();
        mesh.setMatrixAt(i, tmp.matrix);
        mesh.setColorAt(i, colour.set(tint));
      });
      mesh.name = "building-" + name;
      mesh.castShadow =
        shadows &&
        (b.material === "wall" ||
          b.material === "roof" ||
          b.material === "trim");
      mesh.receiveShadow = true;
      mesh.raycast = NO_RAYCAST;
      mesh.computeBoundingSphere();
      return {
        mesh,
        base: base < 0 ? items.length : base,
        total: items.length,
      };
    });
  }, [parts, materials, shadows]);
  useLayoutEffect(() => {
    for (const { mesh, base, total } of meshes)
      mesh.count = detail ? total : base;
  }, [detail, meshes]);
  useEffect(
    () => () => meshes.forEach(({ mesh }) => disposeInstancedMesh(mesh)),
    [meshes],
  );
  return (
    <>
      {meshes.map(({ mesh }) => (
        <primitive key={mesh.name} object={mesh} dispose={null} />
      ))}
    </>
  );
}
