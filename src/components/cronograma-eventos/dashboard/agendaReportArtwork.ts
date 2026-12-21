import type { jsPDF } from "jspdf";
import { FENASOJA_2028_COLORS as brand } from "@/lib/fenasoja-brand";

/** A small sunrise over furrows, printed as paths at the edge of the title strip. */
export function drawLandscape(pdf: jsPDF, x: number, y: number) {
  pdf.saveGraphicsState();
  pdf.rect(x, y, 172, 62, null).clip().discardPath();
  pdf.setFillColor(brand.gold).circle(x + 100, y + 32, 14, "F");
  pdf
    .setFillColor("#183A78")
    .moveTo(x, y + 62)
    .curveTo(x + 42, y + 28, x + 113, y + 20, x + 172, y + 48)
    .lineTo(x + 172, y + 62)
    .fill();
  pdf
    .setFillColor("#0D2853")
    .moveTo(x + 39, y + 62)
    .curveTo(x + 72, y + 26, x + 131, y + 36, x + 172, y + 14)
    .lineTo(x + 172, y + 62)
    .fill();
  pdf.setLineWidth(0.85).setDrawColor("#476BA6");
  for (let i = 0; i < 7; i++) {
    pdf
      .moveTo(x + 39 + i * 21, y + 63)
      .curveTo(
        x + 72 + i * 12,
        y + 26 + i * 3,
        x + 131 + i * 5,
        y + 36 + i * 3,
        x + 172,
        y + 14 + i * 6,
      )
      .stroke();
  }
  pdf
    .setDrawColor(brand.gold)
    .setLineWidth(1.2)
    .moveTo(x + 39, y + 62)
    .curveTo(x + 72, y + 26, x + 131, y + 36, x + 172, y + 14)
    .stroke();
  pdf.restoreGraphicsState();
}

/** Outline symbols at their final size in points. The label is always printed as text. */
export function drawReportIcon(
  pdf: jsPDF,
  label: string,
  x: number,
  y: number,
) {
  pdf
    .saveGraphicsState()
    .setLineWidth(1.05)
    .setLineCap("round")
    .setLineJoin("round")
    .setDrawColor(brand.indigo);
  const line = (a: number, b: number, c: number, d: number) =>
    pdf.line(x + a, y + b, x + c, y + d);
  const person = (cx: number, cy: number) => {
    pdf.circle(x + cx, y + cy, 1.95);
    pdf
      .moveTo(x + cx - 3.6, y + cy + 6.4)
      .curveTo(
        x + cx - 3.6,
        y + cy + 2.1,
        x + cx + 3.6,
        y + cy + 2.1,
        x + cx + 3.6,
        y + cy + 6.4,
      )
      .stroke();
  };
  switch (label) {
    case "Período":
      pdf.roundedRect(x + 1.2, y + 2, 9.6, 8.7, 1.3, 1.3);
      line(1.3, 4.8, 10.7, 4.8);
      line(3.6, 1, 3.6, 3.2);
      line(8.4, 1, 8.4, 3.2);
      break;
    case "Emissão":
      pdf.circle(x + 6, y + 6, 4.9);
      line(6, 3.1, 6, 6);
      line(6, 6, 8.2, 7.2);
      break;
    case "Local":
      pdf
        .moveTo(x + 6, y + 11)
        .curveTo(x - 3.8, y - 2.2, x + 15.8, y - 2.2, x + 6, y + 11)
        .stroke();
      pdf.circle(x + 6, y + 4.6, 1.3);
      break;
    case "Comissão":
    case "Comissões":
      pdf.roundedRect(x + 4.1, y + 0.8, 3.8, 3.1, 0.55, 0.55);
      pdf.roundedRect(x + 0.5, y + 8, 3.8, 3.1, 0.55, 0.55);
      pdf.roundedRect(x + 7.7, y + 8, 3.8, 3.1, 0.55, 0.55);
      line(6, 4, 6, 6);
      line(2.4, 6, 9.6, 6);
      line(2.4, 6, 2.4, 8);
      line(9.6, 6, 9.6, 8);
      break;
    case "Subevento":
      line(2, 1, 2, 7);
      line(2, 7, 10, 7);
      line(7, 4, 10, 7);
      line(7, 10, 10, 7);
      break;
    case "Convidados externos":
      person(4, 3.6);
      line(7.5, 4.5, 11, 1);
      line(8.4, 1, 11, 1);
      line(11, 1, 11, 3.6);
      break;
    case "Convidados":
    case "Corresponsáveis":
      person(4.2, 3.6);
      pdf
        .moveTo(x + 8.3, y + 1.8)
        .curveTo(x + 10.3, y + 2.1, x + 10.3, y + 5, x + 8.3, y + 5.4)
        .stroke();
      pdf
        .moveTo(x + 8.9, y + 7.2)
        .curveTo(x + 10.3, y + 7.6, x + 11, y + 8.6, x + 11, y + 10)
        .stroke();
      break;
    default:
      person(6, 3.5);
  }
  pdf.restoreGraphicsState();
}
