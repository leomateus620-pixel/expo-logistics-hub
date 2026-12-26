import { describe, expect, it } from "vitest";
import { electricalGrid } from "./grid";
import { utilities } from "./utilities";
import type { Atlas, Linkage } from "./atlas";
import { ELECTRICAL_INFRASTRUCTURE_REFERENCE } from "@/features/commercial-map/data/electricalInfrastructure";

const atlas: Atlas = {
  reference: "teste",
  routes: [],
  points: [
    {
      code: "pole-ref-001",
      label: "Poste",
      kind: "pole",
      drawing: "A0",
      network: "power",
      uv: [40, 70],
      xz: [1, 4],
    },
    {
      code: "transformer-ref-002",
      label: "Transformador 002",
      kind: "transformer",
      drawing: "A3",
      network: "power",
      xz: [9, 9],
      support: "pole-ref-001",
    },
  ],
};
const node = atlas.points[1].code;
const pole = atlas.points[0].code;
const link: Linkage = {
  code: node,
  node: "asset",
  sector: "Ensaio",
  label: "Transformador vistoriado",
  stale: false,
  mount: { mode: "pole", pole, height: 4, offset: 1, rotation: 90 },
};

describe("Origem e representação dos equipamentos do parque", () => {
  it.each<{ name: string; links: Linkage[] }>([
    { name: "sem vistoria", links: [] },
    { name: "revisão obsoleta", links: [{ ...link, stale: true }] },
    {
      name: "suporte não confirmado",
      links: [{ ...link, mount: { mode: "unconfirmed" } }],
    },
    {
      name: "geometria de montagem incompleta",
      links: [{ ...link, mount: { mode: "pole", pole, height: 3 } }],
    },
    {
      name: "poste ausente da planta",
      links: [{ ...link, mount: { ...link.mount!, pole: "pole-ref-999" } }],
    },
  ])(
    "identifica o transformador da comissão sem construir suporte com $name",
    ({ links }) => {
      const grid = electricalGrid(atlas, links, []);
      expect(grid.positions.get(pole)?.renderPosition).toEqual([1, 4]);
      expect(grid.positions.has(node)).toBe(false);
      expect(grid.connections).toEqual([]);
      const marker = utilities(atlas, grid, links, []).find(
        (row) => row.technical?.code === node,
      )!;
      expect(marker).toMatchObject({
        layer: "transformers",
        anchor: [9, 9],
        label: "Transformador 002",
      });
      expect(marker.altitude).toBeGreaterThan(1);
      expect(marker.technical?.support).toBeUndefined();
      expect(marker.technical?.suggestedSupport).toBe(pole);
    },
  );
  it("preserva as sete caixas como referências de arquivo e identifica os 13 transformadores da comissão", () => {
    const points = Array.from({ length: 20 }, (_, i) => ({
      ...atlas.points[1],
      code: "transformer-ref-" + String(i + 1).padStart(3, "0"),
    }));
    const sheet = { ...atlas, points };
    const grid = electricalGrid(sheet, [], []);
    const pins = utilities(sheet, grid, [], []);
    expect(pins.filter((p) => p.layer === "transformers")).toHaveLength(13);
    expect(
      pins.filter((p) => p.layer === "legacy").map((p) => p.technical?.code),
    ).toEqual(
      ["001", "008", "009", "010", "011", "012", "018"].map(
        (s) => "transformer-ref-" + s,
      ),
    );
    expect(grid.positions.size).toBe(0);
    expect(pins.every((p) => !p.technical?.suggestedSupport)).toBe(true);
  });
  it("usa o poste da revisão e a transformação local para volume, ícone e ramal", () => {
    const links = [link];
    const grid = electricalGrid(atlas, links, []);
    const mount = grid.positions.get(node)!;
    const host = grid.positions.get(pole)!;
    const scale =
      ELECTRICAL_INFRASTRUCTURE_REFERENCE.sceneScale.worldUnitsPerMeter;
    expect(mount.bracket).toMatchObject({
      host: pole,
      integrated: false,
      axis: host.renderPosition,
    });
    expect(mount.groundElevation - host.groundElevation).toBeCloseTo(4 * scale);
    expect(
      Math.hypot(mount.renderPosition[0] - 1, mount.renderPosition[1] - 4),
    ).toBeCloseTo(scale);
    expect(grid.connections[0]).toMatchObject({
      fromNodeId: host.node.id,
      toNodeId: mount.node.id,
      kind: "TRANSFORMER_SERVICE_DROP",
    });
    const pin = utilities(atlas, grid, links, []).find(
      (row) => row.technical?.code === node,
    )!;
    expect(pin.technical?.suggestedSupport).toBeUndefined();
    expect(pin).toMatchObject({
      label: link.label,
      layer: "transformers",
      anchor: mount.renderPosition,
      node_id: "asset",
    });
  });
});
