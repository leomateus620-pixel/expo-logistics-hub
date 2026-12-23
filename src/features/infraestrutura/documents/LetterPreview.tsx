import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Maximize2,
  ScanText,
} from "lucide-react";
import { useScope } from "../scope";
import { Modal } from "../ui";
import { type LetterFields } from "./letterModel";
import { layoutLetter, type LetterPage } from "./letterLayout";
import { emblem } from "./print/brand";
import { download } from "./output";
import { downloadFile } from "../files";
import { errorText } from "../api";
import "./letterPaper.css";

function Sheet({ page, position }: { page: LetterPage; position: string }) {
  return (
    <figure>
      <svg
        role="img"
        aria-label={"Ofício · " + position}
        viewBox="0 0 210 297"
        className="if-mail-paper"
      >
        {page.emblem && (
          <image
            href={emblem}
            x={page.emblem.x}
            y={page.emblem.y}
            width={page.emblem.size}
            height={page.emblem.size}
          />
        )}
        {page.rules.map((r, i) => (
          <line
            key={i}
            x1={r.x}
            y1={r.y}
            x2={r.endX}
            y2={r.endY}
            stroke={r.color}
            strokeWidth={r.thickness}
          />
        ))}
        {page.lines.map(
          ({ value, x, y, size, weight, color, align, tracking, width }, i) => (
            <text
              key={i}
              x={x}
              y={y}
              fontFamily={
                weight === "display" ? "Letter Archivo" : "Letter Hind"
              }
              fontSize={(size * 25.4) / 72}
              fontWeight={weight === "bold" ? 700 : 400}
              letterSpacing={tracking}
              textLength={width}
              lengthAdjust="spacingAndGlyphs"
              fill={color}
              textAnchor={
                align === "right"
                  ? "end"
                  : align === "center"
                    ? "middle"
                    : "start"
              }
            >
              {value}
            </text>
          ),
        )}
      </svg>
      <figcaption className="sr-only">
        {page.lines.map((line) => line.value).join(" ")}
      </figcaption>
    </figure>
  );
}

export default function LetterPreview({
  source,
  forSignature = false,
}: {
  source: Partial<LetterFields>;
  forSignature?: boolean;
}) {
  const { edition, id } = useScope();
  const [page, turn] = useState(0),
    [reading, toggle] = useState(false),
    [busy, wait] = useState(false),
    [error, show] = useState("");
  const reduce = useReducedMotion();
  const layout = useMemo(
    () => layoutLetter(source, forSignature),
    [source, forSignature],
  );
  const index = Math.min(page, layout.pages.length - 1),
    p = layout.pages[index];
  const position = "Página " + (index + 1) + " de " + layout.pages.length;
  async function save() {
    show("");
    wait(true);
    try {
      if (source.signed_file_id) await downloadFile(id, source.signed_file_id);
      else
        download(
          await layout.save(),
          "oficio-" +
            (layout.signedCopy ? "para-assinatura" : "minuta") +
            "-" +
            (source.number || edition) +
            ".pdf",
        );
    } catch (e) {
      show(errorText(e));
    } finally {
      wait(false);
    }
  }
  const pager = (
    <div className="if-mail-pager">
      {layout.pages.length > 1 && (
        <button
          type="button"
          className="if-icon"
          aria-label="Página anterior"
          disabled={!index}
          onClick={() => turn(index - 1)}
        >
          <ChevronLeft size={17} />
        </button>
      )}
      <span aria-live="polite">{position}</span>
      {layout.pages.length > 1 && (
        <button
          type="button"
          className="if-icon"
          aria-label="Página seguinte"
          disabled={index === layout.pages.length - 1}
          onClick={() => turn(index + 1)}
        >
          <ChevronRight size={17} />
        </button>
      )}
    </div>
  );
  return (
    <section className="if-mail-preview" aria-label="Prévia do ofício">
      <div className="if-mail-preview-controls">
        <button
          type="button"
          aria-pressed={reading}
          onClick={() => toggle(!reading)}
        >
          {reading ? <FileText size={17} /> : <ScanText size={17} />}
          {reading ? "Ver página" : "Ler texto"}
        </button>
        <Modal
          wide
          title="Prévia do ofício"
          trigger={
            <button
              type="button"
              className="if-icon"
              aria-label="Ampliar prévia"
              title="Ampliar prévia"
            >
              <Maximize2 size={17} />
            </button>
          }
        >
          <div className="if-mail-amplified">
            {pager}
            <Sheet page={p} position={position} />
          </div>
        </Modal>
        <button
          type="button"
          disabled={busy}
          onClick={save}
          className="if-mail-save"
        >
          <Download size={17} />
          {busy
            ? "Preparando…"
            : source.signed_file_id
              ? "Via assinada"
              : layout.signedCopy
                ? "PDF para assinatura"
                : "Baixar minuta"}
        </button>
      </div>
      {error && (
        <p className="if-negative" role="alert">
          {error}
        </p>
      )}
      <motion.div
        key={index + (reading ? "text" : "sheet")}
        initial={reduce ? false : { opacity: 0.45, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.15 }}
      >
        {reading ? (
          <article className="if-mail-reading">
            {p.lines.map((line, i) => (
              <span key={i} data-emphasis={line.weight !== "normal"}>
                {line.value}{" "}
              </span>
            ))}
          </article>
        ) : (
          <Sheet page={p} position={position} />
        )}
      </motion.div>
      {pager}
    </section>
  );
}
