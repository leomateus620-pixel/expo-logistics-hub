import { describe, expect, it } from "vitest";
import { OFFICIAL_EXTERIOR_ENTITIES } from "@/features/commercial-map/data/officialExterior2026";
import openings from "@/features/commercial-map/data/pavilionExteriorOpenings.json";
import {
  commercialPavilionModelBounds,
  COMMERCIAL_PAVILION_DEFINITIONS,
  createCommercialPavilionLayout,
  type CommercialPavilionOfficialAccessPlan,
} from "@/features/commercial-map/utils/commercialPavilions";
import { strategicLandmarkBounds } from "@/features/commercial-map/utils/landmarks";
import {
  pavilionEntranceSlab,
  pavilionEntranceTrim,
  pavilionPlanSign,
} from "@/features/commercial-map/utils/pavilionEntranceTrim";

describe("pavilion fronts from plans", () => {
  for (const id of ["B2", "B10"] as const) {
    it("keeps the entire entrance free in " + id, () => {
      const entity = OFFICIAL_EXTERIOR_ENTITIES.find(
        (e) => e.publicIdentifier === id,
      )!;
      const def = COMMERCIAL_PAVILION_DEFINITIONS[id];
      const bounds = commercialPavilionModelBounds(
        strategicLandmarkBounds(entity),
        def.facingRadians,
      );
      const layout = createCommercialPavilionLayout(
        bounds,
        def,
        undefined,
        openings[id] as CommercialPavilionOfficialAccessPlan,
      );
      const { trim, metal, canopies, top, path } = pavilionEntranceTrim(layout);
      const front = layout.exterior.facade.entrances;
      expect(front.length).toBe(id === "B2" ? 3 : 1);
      expect(canopies).toHaveLength(front.length);
      for (const door of front)
        for (const box of [...trim, ...metal, ...canopies]) {
          const clear =
            Math.abs(box.position[0] - door.centerX) >=
            (box.scale[0] + door.width) / 2 - 1e-6;
          expect(
            clear ||
              box.position[1] - box.scale[1] / 2 >=
                door.centerY + door.height / 2 - 1e-6,
          ).toBe(true);
        }
      const { slab } = layout.exterior;
      const floor = pavilionEntranceSlab(layout);
      floor.computeBoundingBox();
      expect(floor.boundingBox!.max.y).toBeCloseTo(slab.height, 6);
      expect(floor.boundingBox!.max.z).toBeCloseTo(
        slab.depth / 2 + path.length,
        6,
      );
      expect(path.at(path.start)).toBeCloseTo(slab.height, 6);
      expect(path.at(path.start + path.length)).toBeCloseTo(
        id === "B10" ? 0.032 : 0.068,
        6,
      );
      const feet = metal.filter((item) => item.scale[0] === 0.046);
      expect(feet).toHaveLength(front.length * 2);
      for (const foot of feet) {
        const [x, y, z] = foot.position;
        expect(y - foot.scale[1] / 2).toBeLessThanOrEqual(path.at(z) - 0.001);
        expect(y + foot.scale[1] / 2).toBeGreaterThan(path.at(z));
        expect(
          front.some(
            (d) => Math.abs(d.centerX - x) + 0.023 < (d.width + 0.21) / 2,
          ),
        ).toBe(true);
      }
      if (id === "B10") {
        const road = OFFICIAL_EXTERIOR_ENTITIES.find(
          (e) => e.publicIdentifier === "RUA-PARAGUAI",
        )!;
        expect(bounds.centerZ + floor.boundingBox!.max.z).toBeCloseTo(
          strategicLandmarkBounds(road).minZ,
          5,
        );
      }
      floor.dispose();
      const [x, y, z] = pavilionPlanSign(layout, 1, top);
      const canopy = canopies.find((b) => Math.abs(b.position[0] - x) < 0.001)!;
      expect(y - 0.125 - 0.05).toBeCloseTo(top, 6);
      expect(top).toBeCloseTo(canopy.position[1] + canopy.scale[1] / 2, 6);
      expect(Math.abs(z - canopy.position[2])).toBeLessThan(
        canopy.scale[2] / 2,
      );
    });
  }
});
