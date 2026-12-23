import * as THREE from "three";
import type { buildTerritoryRoadGeometry } from "./territorialRoadGeometry";
import type { UbiretamaRoadPresentation } from "./ubiretamaRoadPresentation";

// The commercial builder also returns two polygon sets used for spatial
// queries. RegionalHighwayNetwork needs only these seven drawable surfaces.
export const roadParts = [
  "pavement",
  "unpaved",
  "embankment",
  "hitSurface",
  "shoulders",
  "edgeLines",
  "centerLines",
] as const;
type RoadPart = (typeof roadParts)[number];
type RoadSurfaces = Pick<
  ReturnType<typeof buildTerritoryRoadGeometry>,
  RoadPart
>;
type RoadBuffer = {
  attributes: {
    name: string;
    array: Float32Array;
    itemSize: number;
    normalized: boolean;
  }[];
  index?: Uint16Array | Uint32Array;
};
export interface PackedRoads {
  key: string;
  parts: Record<RoadPart, RoadBuffer>;
}

// The builder's only non-static operands are the live Ubiretama footprint
// and the four disjoint mouths subtracted from it. PostgreSQL returns the
// roads by entity id. Compare a multiset of whole operands, preserving every
// vertex, ring, hole and duplicate within the actual shape.
// No store, owner, sale, lot, or operational payload goes to the worker.
function shapeKey(road: UbiretamaRoadPresentation) {
  return JSON.stringify([
    road.footprint,
    road.transverseMouths.map((mouth) => JSON.stringify(mouth)).sort(),
  ]);
}

export function packRoads(
  road: UbiretamaRoadPresentation,
  source: RoadSurfaces,
): PackedRoads {
  const parts = {} as PackedRoads["parts"];
  for (const name of roadParts) {
    const geometry = source[name];
    const attributes = Object.entries(geometry.attributes).map(([name, a]) => {
      if (
        !(a instanceof THREE.BufferAttribute) ||
        !(a.array instanceof Float32Array)
      ) {
        throw new Error("Unexpected road attribute");
      }
      return {
        name,
        array: a.array,
        itemSize: a.itemSize,
        normalized: a.normalized,
      };
    });
    const index = geometry.index?.array;
    if (
      (index &&
        !(index instanceof Uint16Array || index instanceof Uint32Array)) ||
      attributes.length !== 3 ||
      geometry.groups.length
    ) {
      throw new Error("Unexpected road mesh layout");
    }
    parts[name] = { attributes, index };
  }
  return { key: shapeKey(road), parts };
}

export function roadTransferBuffers(data: PackedRoads) {
  return roadParts.flatMap((name) => {
    const { attributes, index } = data.parts[name];
    return [
      ...attributes.map((a) => a.array.buffer),
      ...(index ? [index.buffer] : []),
    ] as ArrayBuffer[];
  });
}

/** The cache is CPU-only. Each owner gets fresh mutable attributes and owns
 * disposal exactly as with a synchronous build, including the hit surface. */
export function unpackRoads(
  road: UbiretamaRoadPresentation | null | undefined,
  data: PackedRoads | undefined,
): RoadSurfaces | undefined {
  if (!road || !data || data.key !== shapeKey(road)) return;
  const result = {} as RoadSurfaces;
  for (const name of roadParts) {
    const { attributes, index } = data.parts[name];
    const geometry = new THREE.BufferGeometry();
    for (const a of attributes) {
      geometry.setAttribute(
        a.name,
        new THREE.BufferAttribute(a.array.slice(), a.itemSize, a.normalized),
      );
    }
    if (index) geometry.setIndex(new THREE.BufferAttribute(index.slice(), 1));
    geometry.computeBoundingSphere();
    result[name] = geometry;
  }
  return result;
}
