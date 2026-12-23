import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { composePDF } from "../pdf";
import { csv, safeCell, type DocumentData } from "../output";
import { bottom, createPaper, ink, pen, top } from "./brand";
import { table } from "./table";
import { contours, legend, warning, type Risk } from "../../network/notice";
import { milliwatts, powerSum, wattsLabel } from "../../network/load";

const emblem = new Uint8Array(
  readFileSync("public/alvorada/fenasoja-symbol-official.png"),
);
const test: DocumentData = {
  title: "Requisição de materiais",
  edition: 2028,
  subtitle: "Pavilhões",
  at: "2026-12-23T00:00:00Z",
  sections: [],
};
describe("Caderno da Infraestrutura", () => {
  it("mantém o símbolo oficial, a fonte da marca e a paginação em um PDF de muitas linhas", () => {
    const doc = composePDF(
      {
        ...test,
        sections: [
          {
            title: "Retorno ao depósito",
            columns: ["Código", "Material", "Recebido", "Avariado"],
            widths: [16, 48, 18, 18],
            numeric: [2, 3],
            rows: Array.from({ length: 91 }, (_, i) => [
              "T-" + i,
              "Tinta acrílica para o pavilhão",
              3,
              i % 2,
            ]),
            total: ["", "Total", 273, 45],
          },
        ],
      },
      emblem,
    );
    const pdf = Buffer.from(doc.output("arraybuffer")).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(doc.getNumberOfPages()).toBeGreaterThan(3);
    expect(pdf).toMatch(/\/Subtype \/Image/);
    expect(pdf).toMatch(/\/FontFile2/);
    expect(pdf).toContain("pt-BR");
    expect(pdf).not.toMatch(/\bNaN\b|\bInfinity\b/);
  });
  it("repete o cabeçalho e mantém cada linha de uma célula extensa exatamente uma vez", () => {
    const pdf = createPaper("Teste", "Papel");
    const draw = vi.spyOn(pdf, "text");
    const rows = Array.from({ length: 190 }, (_, i) => "linha" + i);
    table(
      pdf,
      {
        title: "Relato",
        columns: ["Objeto", "Histórico"],
        rows: [["Trecho", rows.join("\n")]],
        total: ["Saldo", "Confirmado"],
      },
      top,
      ink.indigo,
    );
    const lines = draw.mock.calls.map(([s]) => s);
    expect(lines.filter((v) => v === "Objeto")).toHaveLength(
      pdf.getNumberOfPages(),
    );
    expect(lines.filter((v) => String(v).startsWith("linha"))).toEqual(rows);
    expect(lines.filter((v) => v === "Confirmado")).toHaveLength(1);
    for (const [, x, y] of draw.mock.calls) {
      expect(x).toBeGreaterThanOrEqual(16);
      expect(x).toBeLessThanOrEqual(194.01);
      expect(y).toBeGreaterThanOrEqual(top);
      expect(y).toBeLessThanOrEqual(bottom);
    }
  });
  it("converte cabeçalho maior que a página e colunas inviáveis em pares de campo e valor", () => {
    for (const section of [
      { columns: ["Código", "Observações ".repeat(270)] },
      { columns: ["Código", "Material"], widths: [1, 1000] },
    ]) {
      const pdf = createPaper("Teste", "Papel");
      const draw = vi.spyOn(pdf, "text");
      table(
        pdf,
        { ...section, title: "Materiais", rows: [["A-01", "Cabo"]] },
        bottom - 1,
        ink.indigo,
      );
      const fields = draw.mock.calls.map(([s]) => s);
      expect(fields).toContain("Conteúdo");
      expect(fields.filter((v) => v === "Cabo")).toHaveLength(1);
      expect(pdf.getNumberOfPages()).toBeLessThan(12);
    }
  });
  it("quebra códigos extensos na largura exata da fonte", () => {
    const { split, width } = pen(createPaper("Teste", "Papel"));
    const lines = split("UMCÓDIGOLONGO".repeat(40), 13, 11, "bold");
    expect(lines.join("")).toBe("UMCÓDIGOLONGO".repeat(40));
    expect(lines.every((s) => width(s, 11, "bold") <= 13.01)).toBe(true);
  });
  it("mantém as grandezas numéricas e impede comandos em rótulos de planilha", () => {
    for (const s of [
      "=1+1",
      " \t-525",
      "@a",
      "\u200B=9",
      "\t123",
      "\u0000+1",
      "\r\n3",
    ])
      expect(safeCell(s)).toMatch(/^"'/);
    expect(csv([["Medição; 1", -1.2, '4"']])).toBe(
      '\uFEFF"Medição; 1";-1,2;"4"""\r\n',
    );
  });
});
describe("Conteúdo técnico", () => {
  it("E02 soma em miliwatts e sinaliza potência desconhecida e fração de quantidade", () => {
    const items = [
      { quantity: 2, power: 3000, unit: "W" },
      { quantity: 1, power: 6, unit: "kW" },
      { quantity: 3, power: 500, unit: "W" },
    ];
    expect(powerSum(items)).toEqual({ partial: false, total: 13500000n });
    expect(wattsLabel(powerSum(items).total)).toBe("13.500 W");
    expect(powerSum([...items, { quantity: 2, unit: "W" }]).partial).toBe(true);
    expect(milliwatts({ quantity: 0.5, power: 6, unit: "kW" })).toBeNull();
    expect(milliwatts({ quantity: 100, power: "0.001", unit: "kW" })).toBe(
      100000n,
    );
  });
  it("M06 mantém o furo do lote e separa irrigação, hidrantes e poços na legenda", () => {
    const r: Risk = {
      id: "1",
      lot_id: "A",
      code: "A",
      at: test.at,
      entity_id: "B",
      geometry_version: 1,
      base_revision: "1",
      uncertain: true,
      source_coverage: true,
      conflict: false,
      outdated: false,
      result: "crossing",
      calibrated: false,
      events: [],
      geometry: [
        [
          [
            [0, 0],
            [0, 4],
            [4, 4],
            [4, 0],
            [0, 0],
          ],
          [
            [1, 1],
            [2, 1],
            [2, 2],
            [1, 2],
            [1, 1],
          ],
        ],
      ],
      hits: ["well", "irrigation", "hydrant"].map((kind) => ({
        source: kind,
        kind,
        accuracy: "visual",
        revision: "1",
        relation: "crossing",
        network: kind === "hydrant" ? "hydrant_supply" : "distribution",
        parts: [[[2, 3]]],
      })),
    };
    expect(contours(r).map((c) => c.role)).toEqual([
      "outline",
      "hole",
      "well",
      "irrigation",
      "hydrant_supply",
    ]);
    expect(legend(r)).toMatch(/Poço.+Irrigação.+hidrantes/);
    expect(legend(r)).not.toContain("Abastecimento");
    expect(warning).toContain("não autoriza");
  });
});
