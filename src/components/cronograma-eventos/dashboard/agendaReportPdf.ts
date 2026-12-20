import { jsPDF } from "jspdf";
import { FENASOJA_2028_COLORS as brand } from "@/lib/fenasoja-brand";
import type { ReportDocument, ReportField } from "./agendaReport";

const margin = 38; // 13.4 mm
const bodyTop = 65;
const labelWidth = 112;
const muted = "#415578";
const rule = "#B8C6DF";
const emission = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

type Field = {
  label: string;
  lines: string[];
  size: number;
  height: number;
  bold: boolean;
};

export function createAgendaReportPdf(
  report: ReportDocument,
  fonts: { regular: string; bold: string },
  issuedAt = new Date(),
) {
  const pdf = new jsPDF({
    unit: "pt",
    format: "a4",
    orientation: "portrait",
    compress: true,
    putOnlyUsedFonts: true,
  });
  pdf.setProperties({ title: "Eventos realizados | Agenda FENASOJA" });
  for (const style of ["normal", "bold"] as const) {
    const name = "Hind-" + style + ".ttf";
    pdf.addFileToVFS(name, style === "normal" ? fonts.regular : fonts.bold);
    pdf.addFont(name, "Hind", style);
  }
  const { width, height } = pdf.internal.pageSize;
  const right = width - margin;
  const bottom = height - 54;
  const count = report.events.length;
  const total = count === 1 ? "1 evento" : count + " eventos";
  const stamp = "Emitido em " + emission.format(issuedAt) + " (Brasília)";
  const font = (size: number, bold = false) =>
    pdf.setFont("Hind", bold ? "bold" : "normal").setFontSize(size);
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    bold = false,
    end = false,
  ) {
    font(size, bold)
      .setTextColor(color)
      .text(value, x, y, { align: end ? "right" : "left" });
  }
  function divider(y: number) {
    pdf.setDrawColor(rule).setLineWidth(0.65).line(margin, y, right, y);
  }
  function field([label, value]: ReportField): Field {
    const title = !label;
    const bold = title || label === "Subevento";
    const size = title ? 14 : bold ? 11.5 : 11;
    const available = right - margin - (title ? 0 : labelWidth);
    const clean =
      value.normalize("NFC").replace(/\s+/g, " ").trim() || "Não informado";
    font(size, bold);
    // Keep compound names together, especially across page breaks. A name
    // longer than the entire column still wraps using the actual font metrics.
    const lines: string[] = [];
    const parts = label && !bold ? clean.split(" · ") : [clean];
    for (const part of parts) {
      const last = lines.length - 1;
      const joined = lines[last] + " · " + part;
      if (last >= 0 && pdf.getTextWidth(joined) <= available - 2)
        lines[last] = joined;
      else lines.push(...pdf.splitTextToSize(part, available - 2));
    }
    return { label, lines, size, height: title ? 18 : 15, bold };
  }

  let y = bodyTop;
  function nextPage() {
    pdf.addPage();
    y = bodyTop;
  }

  // The baseline advances by the measured line height. Repeat the field name
  // after a page break, including when a single list spans multiple pages.
  function draw(fields: Field[], resume: () => void) {
    for (const [index, item] of fields.entries()) {
      const { label, lines, height: step, size, bold } = item;
      const keep = bold
        ? lines.length * step + (fields[index + 1]?.height ?? 0)
        : step;
      if (y + keep > bottom && keep < bottom - bodyTop - 32 && y > bodyTop + 32)
        resume();
      const labelSize = label
        ? Math.min(
            10,
            (10 * (labelWidth - 8)) / font(10, true).getTextWidth(label),
          )
        : 0;
      for (const [line, value] of lines.entries()) {
        const overflow = y + step > bottom;
        if (overflow) resume();
        const baseline = y + size;
        if (label && (!line || overflow)) {
          text(
            label,
            margin,
            baseline,
            labelSize,
            bold ? brand.indigo : muted,
            true,
          );
        }
        text(
          value,
          margin + (label ? labelWidth : 0),
          baseline,
          size,
          bold && label ? brand.indigo : brand.navy,
          bold,
        );
        y += step;
      }
      y += 1.5;
    }
  }

  text("Eventos realizados", margin, y + 23, 24, brand.navy, true);
  text(total, right, y + 22, 13, brand.indigo, true, true);
  y += 35;
  draw(report.summary.map(field), nextPage);
  y += 10;

  for (const [index, entry] of report.events.entries()) {
    const number = "Evento " + String(index + 1).padStart(2, "0");
    const fields = [field(["", entry.title]), ...entry.fields.map(field)];
    const required = fields.reduce(
      (sum, item) => sum + item.lines.length * item.height + 1.5,
      26,
    );
    const firstLines =
      26 + Math.min(fields[0].lines.length * 18, bottom - bodyTop - 56) + 30;
    if (y + (required <= bottom - bodyTop ? required : firstLines) > bottom)
      nextPage();

    function eventHeading(continued: boolean) {
      if (y > bodyTop) divider(y);
      text(entry.period, margin, y + 16, 10, brand.indigo, true);
      text(
        number + (continued ? " · continuação" : ""),
        right,
        y + 16,
        10,
        muted,
        true,
        true,
      );
      y += 26;
    }
    eventHeading(false);
    draw(fields, () => {
      nextPage();
      eventHeading(true);
    });
    y += 12;
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFillColor(brand.indigo).rect(margin, 29, 5, 14, "F");
    pdf.setFillColor(brand.gold).rect(margin, 43, 5, 5, "F");
    text("FENASOJA", margin + 13, 44, 15, brand.indigo, true);
    text("AGENDA", margin + 94, 43, 10, brand.navy, true);
    text(stamp, right, 43, 9.5, muted, false, true);
    divider(56);
    divider(height - 43);
    text("Eventos realizados   /   " + total, margin, height - 27, 9.5, muted);
    text(
      "Página " + page + " de " + pages,
      right,
      height - 27,
      9.5,
      muted,
      false,
      true,
    );
  }
  return pdf.output("arraybuffer");
}
