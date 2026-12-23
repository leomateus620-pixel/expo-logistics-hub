import { createPaper, loadEmblem, pen, ink } from "./brand";

export async function labelPDF(qr: string, kind: string, code: string) {
  const doc = createPaper(
    kind + " · " + code,
    "Identificação de estoque",
    "label",
  );
  const { text, over, split, mark, fill, line } = pen(doc);
  // 100 × 50 mm adhesive sheet. The 4-module quiet zone is part of the QR image.
  doc.addImage(qr, "PNG", 1.5, 3.5, 43, 43);
  line(45, 6.5, 45, 43.5, ink.rule, 0.3);
  fill(44.5, 6.5, 1, 6, ink.gold);
  mark(await loadEmblem(), 48, 4, 8);
  text("FENASOJA", 57, 9.7, 10, "display");
  over(kind, 49, 18, ink.indigo, "left", 8.5);
  let size = 16;
  const lines = () => split(code, 47, size, "bold");
  while (size > 6.5 && lines().length * size * 0.41 > 17) size -= 0.25;
  const blocks = lines();
  if (blocks.length * size * 0.41 > 17)
    throw new Error("O código excede o espaço da etiqueta de 100 × 50 mm.");
  const top = 27.7 - blocks.length * size * 0.205 + size * 0.31;
  blocks.forEach((s, i) => text(s, 49, top + size * 0.41 * i, size, "bold"));
  line(49, 38.6, 95.5, 38.6);
  text("Infraestrutura", 49, 42.6, 8.3, "bold", ink.muted);
  text("Acesso com identificação", 49, 46, 8.2, "normal", ink.muted);
  return doc;
}
