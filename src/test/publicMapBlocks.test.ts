import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { OFFICIAL_REFERENCE_DATA } from "@/features/commercial-map/data/officialReference2026";
import {
  publicFocusBounds,
  type PublicExternalScenePolicy,
} from "@/features/commercial-map/public/publicScenePolicy";
import { publicOrientationEntities } from "@/features/commercial-map/utils/territorialOrientationInputs";
import { prepareTerritorialOrientation } from "@/features/commercial-map/utils/territorialOrientation";
import { PublicMapLabelLayout } from "@/features/commercial-map/components/canvas/publicMapLabelLayout";

const { entities, lots } = OFFICIAL_REFERENCE_DATA;

function scope(blocks: string, park = false) {
  const published = lots.filter(
    (lot) => lot.block && blocks.split("").includes(lot.block),
  );
  const ids = new Set(published.map((lot) => lot.entityId));
  const policy: PublicExternalScenePolicy = {
    ...(park
      ? ({
          mode: "public-park",
          vegetationEnabled: true,
          contextAppearance: "natural",
        } as const)
      : ({
          mode: "public-external",
          vegetationEnabled: false,
          contextAppearance: "grayscale",
        } as const)),
    activeScope: ids,
    interactiveEntityIds: ids,
    interactiveLotIds: new Set(published.map((lot) => lot.id)),
    focusBounds: publicFocusBounds(entities.filter((e) => ids.has(e.id))),
  };
  return { published, policy };
}

describe("Quadras nas cenas públicas", () => {
  it.each(["UTPOVQ", "MGLFJEID", "RS", "UTPOVQMGLFJEIDRS"])(
    "inclui no atlas apenas as quadras dos lotes publicados em %s",
    (blocks) => {
      const { published, policy } = scope(blocks, blocks.length === 16);
      const scoped = publicOrientationEntities(entities, published, policy);
      const labels = prepareTerritorialOrientation(
        scoped,
        published,
        [],
      ).filter((label) => label.kind === "block");
      expect(labels.map((item) => item.name).sort()).toEqual(
        blocks
          .split("")
          .map((x) => "Quadra " + x)
          .sort(),
      );
      for (const label of labels) {
        expect(policy.activeScope.has(label.id)).toBe(false);
        expect(policy.interactiveEntityIds.has(label.id)).toBe(false);
      }
    },
  );

  it("ignora vínculos ausentes, divergentes, arquivados e de outro projeto", () => {
    const { published, policy } = scope("U");
    const lot = published[0],
      parcel = entities.find((e) => e.id === lot.entityId)!,
      parent = entities.find((e) => e.id === parcel.parentEntityId)!;
    for (const candidate of [
      { ...parent, projectId: "outro" },
      { ...parent, isArchived: true },
      { ...parent, id: "outra" },
      { ...parent, publicIdentifier: "QUADRA-T" },
    ]) {
      expect(
        publicOrientationEntities([parcel, candidate], [lot], policy),
      ).toEqual([parcel]);
    }
    expect(publicOrientationEntities([parcel, parent], [], policy)).toEqual([
      parcel,
    ]);
    expect(
      publicOrientationEntities([parcel, parent], [lot], {
        ...policy,
        activeScope: new Set(),
      }),
    ).toEqual([]);
  });

  it("preserva a quadra na visão geral e prioriza o lote selecionado ou ampliado", () => {
    const layout = new PublicMapLabelLayout(),
      camera = new PerspectiveCamera();
    const box = { x0: 10, y0: 15, x1: 80, y1: 40 };
    let detailed = false,
      selected = false,
      block = false,
      number = false;
    layout.register("lots", (frame) => {
      number = !frame.isOccupied(box) && !frame.overlapsBlock(box);
    });
    layout.register("blocks", (frame) => {
      block = frame.reserveBlock(box);
    });
    layout.register("selectedLot", (frame) => {
      if (detailed) frame.detailedLots.set("lote", box);
      if (selected) frame.reserve(box);
    });
    layout.update(camera, 390, 844);
    expect([block, number]).toEqual([true, false]);
    detailed = true;
    layout.invalidate();
    layout.update(camera, 390, 844);
    expect([block, number]).toEqual([false, true]);
    detailed = false;
    selected = true;
    layout.invalidate();
    layout.update(camera, 390, 844);
    expect([block, number]).toEqual([false, false]);
  });
});
