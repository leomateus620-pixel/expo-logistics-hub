import { jsPDF } from "jspdf";
import { FENASOJA_2028_COLORS as brand } from "@/lib/fenasoja-brand";
import { drawReportIcon } from "./agendaReportArtwork";

const margin = 38; // 13.4 mm
const muted = "#394D69";
const rule = "#C7D3E4";
const white = "#FFFFFF";
const emission = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export type Assets = {
  regular: string;
  bold: string;
  display: string;
  symbol?: Uint8Array;
};

export function createReportPaper(
  title: string,
  count: number,
  assets: Assets,
  issuedAt = new Date(),
) {
  const pdf = new jsPDF({
    unit: "pt",
    format: "a4",
    orientation: "portrait",
    compress: true,
    putOnlyUsedFonts: true,
  });
  pdf.setProperties({ title: title + " | Agenda FENASOJA" });
  pdf.setLanguage("pt-BR");
  for (const style of ["normal", "bold"] as const) {
    const name = "Hind-" + style + ".ttf";
    pdf.addFileToVFS(name, style === "normal" ? assets.regular : assets.bold);
    pdf.addFont(name, "Hind", style);
  }
  pdf.addFileToVFS("ArchivoBlack.ttf", assets.display);
  pdf.addFont("ArchivoBlack.ttf", "Archivo", "normal");
  const { width, height } = pdf.internal.pageSize;
  const right = width - margin;
  const content = right - margin;
  const bottom = height - 57;
  const noun = count === 1 ? "evento" : "eventos";
  const stamp = "Emitido em " + emission.format(issuedAt) + " (Brasília)";
  const font = (size: number, bold = false, display = false) =>
    pdf
      .setFont(display ? "Archivo" : "Hind", bold ? "bold" : "normal")
      .setFontSize(size);
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    bold = false,
    align: "left" | "right" | "center" = "left",
    display = false,
  ) {
    font(size, bold, display).setTextColor(color).text(value, x, y, { align });
  }
  function ruleAt(y: number) {
    pdf.setDrawColor(rule).setLineWidth(0.7).line(margin, y, right, y);
  }

  function header() {
    // A real paper background also prints consistently in viewers using dark mode.
    pdf.setFillColor(white).rect(0, 0, width, height, "F");
    if (assets.symbol) {
      pdf.addImage(
        assets.symbol,
        "PNG",
        margin,
        22,
        33,
        33,
        "fenasoja",
        "FAST",
      );
    }
    const logoX = margin + (assets.symbol ? 40 : 0);
    text("FENASOJA", logoX, 43.5, 15.5, brand.navy, false, "left", true);
    const lineX = logoX + pdf.getTextWidth("FENASOJA") + 10;
    pdf.setDrawColor(brand.gold).setLineWidth(1.8).line(lineX, 31, lineX, 46);
    text("AGENDA", lineX + 11, 43, 11, brand.indigo, true);
    drawReportIcon(
      pdf,
      "Emissão",
      right - font(9.5).getTextWidth(stamp) - 17,
      32,
    );
    text(stamp, right, 41.7, 9.5, muted, false, "right");
  }
  function finish() {
    const pages = pdf.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
      pdf.setPage(page);
      const footer = height - 44;
      ruleAt(footer);
      pdf
        .setFillColor(brand.gold)
        .rect(margin, footer - 1.1, (content * page) / pages, 2.2, "F");
      text(
        title + "   /   " + count + " " + noun,
        margin,
        height - 26,
        9.8,
        muted,
        true,
      );
      text(
        "Página " + page + " de " + pages,
        right,
        height - 26,
        9.8,
        brand.indigo,
        true,
        "right",
      );
    }
    return pdf.output("arraybuffer");
  }
  return {
    pdf,
    text,
    font,
    ruleAt,
    header,
    finish,
    margin,
    right,
    content,
    bottom,
    width,
    height,
    noun,
    muted,
    rule,
    white,
  };
}
