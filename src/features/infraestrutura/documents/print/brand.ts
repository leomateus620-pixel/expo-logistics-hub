import { jsPDF } from "jspdf";
import hind from "@/assets/fonts/hind-regular.ttf?inline";
import hindBold from "@/assets/fonts/hind-bold.ttf?inline";
import archivo from "@/assets/fonts/archivo-black.ttf?inline";
import { FENASOJA_2028_COLORS } from "@/lib/fenasoja-brand";
import type { Cell } from "../output";

export const emblem = "/alvorada/fenasoja-symbol-official.png";
export const ink = {
  ...FENASOJA_2028_COLORS,
  body: "#253B54",
  muted: "#475F77",
  rule: "#CDDAE7",
  paper: "#FFFFFF",
  fog: "#F2F6FB",
  mint: "#ECF8F3",
  forest: "#006B55",
  amber: "#814400",
  honey: "#FFF7E0",
  red: "#A92B3D",
  violet: "#5532B8",
  water: "#006C9D",
};
export const left = 16,
  right = 194,
  span = right - left,
  top = 36,
  bottom = 274;
export type Weight = "normal" | "bold" | "display";
export type Align = "left" | "right" | "center";
export const paperText = (v: Cell) =>
  String(v ?? "—")
    .normalize("NFC")
    .replaceAll("\u0000", "")
    .replaceAll(/\r\n?/g, "\n")
    .replaceAll(/[\u202f\u00a0\t]/g, " ")
    .replaceAll("→", " > ")
    .replaceAll("≤", "<=")
    .replaceAll("≥", ">=")
    .replaceAll("−", "-");

let resource: Promise<Uint8Array> | undefined;
export function loadEmblem() {
  if (!resource)
    resource = fetch(emblem, { cache: "force-cache", credentials: "omit" })
      .then(async (r) => {
        if (!r.ok || !r.headers.get("content-type")?.includes("image/png"))
          throw new Error("Símbolo indisponível");
        return new Uint8Array(await r.arrayBuffer());
      })
      .catch(() => {
        resource = undefined;
        throw new Error(
          "Não foi possível carregar a marca da Fenasoja. Tente gerar o PDF novamente.",
        );
      });
  return resource;
}

export function createPaper(
  title: string,
  subject: string,
  format: "a4" | "label" = "a4",
) {
  const doc = new jsPDF({
    unit: "mm",
    format: format === "label" ? [100, 50] : "a4",
    orientation: format === "label" ? "landscape" : "portrait",
    compress: true,
    putOnlyUsedFonts: true,
    precision: 4,
  });
  doc.setProperties({
    title,
    author: "Fenasoja · Infraestrutura e Segurança do Trabalho",
    subject,
  });
  doc.setLanguage("pt-BR");
  for (const [url, file, font, style] of [
    [hind, "Hind-Regular.ttf", "Hind", "normal"],
    [hindBold, "Hind-Bold.ttf", "Hind", "bold"],
    [archivo, "ArchivoBlack.ttf", "Archivo", "normal"],
  ]) {
    doc.addFileToVFS(file, url.split(",")[1]);
    doc.addFont(file, font, style);
  }
  return doc;
}

export function pen(pdf: jsPDF) {
  const font = (size: number, weight: Weight = "normal") =>
    pdf
      .setFont(
        weight === "display" ? "Archivo" : "Hind",
        weight === "bold" ? "bold" : "normal",
      )
      .setFontSize(size);
  const width = (s: string, size: number, w?: Weight) =>
    font(size, w).getTextWidth(paperText(s));
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    w: Weight = "normal",
    color: string = ink.navy,
    align: Align = "left",
    spacing = 0,
  ) {
    font(size, w)
      .setTextColor(color)
      .text(paperText(s), x, y, { align, charSpace: spacing });
  }
  function split(
    value: string,
    max: number,
    size: number,
    w: Weight = "normal",
  ) {
    const chunks: string[] = [];
    for (const line of paperText(value).split("\n")) {
      if (line.trim() === "") {
        chunks.push("");
        continue;
      }
      // Check again with the embedded font after word wrapping. Long unbroken
      // material codes and pasted model variables also have to fit the column.
      for (const phrase of font(size, w).splitTextToSize(
        line,
        max,
      ) as string[]) {
        if (width(phrase, size, w) <= max + 0.01) {
          chunks.push(phrase);
          continue;
        }
        let part = "";
        for (const ch of phrase) {
          if (part && width(part + ch, size, w) > max) {
            chunks.push(part);
            part = "";
          }
          part += ch;
        }
        chunks.push(part);
      }
    }
    return chunks;
  }
  const fill = (x: number, y: number, w: number, h: number, c: string) =>
    pdf.setFillColor(c).rect(x, y, w, h, "F");
  const line = (
    x: number,
    y: number,
    x1: number,
    y1: number,
    c: string = ink.rule,
    t = 0.24,
  ) => pdf.setLineWidth(t).setDrawColor(c).line(x, y, x1, y1);
  const over = (
    s: string,
    x: number,
    y: number,
    col: string = ink.muted,
    align: Align = "left",
    size = 8.4,
  ) =>
    text(
      s.toLocaleUpperCase("pt-BR"),
      x,
      y,
      size,
      "bold",
      col,
      align,
      align === "left" ? 0.21 : 0,
    );
  function fit(s: string, w: number, max: number, min: number, weight: Weight) {
    let size = max;
    while (size > min && width(s, size, weight) > w) size -= 0.25;
    return size;
  }
  function mark(bytes: Uint8Array, x: number, y: number, h: number) {
    pdf.addImage(bytes, "PNG", x, y, h, h, "fenasoja", "FAST");
  }
  function head(
    bytes: Uint8Array,
    kind: string,
    ref: string,
    accent: string = ink.indigo,
  ) {
    mark(bytes, left - 1, 10.4, 14.4);
    text("FENASOJA", left + 15, 19.9, 16, "display");
    const x = left + 15 + width("FENASOJA", 16, "display") + 5;
    line(x, 13.2, x, 22.2, ink.gold, 0.68);
    text("Infraestrutura e", x + 4, 16.9, 9.8, "bold", ink.body);
    text("Segurança do Trabalho", x + 4, 21.1, 9.8, "bold", ink.body);
    const size = fit(kind.toLocaleUpperCase("pt-BR"), 58, 9.5, 7.5, "bold");
    over(kind, right, ref ? 16.6 : 19.4, accent, "right", size);
    if (ref)
      text(
        ref,
        right,
        21.2,
        fit(ref, 58, 9.4, 7, "normal"),
        "normal",
        ink.muted,
        "right",
      );
    line(left, 29, right, 29, ink.navy, 0.33);
    line(left, 29, left + 26, 29, ink.gold, 1.03);
  }
  function foot(name: string, n: number, total: number) {
    line(left, 281, right, 281);
    const id = String(n).padStart(2, "0"),
      count = String(total).padStart(2, "0");
    // The complete name remains in the body. A running footer must never
    // overlap page numbers, including when a user supplies a long subject.
    let title = name.replaceAll(/\s+/g, " ").trim();
    if (width(title, 8.8, "bold") > 148)
      title = split(title, 144, 8.8, "bold")[0] + "…";
    text(title, left, 287, 8.8, "bold", ink.muted);
    text(id, right - 10, 287, 9.5, "bold", ink.navy, "right");
    line(right - 8.2, 287.7, right - 6.9, 284.2, ink.gold, 0.57);
    text(count, right, 287, 9.5, "normal", ink.muted, "right");
  }
  return { font, width, text, split, fill, line, over, fit, mark, head, foot };
}
