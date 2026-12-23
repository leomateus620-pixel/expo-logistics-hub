import { describe, expect, it } from "vitest";
import { clusterBadge, countIcon, markIcon } from "./symbols";
import { clusters, type Located } from "./model";

describe("Sinal do transformador no suporte", () => {
  const marks: Located[] = [
    { layer: "poles", id: "suporte", sector: "", label: "Poste" },
    {
      layer: "transformers",
      id: "equipamento",
      sector: "",
      label: "Transformador",
    },
    { layer: "power", id: "ponto", sector: "", label: "Entrada" },
  ];
  it("preserva a quantidade, o raio e os dois destinos após agrupar em qualquer ordem", () => {
    for (const order of [
      [0, 1],
      [1, 0],
    ]) {
      const groups = clusters(order.map((i) => ({ x: 68, y: 60 + i, i })));
      const ids = groups[0].ids;
      expect(groups).toHaveLength(1);
      expect(clusterBadge(ids, marks)).toBe(markIcon(marks[1]));
      expect(clusterBadge(ids, marks)).not.toBe(countIcon(ids.length));
      expect(ids).toEqual(order);
    }
  });
  it("não duplica o ícone isolado nem sinaliza um poste sem transformador", () => {
    expect(clusterBadge([1], marks)).toBeUndefined();
    expect(clusterBadge([0, 2], marks)).toBeUndefined();
  });
});
