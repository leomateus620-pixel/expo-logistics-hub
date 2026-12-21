import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createAgendaReportPdf } from "@/components/cronograma-eventos/dashboard/agendaReportPdf";
import {
  emptyReportFilters,
  indexAgendaReport,
  type ReportDocument,
} from "@/components/cronograma-eventos/dashboard/agendaReport";
import { visualReport } from "@/components/cronograma-eventos/dashboard/agendaReportVisual";
import { createVisualReportPdf } from "@/components/cronograma-eventos/dashboard/agendaReportVisualPdf";

const fonts = {
  regular: readFileSync("src/assets/fonts/hind-regular.ttf", "base64"),
  bold: readFileSync("src/assets/fonts/hind-bold.ttf", "base64"),
  display: readFileSync("src/assets/fonts/archivo-black.ttf", "base64"),
  symbol: new Uint8Array(
    readFileSync("public/alvorada/fenasoja-symbol-official.png"),
  ),
};
const report: ReportDocument = {
  summary: [
    ["Período", "Todo o período"],
    ["Comissão", "Todas as comissões"],
    ["Local", "Todos os locais"],
  ],
  events: [],
};
const event: ReportDocument["events"][number] = {
  title: "Planejamento da recepção",
  period: "10 de novembro de 2026 · 14:00 às 18:30",
  month: "novembro de 2026",
  fields: [
    ["Local", "Salão"],
    ["Comissões", "Recepção"],
    ["Responsáveis", "José"],
    ["Convidados", "Íris"],
  ],
};
function pages(events: ReportDocument["events"]) {
  const pdf = createAgendaReportPdf(
    { ...report, events },
    fonts,
    new Date("2026-12-01T01:30:00Z"),
  );
  const raw = Buffer.from(pdf).toString("latin1");
  expect(raw.startsWith("%PDF-")).toBe(true);
  return raw.match(/\/Type\s*\/Page\b/g)?.length;
}

it("reserva o painel de filtros, mantém quatro fichas na primeira folha e cinco nas próximas", () => {
  expect(pages([event])).toBe(1);
  expect(pages(Array(4).fill(event))).toBe(1);
  expect(pages(Array(5).fill(event))).toBe(2);
  expect(pages(Array(9).fill(event))).toBe(2);
  expect(pages(Array(10).fill(event))).toBe(3);
});

it("mantém o resumo em uma ou duas folhas mesmo com rótulos longos e mais de 36 meses", () => {
  for (const n of [1, 6, 12, 30, 37]) {
    const index = indexAgendaReport(
      Array.from({ length: n }, (_, i) => ({
        id: String(i),
        date: new Date(Date.UTC(2026, 6 + i, 1)).toISOString().slice(0, 10),
        year: 2026 + Math.floor((6 + i) / 12),
        title: "Encontro",
        category: "logistica" as const,
        priority: "medium" as const,
        kind: "meeting" as const,
        status: "completed" as const,
        summary: "",
        location: "W".repeat(260),
        responsiblesRel: [
          { userId: "p" + i, name: "Á".repeat(180), isPrimary: true },
        ],
      })),
    );
    const data = visualReport(index, index.rows, {
      ...emptyReportFilters,
      location: index.locations[0].key,
    });
    expect(data.count).toBe(n);
    expect(data.people.monthCount).toBe(n);
    expect(data.people.months.length).toBe(Math.min(n, 36));
    if (n === 37) expect(data.people.months.at(-1)?.month).toBe("2029-07");
    const bytes = createVisualReportPdf(
      data,
      fonts,
      new Date("2026-12-01T01:30:00Z"),
    );
    const raw = Buffer.from(bytes).toString("latin1");
    expect(raw.startsWith("%PDF-")).toBe(true);
    expect(raw.match(/\/Type\s*\/Page\b/g)).toHaveLength(n === 1 ? 1 : 2);
  }
});

it("divide a ficha de 820 pessoas, inclusive nomes acentuados e palavras maiores que a coluna", () => {
  const names = Array.from(
    { length: 819 },
    (_, i) => "Íris D’Ávila Gonçalves-Sá " + String(i + 2).padStart(4, "0"),
  );
  expect(
    pages([
      {
        ...event,
        fields: [...event.fields.slice(0, 3), ["Convidados", names]],
      },
    ]),
  ).toBe(12);
  expect(
    pages([
      {
        ...event,
        title: "Á".repeat(250),
        fields: [["Local", "W".repeat(260)]],
      },
    ]),
  ).toBe(1);
});
