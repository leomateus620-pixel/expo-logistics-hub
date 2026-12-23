import type { DocumentData, DocumentKind, Fact, Section } from "./output";
import {
  createPaper,
  loadEmblem,
  pen,
  top,
  bottom,
  right,
  left,
  span,
  ink,
  type Weight,
} from "./print/brand";
import { drawSite } from "./print/diagram";
import { highlight } from "./print/highlight";
import { table } from "./print/table";

const accents: Record<DocumentKind, string> = {
  power: ink.indigo,
  notice: ink.water,
  quote: "#125474",
  loan: ink.indigo,
  return: ink.forest,
  report: "#244487",
};
type BlockStyle = "alert" | "note" | "accepted";

/** Injecting the bytes makes printing testable without an external request.
 * The actual download always resolves the official local mark first. */
export function composePDF(data: DocumentData, bytes: Uint8Array) {
  const doc = createPaper(data.title, data.subtitle);
  const { fill, line, over, text, split, width, fit, head, foot } = pen(doc);
  const kind = data.kind ?? "report",
    accent = accents[kind];
  let y = top;
  function next() {
    doc.addPage();
    y = top;
  }
  function space(height: number) {
    if (y > top && y + height > bottom) next();
  }
  function para(
    s: string,
    size = 10.85,
    weight: Weight = "normal",
    color: string = ink.body,
    gap = 6,
  ) {
    const h = size * 0.452,
      lines = split(s, span, size, weight);
    space(Math.min(2, lines.length) * h);
    for (const [i, a] of lines.entries()) {
      if (lines.length - i === 2) space(2 * h);
      space(h);
      text(a, left, y + h * 0.76, size, weight, color);
      y += h;
    }
    y += gap;
  }
  function facts(list: Fact[]) {
    for (let i = 0; i < list.length;) {
      const row = list.slice(
        i,
        i + (list[i].span === 2 || list[i + 1]?.span === 2 ? 1 : 2),
      );
      const w = span / row.length;
      const rows = row.map((f) => split(f.value, w - 7, 11.35, "bold"));
      const length = Math.max(...rows.map((lines) => lines.length));
      if (length * 5 + 12 > bottom - top) {
        for (const f of row) {
          space(12);
          over(f.label, left, y + 4);
          y += 6;
          para(f.value, 11, "bold");
        }
      } else {
        const height = length * 5 + 11;
        space(height);
        row.forEach((f, j) => {
          const x = left + j * w;
          if (j) line(x - 3.5, y + 1, x - 3.5, y + height - 3);
          over(f.label, x, y + 3.3);
          rows[j].forEach((s, k) => text(s, x, y + 9.4 + k * 5, 11.35, "bold"));
        });
        y += height;
        line(left, y, right, y);
        y += 4;
      }
      i += row.length;
    }
    y += 2;
  }
  function heading(title: string, minAfter = 9) {
    const lines = split(title, span - 3, 13, "bold");
    space(Math.min(lines.length * 6, 36) + minAfter + 3);
    for (const s of lines) {
      space(6);
      text(s, left, y + 4.65, 13, "bold");
      y += 6;
    }
    y += 2.7;
  }
  function note(title: string, body: string, style: BlockStyle) {
    const success = style === "accepted",
      warning = style === "alert";
    const tint = success ? ink.forest : warning ? ink.amber : accent;
    const bg = success ? ink.mint : warning ? ink.honey : ink.fog;
    const x = left + (success || warning ? 15 : 5);
    const titles = split(title, right - x - 5, 11.6, "bold");
    const lines = split(body, right - x - 5, 10.5);
    const titleH = titles.length * 5.2;
    const total = titleH + lines.length * 4.75 + 10;
    if (total > bottom - top) {
      heading(title);
      para(body);
      return;
    }
    space(total);
    fill(left, y, span, total, bg);
    fill(left, y, 0.9, total, success ? tint : warning ? ink.gold : tint);
    if (success || warning) {
      const ix = left + 8,
        iy = y + 7.45;
      doc.setFillColor(tint).circle(ix, iy, 3.6, "F");
      if (success) {
        line(ix - 1.9, iy - 0.1, ix - 0.45, iy + 1.3, ink.paper, 0.59);
        line(ix - 0.45, iy + 1.3, ix + 1.85, iy - 1.45, ink.paper, 0.59);
      } else text("!", ix, iy + 1.5, 11, "bold", ink.paper, "center");
    }
    titles.forEach((s, n) => text(s, x, y + 8.2 + n * 5.2, 11.6, "bold", tint));
    lines.forEach((s, n) =>
      text(s, x, y + 8 + titleH + n * 4.75, 10.5, "normal", ink.body),
    );
    y += total + 5.5;
  }
  function bars(items: NonNullable<Section["bars"]>) {
    const maximum = Math.max(0, ...items.map((item) => item.value));
    for (const item of items) {
      const labels = split(item.name, 60, 9.9, "bold"),
        values = split(item.display, 39, 10.1, "bold");
      const height = Math.max(labels.length, values.length) * 4.6 + 3.8;
      if (height > bottom - top) {
        para(item.name + " · " + item.display);
        continue;
      }
      space(height);
      labels.forEach((label, i) =>
        text(label, left, y + 4 + i * 4.6, 9.9, "bold", ink.body),
      );
      fill(left + 63, y + 1.1, 71, 3.3, ink.fog);
      if (maximum > 0)
        fill(
          left + 63,
          y + 1.1,
          71 * Math.max(0, item.value / maximum),
          3.3,
          accent,
        );
      values.forEach((label, i) =>
        text(label, right, y + 4 + i * 4.6, 10.1, "bold", ink.navy, "right"),
      );
      y += height;
    }
    y += 4;
  }
  function section(s: Section) {
    const style = s.style;
    if (style === "note" || style === "alert" || style === "accepted") {
      note(s.title, s.text ?? "", style);
      return;
    }
    if (style === "signatures") {
      const lineCount = s.text ? split(s.text, span, 10).length : 0;
      space(35 + lineCount * 4.52);
      heading(s.title);
      if (s.text) para(s.text, 10, "normal", ink.muted, 0.6);
      space(25);
      y += 15;
      for (const [j, label] of [
        "Responsável pela retirada",
        "Conferente",
      ].entries()) {
        const x = left + j * 92;
        line(x, y, x + 86, y, ink.muted);
        text(label, x, y + 5.5, 9.6, "bold", ink.muted);
      }
      y += 12;
      return;
    }
    const image = s.image ? doc.getImageProperties(s.image) : null;
    // Keep a legible photo on the same sheet when the remaining space admits it.
    const imageLimit = Math.min(
      105,
      bottom - y - 10 - 6 * split(s.title, span - 3, 13, "bold").length,
    );
    const imageW = image
      ? Math.min(
          span,
          ((imageLimit >= 55 ? imageLimit : 105) * image.width) / image.height,
        )
      : 0;
    const imageH = image ? (imageW * image.height) / image.width : 0;
    if (style === "caption") {
      space(9);
      para(
        s.title + (s.text ? "  " + s.text : ""),
        9.55,
        "normal",
        ink.muted,
        5,
      );
      return;
    }
    const prose = s.text ? split(s.text, span, 10.85) : [];
    const proseHeight = prose.length * 4.91 + 6;
    if (s.title)
      heading(
        s.title,
        s.diagram
          ? 113
          : image
            ? imageH + 6
            : s.columns
              ? 29
              : s.bars
                ? 16
                : style === "terms" && proseHeight < 67
                  ? proseHeight + 6
                  : 12,
      );
    if (s.text) para(s.text, style === "terms" ? 10.3 : 10.85);
    if (s.facts?.length) facts(s.facts);
    if (s.diagram) {
      space(113);
      y = drawSite(doc, s.diagram, y);
    }
    if (s.columns) y = table(doc, s, y, accent);
    if (s.bars?.length) bars(s.bars);
    if (image && s.image) {
      space(imageH);
      fill(left, y, span, imageH, ink.fog);
      doc.addImage(
        s.image,
        image.fileType,
        left + (span - imageW) / 2,
        y,
        imageW,
        imageH,
        undefined,
        "FAST",
      );
      y += imageH + 4;
    }
    if (s.caption) para(s.caption, 9.6, "normal", ink.muted, 4);
  }
  const titleSize = fit(data.title, span, 23, 18, "display");
  para(data.title, titleSize, "display", ink.navy, 2.3);
  if (data.subtitle) para(data.subtitle, 11.2, "bold", accent, 6.7);
  if (data.highlight) {
    const h = data.highlight,
      after = highlight(doc, h, kind, y);
    if (after !== undefined) y = after;
    else {
      heading(h.label);
      para(h.value + (h.unit ? " " + h.unit : ""), 14, "bold");
      if (h.detail) para(h.detail);
      if (h.secondary) facts(h.secondary);
    }
  }
  if (data.facts?.length) facts(data.facts);
  for (const s of data.sections) section(s);
  const pages = doc.getNumberOfPages();
  const ref = data.ref ?? data.version ?? "";
  const runningName = data.location
    ? data.title + "  /  " + data.location
    : data.title;
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    head(bytes, data.classification ?? "Relatório", ref, accent);
    foot(
      width(runningName, 8.8, "bold") < 148 ? runningName : data.title,
      i,
      pages,
    );
  }
  return doc;
}

export async function renderPDF(data: DocumentData) {
  return composePDF(data, await loadEmblem());
}
