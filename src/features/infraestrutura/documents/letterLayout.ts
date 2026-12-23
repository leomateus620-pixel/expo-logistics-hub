import { composeLetter, type LetterFields } from "./letterModel";
import {
  createPaper,
  ink,
  loadEmblem,
  paperText,
  pen,
  type Align,
  type Weight,
} from "./print/brand";

// Both the A4 preview and jsPDF consume these same baselines and font metrics.
// All coordinates are millimetres. Font sizes stay in typographic points.
interface TextLine {
  value: string;
  x: number;
  y: number;
  size: number;
  weight: Weight;
  color: string;
  align: Align;
  width: number;
  tracking: number;
}
interface Rule {
  x: number;
  y: number;
  endX: number;
  endY: number;
  color: string;
  thickness: number;
}
export interface LetterPage {
  lines: TextLine[];
  rules: Rule[];
  emblem?: { x: number; y: number; size: number };
}
const left = 26,
  right = 190,
  span = right - left,
  bottom = 269;
const sheet = (): LetterPage => ({ lines: [], rules: [] });
const measure = pen(createPaper("Ofício", ""));

export function layoutLetter(
  source: Partial<LetterFields>,
  forSignature = false,
) {
  const model = source.template?.approved_at ? source.template : undefined;
  const content = composeLetter({ ...source, template: model });
  const signedCopy = Boolean(
    forSignature && !source.signed_file_id && source.number && model,
  );
  const mark = source.signed_file_id
    ? "PRÉVIA DO TEXTO"
    : signedCopy
      ? "PARA ASSINATURA"
      : "MINUTA";
  const footer = model
    ? "Modelo homologado · v" + model.version
    : "Sem modelo homologado";
  const title = content.heading.replace(/^Ofício/, "OFÍCIO");
  const pages = [sheet()];
  let page = pages[0],
    y = 0;
  const put = (
    s: string,
    x: number,
    at: number,
    size: number,
    weight: Weight = "normal",
    color: string = ink.body,
    align: Align = "left",
    tracking = 0,
  ) => {
    const value = paperText(s);
    if (!value) return;
    const width =
      measure.width(value, size, weight) + (value.length - 1) * tracking;
    page.lines.push({
      value,
      x,
      y: at,
      size,
      weight,
      color,
      align,
      width,
      tracking,
    });
  };
  const rule = (
    x: number,
    at: number,
    endX: number,
    endY: number,
    color: string,
    thickness: number,
  ) => page.rules.push({ x, y: at, endX, endY, color, thickness });
  const label = (value: string, x: number, at: number) =>
    put(value, x, at, 9, "bold", ink.indigo, "left", 0.27);

  // The letterhead belongs to the first sheet. Continuation pages carry the
  // official number, including its original capitalization and series.
  const masthead = (first: boolean) => {
    if (first) {
      page.emblem = { x: left - 1, y: 13.5, size: 17.5 };
      put("FENASOJA", left + 20, 21.6, 18, "display", ink.navy);
      put(
        "Infraestrutura e Segurança do Trabalho",
        left + 20,
        27.8,
        10.6,
        "bold",
        ink.body,
      );
    } else {
      const pieces = measure.split(title, 114, 10.5, "bold");
      pieces.forEach((v, i) =>
        put(v, left, 17.8 + i * 5, 10.5, "bold", ink.navy),
      );
      y = 23 + 5 * (pieces.length - 1);
    }
    const bar = first ? 36 : y;
    put(mark, right, first ? 24.2 : 17.8, 10.5, "bold", ink.indigo, "right");
    rule(left, bar, right, bar, ink.navy, 0.33);
    rule(left, bar, left + 24, bar, ink.gold, 1.08);
    y = bar + (first ? 13 : 10);
  };
  const room = (height: number) => {
    if (y + height <= bottom) return;
    page = sheet();
    pages.push(page);
    masthead(false);
  };
  masthead(true);

  const heading = measure.split(title, span, 14, "bold");
  const date = measure.split(content.date, span, 12);
  const paired =
    heading.length === 1 &&
    date.length === 1 &&
    measure.width(title, 14, "bold") + measure.width(content.date, 12) + 9 <=
      span;
  for (const line of heading) {
    put(line, left, y, 14, "bold", ink.navy);
    y += 6.5;
  }
  if (content.date) {
    if (paired) y -= 6.5;
    for (const line of date) {
      put(line, right, y, 12, "normal", ink.body, "right");
      y += 6.5;
    }
  }
  y += 7;
  for (const [i, item] of content.to.entries()) {
    const weight = i === 0 ? "bold" : "normal";
    for (const line of measure.split(item, span, 12, weight)) {
      room(6);
      put(line, left, y, 12, weight, i === 0 ? ink.navy : ink.body);
      y += 5.6;
    }
  }
  if (content.to.length) y += 7;
  if (content.subject) {
    const lines = measure.split(content.subject, span, 15, "bold");
    room(20 + lines.length * 6.7);
    label("ASSUNTO", left, y);
    y += 7.3;
    lines.forEach((line) => {
      put(line, left, y, 15, "bold", ink.navy);
      y += 6.7;
    });
    y += 4.5;
  }

  // Keep at least one paragraph, or its final two lines, with the signing area.
  // The reserved height includes every wrapped name line and three blank lines.
  const signer = measure.split(
    content.signer.toLocaleUpperCase("pt-BR"),
    span,
    12,
  );
  const sealHeight = 23 + signer.length * 5.8;
  const location = content.place
    ? measure.split(content.place, content.deadline ? 102 : span, 12)
    : [];
  const specifics =
    location.length || content.deadline
      ? 13 + Math.max(1, location.length) * 5.7
      : 0;
  const annexes = content.attachments.map((file, i) =>
    measure.split(i + 1 + ". " + file, span, 10.5),
  );
  const annexHeight = annexes.length
    ? annexes.reduce((sum, a) => sum + 5.1 * a.length + 1, 9)
    : 0;
  const ending = sealHeight + annexHeight;
  const paragraphs = [
    ...paperText(content.body)
      .split(/\n+/)
      .filter((s) => s.trim())
      .map((text) => ({ text, request: false })),
    ...(content.request ? [{ text: content.request, request: true }] : []),
  ];
  for (const [i, paragraph] of paragraphs.entries()) {
    const lines = measure.split(paragraph.text, span, 12);
    const leading = 5.7;
    const isLast = i === paragraphs.length - 1;
    const tail = isLast && ending < 115 ? ending + specifics + 2 : 0;
    const start = paragraph.request ? 9 : 0;
    const short = lines.length <= 5;
    room(start + leading * (short ? lines.length : 2) + (short ? tail : 0));
    if (paragraph.request) {
      y += 2.5;
      label("SOLICITAÇÃO", left, y);
      y += 6.5;
    }
    lines.forEach((line, j) => {
      const remaining = lines.length - j;
      if (remaining === 2) room(2 * leading + tail);
      room(leading);
      put(line, left, y, 12);
      y += leading;
    });
    y += 2;
  }
  if (specifics) {
    room(specifics + (ending < 115 ? ending : 0));
    y += 2.8;
    if (location.length) label("LOCAL", left, y);
    const x = location.length ? left + 111 : left;
    if (content.deadline) {
      label("PRAZO DE RESPOSTA", x, y);
      put(content.deadline, x, y + 6.3, 12, "bold", ink.navy);
    }
    location.forEach((line, i) => put(line, left, y + 6.3 + i * 5.7, 12));
    y += specifics - 2.8;
  }
  if (annexes.length) {
    room(ending < 115 ? ending : 9 + 5.1 * annexes[0].length);
    y += 3;
    label("ANEXOS", left, y);
    y += 6;
    annexes.forEach((lines, index) => {
      room(
        5.1 * lines.length +
          1 +
          (index === annexes.length - 1 ? sealHeight : 0),
      );
      for (const line of lines) {
        put(line, left, y, 10.5);
        y += 5.1;
      }
      y += 1;
    });
  }
  room(sealHeight);
  y += 23;
  signer.forEach((name, i) =>
    put(
      name,
      (left + right) / 2,
      y + i * 5.8,
      12,
      "normal",
      ink.navy,
      "center",
    ),
  );

  pages.forEach((item, i) => {
    page = item;
    rule(left, 278, right, 278, ink.rule, 0.26);
    put(footer, left, 285.5, 9.4, "bold", ink.muted);
    put(
      "Página " + (i + 1) + " de " + pages.length,
      right,
      285.5,
      9.4,
      "normal",
      ink.muted,
      "right",
    );
  });

  async function save() {
    const emblem = await loadEmblem();
    const pdf = createPaper(content.heading + " · " + mark, content.subject);
    const draw = pen(pdf);
    pages.forEach((p, i) => {
      if (i) pdf.addPage();
      if (p.emblem) draw.mark(emblem, p.emblem.x, p.emblem.y, p.emblem.size);
      for (const r of p.rules)
        draw.line(r.x, r.y, r.endX, r.endY, r.color, r.thickness);
      for (const line of p.lines)
        draw.text(
          line.value,
          line.x,
          line.y,
          line.size,
          line.weight,
          line.color,
          line.align,
          line.tracking,
        );
    });
    return pdf.output("blob");
  }
  return { pages, mark, save, signedCopy };
}
