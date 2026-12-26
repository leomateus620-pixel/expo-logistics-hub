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
  // The photographic frames, folded metal and painted details use the
  // same steel finish. Preserve each albedo with an instance colour stream
  // rather than submitting up to three separate batches per building.
  let frameRanges;
  if (boxes.trim && boxes.metal) {
    frameRanges = {
      metalAt: boxes.trim.length,
      accentAt: boxes.trim.length + boxes.metal.length,
    };
    boxes.trim = boxes.trim.concat(boxes.metal, boxes.accent ?? []);
    delete boxes.metal;
    delete boxes.accent;
  }
  // B1 and B6 already submit a concrete landing with this finish. Move
  // their one interior slab into that mesh, retaining all four edges.
  const hasLanding =
    architecture.profile.id === "B1" || architecture.profile.id === "B6";
  const floor =
    hasLanding && boxes.platform?.length === 1 ? boxes.platform[0] : undefined;
  if (floor) delete boxes.platform;
  return { boxes, surfaces, frameRanges, floor };
}
