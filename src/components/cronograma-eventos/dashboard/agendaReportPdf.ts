import { jsPDF, type OutlineItem } from "jspdf";
import { FENASOJA_2028_COLORS as brand } from "@/lib/fenasoja-brand";
import type { ReportDocument, ReportField } from "./agendaReport";
import { drawLandscape, drawReportIcon } from "./agendaReportArtwork";

const margin = 38; // 13.4 mm
const labelWidth = 124;
const headingHeight = 24;
const muted = "#394D69";
const rule = "#C7D3E4";
const white = "#FFFFFF";
const emission = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

type Assets = {
  regular: string;
  bold: string;
  display: string;
  symbol?: Uint8Array;
};

export function createAgendaReportPdf(
  report: ReportDocument,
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
  pdf.setProperties({ title: "Eventos realizados | Agenda FENASOJA" });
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
  const count = report.events.length;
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

  const rosterHeading = 24;
  function measureRoster(names: string[]) {
    const rows = [];
    for (let i = 0; i < names.length; i += 2) {
      const cells = names
        .slice(i, i + 2)
        .map(
          (name) =>
            font(10.8).splitTextToSize(name, content / 2 - 42) as string[],
        );
      const height = Math.max(...cells.map((cell) => cell.length)) * 13 + 4;
      // A single pathological name can still flow over several pages as normal text.
      if (height > availableHeight - rosterHeading - headingHeight) return;
      rows.push({ cells, height });
    }
    return {
      rows,
      height: rows.reduce((total, row) => total + row.height, rosterHeading),
      count: names.length,
    };
  }

  function field([label, value]: ReportField) {
    const roster =
      Array.isArray(value) && value.length ? measureRoster(value) : undefined;
    const title = !label;
    const sub = label === "Subevento";
    const bold = title || sub;
    const size = title ? 15 : sub ? 11.6 : 11;
    const step = title ? 19 : 14.5;
    const available = content - (title ? 0 : labelWidth) - 2;
    const clean =
      (Array.isArray(value) ? value.join(" · ") : value)
        .normalize("NFC")
        .replace(/\s+/g, " ")
        .trim() || "Não informado";
    font(size, bold);
    // Keep compound names together, using the actual font metrics for long names.
    const lines: string[] = [];
    const parts = roster ? [] : bold ? [clean] : clean.split(" · ");
    for (const part of parts) {
      const last = lines.length - 1;
      const joined = lines[last] + " · " + part;
      if (last >= 0 && pdf.getTextWidth(joined) <= available)
        lines[last] = joined;
      else lines.push(...pdf.splitTextToSize(part, available));
    }
    const after = title ? 4 : 1.5;
    const before = sub ? 5 : 0;
    return {
      label,
      roster,
      lines,
      size,
      step: roster ? rosterHeading + roster.rows[0].height : step,
      bold,
      sub,
      before,
      after,
      height: roster?.height ?? before + lines.length * step + after,
    };
  }

  // Measure filters before pagination. Short filters share a single row on every
  // page. Exceptional free text gets the full page width on the opening page.
  const column = content / 3;
  const filters = report.summary.map(([label, value]) => ({
    label,
    lines: font(10.6, true).splitTextToSize(value, column - 25) as string[],
  }));
  const depth = Math.max(...filters.map((item) => item.lines.length));
  const stacked = depth > 3;
  const compactHeight = stacked ? 0 : 19 + 13 * depth;
  const bodyTop = 74 + compactHeight;
  const availableHeight = bottom - bodyTop;

  function filterStrip(y: number, compact: boolean) {
    const h = (compact ? 19 : 35) + 13 * depth;
    if (!compact) {
      pdf
        .setDrawColor(rule)
        .setLineWidth(0.8)
        .roundedRect(margin, y - 12, content, h + 12, 8, 8);
    }
    filters.forEach(({ label, lines }, i) => {
      const x = margin + i * column;
      if (i)
        pdf
          .setDrawColor(rule)
          .setLineWidth(0.65)
          .line(x, y + 9, x, y + h - 9);
      drawReportIcon(pdf, label, x + 10, y + 10);
      if (!compact)
        text(
          label.toLocaleUpperCase("pt-BR"),
          x + 27,
          y + 19.5,
          9,
          muted,
          true,
        );
      lines.forEach((line, n) =>
        text(
          line,
          x + (compact ? 26 : 10),
          y + (compact ? 19.8 : 35) + n * 13,
          compact ? 9.4 : 10.6,
          brand.navy,
          true,
        ),
      );
    });
    if (compact) ruleAt(y + h);
    return y + h;
  }

  function stationery(first: boolean) {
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
    if (!first) {
      ruleAt(59);
      if (!stacked) filterStrip(59, true);
    }
  }
  function opening() {
    stationery(true);
    const top = 65;
    const end = top + 62;
    const summaryEnd = stacked ? end : filterStrip(end, false);
    pdf
      .setFillColor(brand.navy)
      .roundedRect(margin, top, content, 62, 8, 8, "F");
    drawLandscape(pdf, right - 267, top);
    text(
      "Eventos realizados",
      margin + 16,
      top + 39,
      23,
      white,
      false,
      "left",
      true,
    );
    pdf
      .setDrawColor("#506584")
      .setLineWidth(0.6)
      .line(right - 95, top + 12, right - 95, end - 12);
    const number = String(count);
    const size = Math.min(
      26,
      (26 * 78) / font(26, false, true).getTextWidth(number),
    );
    text(number, right - 47, top + 31, size, brand.gold, false, "center", true);
    text(noun, right - 47, top + 47, 11, white, true, "center");
    return summaryEnd + 17;
  }

  let y = opening();
  function nextPage() {
    pdf.addPage();
    stationery(false);
    y = bodyTop;
  }

  function drawRoster(
    label: string,
    roster: NonNullable<ReturnType<typeof measureRoster>>,
    nested: boolean,
    resume: () => void,
  ) {
    const x = margin + (nested ? 11 : 0);
    const columnWidth = (right - x) / 2;
    for (const [index, row] of roster.rows.entries()) {
      const overflow =
        y + row.height + (index === 0 ? rosterHeading : 0) > bottom;
      if (overflow) resume();
      if (index === 0 || overflow) {
        drawReportIcon(pdf, label, x, y + 6);
        text(label, x + 17, y + 15.5, 10.5, brand.indigo, true);
        text(
          roster.count + " nomes",
          right,
          y + 15.5,
          10,
          muted,
          true,
          "right",
        );
        y += rosterHeading;
      }
      if (index % 2 === 0)
        pdf.setFillColor("#EFF3FA").rect(x, y, right - x, row.height, "F");
      pdf
        .setDrawColor(rule)
        .setLineWidth(0.5)
        .line(x + columnWidth, y, x + columnWidth, y + row.height);
      row.cells.forEach((cell, col) => {
        const left = x + col * columnWidth;
        text(
          String(index * 2 + col + 1).padStart(2, "0"),
          left + 23,
          y + 12,
          8.8,
          muted,
          true,
          "right",
        );
        cell.forEach((line, i) =>
          text(line, left + 30, y + 12 + i * 13, 10.8, brand.navy),
        );
      });
      y += row.height;
    }
  }

  // Break only oversized cards. Repeat the active role at the start of every
  // continuation and keep subevent headings with the first line of their data.
  function draw(fields: ReturnType<typeof field>[], resume: () => void) {
    let nested = false;
    for (const [index, item] of fields.entries()) {
      const { label, lines, step, size, bold, sub, before, after } = item;
      if (item.roster) {
        drawRoster(label, item.roster, nested, resume);
        continue;
      }
      const next = fields[index + 1];
      const keep = bold ? item.height + (next?.step ?? 0) : step;
      if (
        y + keep > bottom &&
        keep <= availableHeight - headingHeight &&
        y > bodyTop + headingHeight
      )
        resume();
      if (sub) nested = true;
      y += before;
      const x = margin + (nested ? 11 : 0);
      const labelSize = label
        ? Math.min(
            10,
            (10 * (margin + labelWidth - x - 22)) /
              font(10, true).getTextWidth(label),
          )
        : 0;
      for (const [line, value] of lines.entries()) {
        const overflow = y + step > bottom;
        if (overflow) resume();
        const baseline = y + size;
        if (nested) {
          pdf
            .setFillColor(sub ? brand.gold : "#D2DCF0")
            .rect(margin, y, sub ? 3 : 1.5, step + after, "F");
        }
        if (label && (!line || overflow)) {
          drawReportIcon(pdf, label, x, baseline - 9.5);
          text(
            label,
            x + 17,
            baseline,
            labelSize,
            sub ? brand.indigo : muted,
            true,
          );
        }
        text(
          value,
          margin + (label ? labelWidth : 0),
          baseline,
          size,
          sub ? brand.indigo : brand.navy,
          bold,
        );
        y += step;
      }
      y += after;
    }
  }
  if (stacked) {
    draw(report.summary.map(field), nextPage);
    y += 15;
  }

  const cards = report.events.map((entry) => {
    const fields = [field(["", entry.title]), ...entry.fields.map(field)];
    const required = fields.reduce(
      (sum, item) => sum + item.height,
      headingHeight,
    );
    const start = Math.min(
      headingHeight + fields[0].height + 32,
      availableHeight,
    );
    return {
      entry,
      fields,
      required: required <= availableHeight ? required : start,
    };
  });
  // Use the most generous spacing that fits the same set of intact cards.
  // This avoids pushing a whole event off a sheet for a few points of padding.
  function pageGap(first: number) {
    let remaining = bottom - y - cards[first].required;
    let gap = 20;
    for (let i = first + 1; i < cards.length; i++) {
      remaining -= cards[i].required;
      const spaces = i - first;
      if (remaining < 12 * spaces) break;
      gap = Math.min(gap, Math.floor(remaining / spaces));
    }
    return gap;
  }

  const months = new Map<string, OutlineItem>();
  let gap = 20;
  for (const [index, { entry, fields, required }] of cards.entries()) {
    const number = "Evento " + String(index + 1).padStart(2, "0");
    if (y + required > bottom) nextPage();
    if (index === 0 || y === bodyTop) gap = pageGap(index);
    else ruleAt(y - gap / 2);

    const destination = { pageNumber: pdf.getNumberOfPages() };
    if (!months.has(entry.month)) {
      const title = entry.month[0].toUpperCase() + entry.month.slice(1);
      months.set(entry.month, pdf.outline.add(null, title, destination));
    }
    pdf.outline.add(
      months.get(entry.month),
      number + " · " + entry.title,
      destination,
    );

    function eventHeading(continued: boolean) {
      const tag = number + (continued ? " · continuação" : "");
      const tagWidth = font(10, true).getTextWidth(tag) + 19;
      pdf
        .setFillColor(brand.indigo)
        .roundedRect(margin, y, tagWidth, 18, 4, 4, "F");
      text(tag, margin + tagWidth / 2, y + 12.5, 10, white, true, "center");
      const x = margin + tagWidth + 11;
      drawReportIcon(pdf, "Período", x, y + 3);
      const size = Math.min(
        10.6,
        (10.6 * (right - x - 18)) / font(10.6, true).getTextWidth(entry.period),
      );
      text(entry.period, x + 17, y + 12.5, size, brand.indigo, true);
      y += headingHeight;
    }
    eventHeading(false);
    draw(fields, () => {
      nextPage();
      eventHeading(true);
    });
    y += gap;
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    const footer = height - 44;
    ruleAt(footer);
    pdf
      .setFillColor(brand.gold)
      .rect(margin, footer - 1.1, (content * page) / pages, 2.2, "F");
    text(
      "Eventos realizados   /   " + count + " " + noun,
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
