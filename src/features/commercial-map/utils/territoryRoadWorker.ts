import { RENDERED_EXTERIOR_ENTITIES } from "../data/officialExterior2026";
import {
  packRoads,
  roadParts,
  roadTransferBuffers,
} from "./territoryRoadBuffers";
import { buildTerritoryRoadGeometry } from "./territorialRoadGeometry";
import { buildUbiretamaRoadPresentation } from "./ubiretamaRoadPresentation";

const scope = globalThis as unknown as {
  onmessage: () => void;
  postMessage: (
    data: ReturnType<typeof packRoads> | null,
    transfer?: ArrayBuffer[],
  ) => void;
};

scope.onmessage = () => {
  try {
    // Compute in this browser's own engine. A baked mesh from a different
    // JS engine can have a different triangulation at near-collinear seams.
    const road = buildUbiretamaRoadPresentation(RENDERED_EXTERIOR_ENTITIES);
    if (!road) return scope.postMessage(null);
    const original = buildTerritoryRoadGeometry(road);
    try {
      const data = packRoads(road, original);
      scope.postMessage(data, roadTransferBuffers(data));
    } finally {
      for (const name of roadParts) original[name].dispose();
    }
  } catch {
    scope.postMessage(null);
  }
};
