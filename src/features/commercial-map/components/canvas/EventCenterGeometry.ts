import * as THREE from "three";
import { eventCenterHips } from "./eventCenterHips";
import {
  eventCenterPartsForDetail,
  type EventCenterPart,
  type EventCenterSurface,
  type EventCenterDetail,
} from "../../utils/eventCenterArchitecture";

function unitGable() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        -0.5, 0, -0.5, 0.5, 0, -0.5, 0, 1, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0,
        1, 0.5,
      ],
      3,
    ),
  );
  geometry.setIndex([
    0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4,
  ]);
  const flat = geometry.toNonIndexed();
  geometry.dispose();
  flat.computeVertexNormals();
  flat.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(
      new Float32Array(flat.attributes.position.count * 2),
      2,
    ),
  );
  return flat;
}

/** Owns its source primitives and merged buffers. Never disposes shared park resources. */
export function buildEventCenterGeometry(
  parts: readonly EventCenterPart[],
  detail: EventCenterDetail,
) {
  const flatten = (source: THREE.BufferGeometry) => {
    const flat = source.toNonIndexed();
    source.dispose();
    return flat;
  };
  const primitives = {
    box: flatten(new THREE.BoxGeometry(1, 1, 1)),
    gable: unitGable(),
    plant: new THREE.IcosahedronGeometry(0.5, 1),
    plane: flatten(new THREE.PlaneGeometry(1, 1)),
    leaf: flatten(new THREE.ConeGeometry(0.5, 1, 4, 1)),
  };
  // Compile each material once. Detail transitions expose a longer prefix
  // of the same buffer instead of rebuilding hundreds of temporary meshes.
  const batches = new Map<EventCenterSurface, EventCenterPart[]>();
  const visible = eventCenterPartsForDetail(parts, detail);
  for (const level of ["base", "detail", "focus"] as const) {
    for (const part of visible) {
      if (part.lod !== level) continue;
      const group = batches.get(part.surface) ?? [];
      group.push(part);
      batches.set(part.surface, group);
    }
  }
  const matrix = new THREE.Matrix4(),
    normalMatrix = new THREE.Matrix3(),
    rotation = new THREE.Quaternion();
  const position = new THREE.Vector3(),
    normal = new THREE.Vector3(),
    scale = new THREE.Vector3(),
    angle = new THREE.Euler();
  const tint = new THREE.Color();
  const merged = new Map<EventCenterSurface, THREE.BufferGeometry>();
  const limits = new Map<
    THREE.BufferGeometry,
    Record<EventCenterDetail, number>
  >();
  for (const [surface, group] of batches) {
    const sources = group.map((p) =>
      p.shape === "hip"
        ? eventCenterHips(p.size[0], p.size[2], p.size[1])
        : primitives[p.shape],
    );
    const count = sources.reduce(
      (total, g) => total + g.attributes.position.count,
      0,
    );
    const vertices = new Float32Array(count * 3),
      normals = new Float32Array(count * 3),
      colors = new Float32Array(count * 3),
      uv = new Float32Array(count * 2);
    let offset = 0;
    const end = { base: 0, detail: 0, focus: 0 };
    group.forEach((part, i) => {
      const source = sources[i],
        attributes = source.attributes;
      rotation.setFromEuler(angle.set(...(part.rotation ?? [0, 0, 0]), "YXZ"));
      if (part.shape === "hip") scale.setScalar(1);
      else scale.set(...part.size);
      matrix.compose(position.set(...part.position), rotation, scale);
      normalMatrix.getNormalMatrix(matrix);
      tint.set(part.color ?? "#ffffff");
      for (let j = 0; j < attributes.position.count; j++, offset++) {
        position
          .fromBufferAttribute(attributes.position, j)
          .applyMatrix4(matrix)
          .toArray(vertices, 3 * offset);
        normal
          .fromBufferAttribute(attributes.normal, j)
          .applyNormalMatrix(normalMatrix)
          .toArray(normals, 3 * offset);
        if (attributes.color) tint.fromBufferAttribute(attributes.color, j);
        tint.toArray(colors, 3 * offset);
        if (surface === "roof" && part.shape !== "hip") {
          const acrossX = Math.abs(normal.x) < Math.abs(normal.z);
          uv[offset * 2] = (acrossX ? position.x : position.z) / 0.6;
          uv[offset * 2 + 1] = (acrossX ? position.z : position.x) / 0.6;
        } else {
          uv[offset * 2] = attributes.uv.getX(j);
          uv[offset * 2 + 1] = attributes.uv.getY(j);
        }
      }
      end[part.lod] = offset;
      if (part.shape === "hip") source.dispose();
    });
    end.detail ||= end.base;
    end.focus ||= end.detail;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    limits.set(geometry, end);
    merged.set(surface, geometry);
  }
  Object.values(primitives).forEach((g) => g.dispose());
  function setDetail(next: EventCenterDetail) {
    for (const [geometry, end] of limits) geometry.setDrawRange(0, end[next]);
  }
  setDetail(detail);
  return {
    surfaces: merged,
    setDetail,
    dispose: () => merged.forEach((g) => g.dispose()),
  };
}
