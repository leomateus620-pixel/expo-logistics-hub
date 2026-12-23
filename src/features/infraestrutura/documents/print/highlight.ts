import type { jsPDF } from "jspdf";
import { ink, pen, left, span, right, bottom, top as pageTop } from "./brand";
import type { Highlight, DocumentKind } from "../output";

// All symbols are drawn with paths, so an exported packet needs no icon fonts.
function symbol(
  pdf: jsPDF,
  kind: DocumentKind,
  x: number,
  y: number,
  accent: string,
) {
  const { line } = pen(pdf);
  pdf.setFillColor(ink.gold).circle(x, y, 6.1, "F");
  pdf.setDrawColor(accent).setLineWidth(0.64).setFillColor(accent);
  if (kind === "power") {
    pdf.lines(
      [
        [-4.1, 4.6],
        [3.4, 0],
        [-0.75, 3.2],
        [4.4, -4.5],
        [-3.35, 0],
        [0.4, -3.3],
      ],
      x + 1.2,
      y - 3.9,
      [1, 1],
      "F",
      true,
    );
  } else if (kind === "loan" || kind === "return") {
    pdf.lines(
      [
        [3.3, -1.7],
        [3.3, 1.7],
        [0, 3.8],
        [-3.3, 1.7],
        [-3.3, -1.7],
        [0, -3.8],
      ],
      x - 3.3,
      y - 1.8,
      [1, 1],
      "S",
      true,
    );
    line(x - 3.3, y - 1.8, x, y, accent, 0.6);
    line(x, y, x + 3.3, y - 1.8, accent, 0.6);
    line(x, y, x, y + 3.7, accent, 0.6);
  } else if (kind === "quote") {
    pdf.roundedRect(x - 3.15, y - 2.75, 6.3, 5.9, 0.6, 0.6, "S");
    line(x - 3.05, y - 0.9, x + 3.05, y - 0.9, accent, 0.58);
    for (const dx of [-1.65, 1.65])
      line(x + dx, y - 3.65, x + dx, y - 1.8, accent, 0.54);
    line(x - 1.5, y + 0.85, x - 0.4, y + 1.9, accent, 0.55);
    line(x - 0.4, y + 1.9, x + 1.55, y + 0.06, accent, 0.55);
  } else
    for (let i = 0; i < 3; i++)
      pdf.rect(x - 3.2 + i * 2.45, y + 2.95, 1.55, -2.7 - i * 1.65, "F");
}

export function highlight(
  pdf: jsPDF,
  h: Highlight,
  kind: DocumentKind,
  y: number,
) {
  const { fill, over, text, fit, line, width, split } = pen(pdf);
  const tone =
    kind === "return" ? ink.forest : kind === "quote" ? "#173B59" : "#102C52";
  const facts = h.secondary ?? [];
  const leftWidth = facts.length ? 99 : span;
  const valueSize = fit(
    h.value,
    leftWidth - 14 - (h.unit ? width(h.unit, 16, "bold") + 3 : 0),
    kind === "quote" ? 21.5 : 24,
    13,
    "display",
  );
  if (h.unit && width(h.unit, 16, "bold") > leftWidth - 27) return undefined;
  const values = split(
    h.value,
    leftWidth - 14 - (h.unit ? width(h.unit, 16, "bold") + 3 : 0),
    valueSize,
    "display",
  );
  const details = h.detail
    ? split(h.detail, leftWidth - 14, 10.6, "normal")
    : [];
  const rightRows = facts.map(({ label, value }) => ({
    key: split(label, 32, 10),
    value: split(value, 33, 11.4, "bold"),
  }));
  const rows = rightRows.map(
    (a) => Math.max(a.key.length, a.value.length) * 5.1 + 6.3,
  );
  const primaryH = 23 + values.length * 10 + details.length * 4.7;
  const secondaryH = rows.reduce((a, b) => a + b, 0);
  const size = Math.max(primaryH, secondaryH + 9);
  if (
    size > bottom - pageTop ||
    width(h.label.toLocaleUpperCase("pt-BR"), 8.4, "bold") +
      h.label.length * 0.21 >
      leftWidth - 14
  )
    return undefined;
  if (y + size > bottom) {
    pdf.addPage();
    y = pageTop;
  }
  fill(left, y, span, size, tone);
  fill(left, y, 0.98, size, ink.gold);
  const x = left + 7;
  const top = y + (size - primaryH) / 2;
  over(h.label, x, top + 8.8, "#D5E6FF");
  values.forEach((s, i) => {
    const base = top + 21 + 10 * i;
    text(s, x, base, valueSize, "display", ink.paper);
    if (h.unit && i === values.length - 1)
      text(
        h.unit,
        x + width(s, valueSize, "display") + 2.4,
        base,
        16,
        "bold",
        "#FFE08A",
      );
  });
  details.forEach((s, i) =>
    text(
      s,
      x,
      top + 18.5 + 10 * values.length + 4.7 * i,
      10.6,
      "normal",
      "#E2F2FF",
    ),
  );
  const bar = left + leftWidth;
  if (facts.length) {
    line(bar, y + 5, bar, y + size - 5, "#476481", 0.28);
    let yy = y + (size - secondaryH) / 2;
    rightRows.forEach(({ key, value }, i) => {
      if (i) line(bar + 7, yy, right - 7, yy, "#426381", 0.21);
      const mid = yy + rows[i] / 2 + 1.2;
      key.forEach((s, j) =>
        text(
          s,
          bar + 7,
          mid + (j - (key.length - 1) / 2) * 5.1,
          10,
          "normal",
          "#D5E6FF",
        ),
      );
      value.forEach((s, j) =>
        text(
          s,
          right - 7,
          mid + (j - (value.length - 1) / 2) * 5.1,
          11.4,
          "bold",
          ink.paper,
          "right",
        ),
      );
      yy += rows[i];
    });
  }
  if (
    values.length === 1 &&
    width(h.label, 8.4, "bold") + h.label.length * 0.21 < leftWidth - 27 &&
    width(h.value, valueSize, "display") +
      (h.unit ? width(h.unit, 16, "bold") : 0) <
      leftWidth - 30
  )
    symbol(pdf, kind, bar - 12, y + 12, ink.navy);
  return y + size + 8;
}
