import { describe, expect, it } from "vitest";
import { photoTransformer } from "../map/photoTransformer";
import { placePlanStations, type NetworkSheet } from "./networkSheet";

describe("referência fotográfica da Exporural", () => {
  const empty: NetworkSheet = {
    reference: "teste",
    points: [],
    routes: [],
    frame: [],
    mounts: [],
  };
  const [x, z] = photoTransformer.position;
  it("aplica a mesma contenção do mapa 3D e preserva a origem fotográfica", () => {
    expect(
      placePlanStations({
        ...empty,
        photo_parcel: [
          [x - 1, z - 1],
          [x + 1, z - 1],
          [x + 1, z + 1],
          [x - 1, z + 1],
        ],
      }),
    ).toEqual([
      expect.objectContaining({
        code: photoTransformer.id,
        xz: photoTransformer.position,
        drawing: "photo",
        kind: "transformer",
      }),
    ]);
    expect(empty.points).toEqual([]);
  });
  it("não desenha o conjunto quando o lote falta ou a implantação extrapola o contorno", () => {
    expect(placePlanStations(empty)).toEqual([]);
    expect(
      placePlanStations({
        ...empty,
        photo_parcel: [
          [x, z],
          [x + 2, z],
          [x + 2, z + 2],
          [x, z + 2],
        ],
      }),
    ).toEqual([]);
  });
});
