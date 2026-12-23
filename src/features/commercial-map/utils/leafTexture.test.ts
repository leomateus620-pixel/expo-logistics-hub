import { createHash } from "node:crypto";
import type { DataTexture } from "three";
import { describe, expect, it } from "vitest";

import { createPilotLeafAtlas } from "../components/canvas/vegetationPilotMaterial";
import { createInternalLeafAtlas } from "./internalTreeVisuals";

function levels(texture: DataTexture) {
  return texture.mipmaps as {
    data: Uint8Array;
    width: number;
    height: number;
  }[];
}

function signature(texture: DataTexture) {
  const digest = createHash("sha256");
  for (const { data } of levels(texture)) digest.update(data);
  return digest.digest("hex");
}

describe("texturas da vegetação do parque", () => {
  // 9 níveis RGBA completos, medidos antes de substituir a ordenação pelo histograma.
  it.each([
    [
      "piloto",
      createPilotLeafAtlas,
      "d335ae5b7dc83fa87c44ab3826143c2e09d39cd519314ab53def8d0c9960db9f",
    ],
    [
      "interior",
      createInternalLeafAtlas,
      "c8931ea82ae3e39c7e68df4e7e995b20019293c44a42a73e1dfcc97870e843d7",
    ],
  ] as const)(
    "mantém os pixels e o descarte independente de cada cena (%s)",
    (_, create, original) => {
      const first = create();
      const second = create();
      expect(signature(first)).toBe(original);
      expect(first).not.toBe(second);
      expect(levels(first)).toHaveLength(9);
      expect(first.image.data).toBe(levels(first)[0].data);
      levels(first).forEach((level, i) => {
        expect(level.width).toBe(256 >> i);
        expect(level.height).toBe(level.width);
        expect(level.data.buffer).not.toBe(levels(second)[i].data.buffer);
        level.data.fill(0);
      });
      first.dispose();
      const next = create();
      expect(signature(second)).toBe(original);
      expect(signature(next)).toBe(original);
      second.dispose();
      next.dispose();
    },
  );
});
