import type { jsPDF } from "jspdf";
import type { Section } from "../output";
import { bottom, ink, left, paperText, pen, right, span, top } from "./brand";

/** Keep totals beside the last row. A very long text cell may cross the
 * physical page boundary, but each of its lines prints exactly once. */
export function table(
  pdf: jsPDF,
  section: Section,
  y: number,
  accent: string,
): number {
  const { fill, line, text, split } = pen(pdf);
  const names = section.columns ?? [];
  if (!names.length) return y;
  const n = names.length;
  const widths =
    section.widths?.length === n &&
    section.widths.every((w) => Number.isFinite(w) && w > 0)
      ? section.widths
      : names.map(() => 1);
  const sum = widths.reduce((v, w) => v + w, 0);
  const stops = widths.map((v) => (span * v) / sum);
  const pad = n > 6 ? 1.5 : 2.5;
  const size = n > 7 ? 8.2 : n > 5 ? 9.2 : 10;
  const height = size * 0.443;
  const headSize = size - 0.55,
    headLine = headSize * 0.45;
  // Fall back to labelled rows instead of clipping a technically valid record
  // or attempting to repeat a header taller than the printable page.
  function vertical(): number {
    const rows = [
      ...(section.rows ?? []),
      ...(section.total ? [section.total] : []),
    ];
    return table(
      pdf,
      {
        title: section.title,
        columns: ["Linha", "Campo", "Conteúdo"],
        widths: [12, 34, 54],
        emphasize: [1],
        rows: rows.flatMap((r, i) =>
          names.map((key, j) => [
            i === (section.rows?.length ?? 0) ? "Total" : i + 1,
            key,
            r[j],
          ]),
        ),
      },
      y,
      accent,
    );
  }
  if (stops.some((w) => !Number.isFinite(w) || w < pad * 2 + 5))
    return vertical();
  const header = names.map((name, i) =>
    split(name, stops[i] - pad * 2, headSize, "bold"),
  );
  const headHeight = Math.max(...header.map((x) => x.length)) * headLine + 5.4;
  if (headHeight > bottom - top - 18) return vertical();
  const foot = section.total;
  const all = section.rows ?? [];
  const footerHeight = foot
    ? Math.max(
        1,
        ...stops.map(
          (width, i) =>
            split(paperText(foot[i]), width - pad * 2, size, "bold").length,
        ),
      ) *
        height +
      4.9
    : 0;
  const rightAlign = (i: number) => !!section.numeric?.includes(i);
  function start() {
    fill(left, y, span, headHeight, ink.fog);
    let x = left;
    for (const [i, lines] of header.entries()) {
      const numeric = rightAlign(i);
      const at =
        y + (headHeight - lines.length * headLine) / 2 + headLine * 0.74;
      lines.forEach((s, j) =>
        text(
          s,
          numeric ? x + stops[i] - pad : x + pad,
          at + j * headLine,
          headSize,
          "bold",
          accent,
          numeric ? "right" : "left",
        ),
      );
      x += stops[i];
    }
    y += headHeight;
    line(left, y, right, y, accent, 0.3);
  }
  function page() {
    pdf.addPage();
    y = top;
    start();
  }
  if (y + headHeight + 13 > bottom) {
    pdf.addPage();
    y = top;
  }
  start();
  for (let row = 0; row < all.length + (foot ? 1 : 0); row++) {
    const total = row >= all.length;
    const data = total ? foot! : all[row];
    const bold = (i: number) => total || !!section.emphasize?.includes(i);
    const weight = section.weights?.[row];
    const content = stops.map((width, i) =>
      split(
        paperText(data[i]),
        width - pad * 2,
        size,
        bold(i) ? "bold" : "normal",
      ),
    );
    const extra = weight != null && !total ? 1.75 : 0;
    const vertically = 4.9 + extra;
    const rows = Math.max(...content.map((a) => a.length), 1);
    const h = rows * height + vertically;
    const room = !total && row === all.length - 1 ? footerHeight : 0;
    if (
      y + h + room > bottom &&
      y > top + headHeight + 0.1 &&
      h + room <= bottom - top - headHeight
    )
      page();
    let pos = 0;
    while (pos < rows) {
      const count = Math.min(
        rows - pos,
        Math.floor((bottom - y - vertically) / height),
      );
      if (count < 1) {
        page();
        continue;
      }
      const spanY = count * height + vertically;
      if (total) fill(left, y, span, spanY, "#EAF1F9");
      else if (row % 2 === 1) fill(left, y, span, spanY, "#FAFBFD");
      let x = left;
      for (const [i, lines] of content.entries()) {
        const numeric = rightAlign(i);
        const topY = y + (spanY - extra - height * count) / 2 + height * 0.75;
        lines
          .slice(pos, pos + count)
          .forEach((s, j) =>
            text(
              s,
              numeric ? x + stops[i] - pad : x + pad,
              topY + j * height,
              size,
              bold(i) ? "bold" : "normal",
              total ? accent : bold(i) ? ink.navy : ink.body,
              numeric ? "right" : "left",
            ),
          );
        if (i === n - 1 && weight != null && !total && pos + count === rows) {
          const w = stops[i] - pad * 2;
          fill(x + pad, y + spanY - 2.4, w, 0.77, "#DFE6EE");
          fill(
            x + pad,
            y + spanY - 2.4,
            w * Math.max(0, Math.min(1, weight)),
            0.77,
            accent,
          );
        }
        x += stops[i];
      }
      y += spanY;
      line(left, y, right, y, total ? accent : ink.rule, total ? 0.36 : 0.18);
      pos += count;
    }
  }
  if (!all.length && !foot) {
    text(
      "Nenhum registro neste recorte.",
      left + pad,
      y + 6,
      10,
      "normal",
      ink.muted,
    );
    y += 10;
  }
  return y + 7.8;
}
