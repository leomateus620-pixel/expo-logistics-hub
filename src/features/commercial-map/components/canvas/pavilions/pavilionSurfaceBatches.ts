import * as THREE from "three";
import type {
  PavilionArchitectureLayout,
  PavilionArchitectureMaterial,
} from "../../../utils/pavilionArchitectureLayout";

/** Combine the few boxes that share a finish with a gable or vent.
 * All other batches remain instanced. Positions stay local so both the
 * standard and Ultra finishes can project continuous metric coordinates. */
export function pavilionSurfaceBatches(
  architecture: PavilionArchitectureLayout,
  box: THREE.BoxGeometry,
) {
  const boxes = { ...architecture.batches };
  const groups = new Map<PavilionArchitectureMaterial, number[]>();
  for (const { material, vertices } of architecture.triangles) {
    const points = groups.get(material) ?? [];
    for (const point of vertices) points.push(...point);
    groups.set(material, points);
  }
  const point = new THREE.Vector3();
  const object = new THREE.Object3D();
  const index = box.index!;
  const surfaces = [...groups].map(([key, points]) => {
    for (const item of boxes[key] ?? []) {
      object.position.set(...item.position);
      object.rotation.set(...(item.rotation ?? [0, 0, 0]));
      object.scale.set(...item.scale);
      object.updateMatrix();
      for (let i = 0; i < index.count; i++) {
        point
          .fromBufferAttribute(box.attributes.position, index.getX(i))
          .applyMatrix4(object.matrix);
        points.push(point.x, point.y, point.z);
      }
    }
    delete boxes[key];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(points, 3),
    );
    const uv = new Float32Array((points.length / 3) * 2);
    for (let i = 0, j = 0; i < points.length; i += 3) {
      uv[j++] = points[i];
      uv[j++] = points[i + 1];
    }
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return { key, geometry };
  });
  return { boxes, surfaces };
}
