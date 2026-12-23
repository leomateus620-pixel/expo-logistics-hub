import type { jsPDF } from "jspdf";
import { ink, pen, left, span, right } from "./brand";
import type { Contour } from "../output";

const references = {
  outline: { label: "Limite do lote", color: ink.navy },
  distribution: { label: "Abastecimento", color: ink.water },
  hydrant_supply: { label: "Alimentação de hidrantes", color: "#B01934" },
  sewage: { label: "Esgoto", color: "#874825" },
  irrigation: { label: "Irrigação", color: "#00755E" },
  well: { label: "Poço", color: "#134EAA" },
};
export function drawSite(pdf: jsPDF, shapes: Contour[], y: number) {
  const { fill, line, text } = pen(pdf);
  fill(left, y, span, 90, ink.fog);
  // The graticule is for orientation only, outside the parcel. No scale is implied.
  for (let a = left + 4; a < right - 3; a += 5)
    for (let b = y + 5; b < y + 88; b += 5) fill(a, b, 0.24, 0.24, "#A9BBCD");
  function point(x: number, z: number, well: boolean, color: string) {
    pdf.setFillColor(color).circle(x, z, 1.5, "F");
    if (well) pdf.setFillColor(ink.paper).circle(x, z, 0.68, "F");
  }
  const used = new Set<keyof typeof references>();
  for (const item of shapes) {
    const [first, ...rest] = item.points;
    if (!first) continue;
    const type = item.role;
    const outline = type === "outline" || type === "hole";
    const color = type === "hole" ? ink.navy : references[type].color;
    if (type !== "hole") used.add(type);
    pdf
      .setDrawColor(color)
      .setFillColor(color)
      .setLineWidth(outline ? 0.47 : 1.1);
    if (!rest.length)
      point(left + first[0], y + first[1], type === "well", color);
    else {
      let prev = first;
      const steps = rest.map((next) => {
        const step = [next[0] - prev[0], next[1] - prev[1]];
        prev = next;
        return step;
      });
      if (outline) pdf.setFillColor(type === "hole" ? ink.fog : ink.paper);
      if (type === "hydrant_supply") pdf.setLineDashPattern([3.5, 1.4], 0);
      pdf.lines(
        steps,
        left + first[0],
        y + first[1],
        [1, 1],
        outline ? "FD" : "S",
        outline,
      );
      pdf.setLineDashPattern([], 0);
      if (!outline)
        for (const point of [first, prev])
          pdf.circle(left + point[0], y + point[1], 0.68, "F");
    }
  }
  line(181, y + 8, 190, y + 8, ink.navy, 0.4);
  line(181, y + 8, 181, y + 17, ink.navy, 0.4);
  pdf
    .setFillColor(ink.navy)
    .triangle(191, y + 8, 189, y + 7, 189, y + 9, "F")
    .triangle(181, y + 18, 180, y + 16, 182, y + 16, "F");
  text("+X", 188, y + 6, 8, "bold", ink.navy, "center");
  text("+Z", 183, y + 17, 8, "bold");
  let x = left,
    b = y + 97;
  for (const k of used) {
    const a = references[k],
      w = pen(pdf).width(a.label, 9.6, "bold") + 18;
    if (x + w > right) {
      b += 6;
      x = left;
    }
    if (k === "irrigation" || k === "well")
      point(x + 4, b - 1, k === "well", a.color);
    else if (k === "hydrant_supply") {
      line(x, b - 1, x + 4, b - 1, a.color, 1.1);
      line(x + 5.5, b - 1, x + 9, b - 1, a.color, 1.1);
    } else line(x, b - 1, x + 9, b - 1, a.color, k === "outline" ? 0.5 : 1.1);
    text(a.label, x + 11, b, 9.6, "bold", ink.body);
    x += w;
  }
  return b + 9;
}
