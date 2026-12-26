import { EXPORURAL_SCENE_CORRECTIONS } from "@/features/commercial-map/data/exporuralSceneCorrections";
import type { Coordinate } from "@/features/commercial-map/types";
import { pointInPolygon } from "@/features/commercial-map/utils/spatialSurface";

export const photoTransformer = EXPORURAL_SCENE_CORRECTIONS.transformer;

// The same active parcel must contain the model in both views.
export function hasPhotoTransformer(parcel?: Coordinate[] | null) {
  return (
    !!parcel?.length &&
    photoTransformer.envelope.every((pt) => pointInPolygon(pt, parcel))
  );
}
