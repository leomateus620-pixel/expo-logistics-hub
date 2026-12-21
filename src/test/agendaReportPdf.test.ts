import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createAgendaReportPdf } from "@/components/cronograma-eventos/dashboard/agendaReportPdf";
import type { ReportDocument } from "@/components/cronograma-eventos/dashboard/agendaReport";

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
