import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useSceneVegetationEnabled } from "./PublicScenePolicyContext";
import { useCommercialMapStore } from "../../state/useCommercialMapStore";
import { disposeInstancedMesh } from "../../utils/instancedMeshDisposal";
import type { AdministrativeCenterEntranceLayout } from "../../utils/administrativeCenterEntrance";

import { palmGeometry } from "./palmGeometry";

const NO_RAYCAST = () => undefined;

function PalmStand({
  palms,
  detail,
}: {
  palms: AdministrativeCenterEntranceLayout["palms"];
  detail: boolean;
}) {
  const visible = useCommercialMapStore(
    (s) => s.treesVisible && !s.salesPresentationActive,
  );
  const ref = useRef<THREE.InstancedMesh>(null);
  const { geo, far, near } = useMemo(palmGeometry, []);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 0.93,
      }),
    [],
  );
  useLayoutEffect(() => {
    const mesh = ref.current!,
      obj = new THREE.Object3D();
    palms.forEach(({ x, z, scale, rotation, lean }, i) => {
      obj.position.set(x, -0.015, z);
      obj.scale.setScalar(scale);
      obj.rotation.set(0, rotation, lean);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return () => disposeInstancedMesh(mesh);
  }, [palms]);
  useLayoutEffect(() => {
    geo.setDrawRange(0, detail ? near : far);
  }, [geo, near, far, detail]);
  useEffect(
    () => () => {
      geo.dispose();
      material.dispose();
    },
    [geo, material],
  );
  return (
    <instancedMesh
      ref={ref}
      name="palmeiras-brasilia:B11"
      visible={visible}
      args={[geo, material, palms.length]}
      castShadow
      receiveShadow
      raycast={NO_RAYCAST}
      dispose={null}
    />
  );
}
export function AdministrativePalms(props: Parameters<typeof PalmStand>[0]) {
  return useSceneVegetationEnabled() ? <PalmStand {...props} /> : null;
}
