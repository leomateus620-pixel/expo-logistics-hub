import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  ChevronsLeftRight,
  Columns2,
  Download,
  FileSpreadsheet,
  FileText,
  ImageOff,
  Image as ImageIcon,
  LockKeyhole,
  PanelLeft,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { errorText } from "./api";
import { stamp } from "./domain";
import { downloadFile, fileURL } from "./files";
import { useRead, useScope } from "./scope";
import { Empty, Failure, Loading, Modal, Resource } from "./ui";
import {
  format,
  isPhoto,
  size,
  type Album,
  type Evidence,
} from "./galleryModel";

export function Thumbnail({ item }: { item: Evidence }) {
  const [failed, fail] = useState(false);
  const Icon = item.restricted
    ? LockKeyhole
    : item.mime === "text/csv"
      ? FileSpreadsheet
      : isPhoto(item)
        ? ImageIcon
        : FileText;
  return (
    <span className="if-ev-thumb" aria-hidden>
      {!item.restricted && item.thumbnail && !failed ? (
        <img
          loading="lazy"
          alt=""
          src={"data:image/jpeg;base64," + item.thumbnail}
          onError={() => fail(true)}
        />
      ) : (
        <>
          <Icon size={21} />
          <b>{format(item)}</b>
        </>
      )}
    </span>
  );
}

// Blobs are bound to the live permission scope. The same open original can
// serve the preview and its expanded dialog. Revoke the URL on change/close.
function Original({
  item,
  zoomable = false,
}: {
  item: Evidence;
  zoomable?: boolean;
}) {
  const file = useRead<{ mime: string; bytes: string }>("file", {
    id: item.id,
  });
  const [src, set] = useState(""),
    [failed, fail] = useState(false),
    [zoomed, zoom] = useState(false);
  const bytes = file.value?.bytes;
  useEffect(() => {
    if (!bytes) return;
    const url = fileURL(bytes, item.mime);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [bytes, item.mime]);
  const picture = (
    <img
      src={src || undefined}
      alt={item.caption}
      draggable={false}
      onError={() => fail(true)}
    />
  );
  if (file.error)
    return <Failure error={file.error} retry={() => file.refetch()} />;
  if (!src || !bytes) return <Loading>Lendo arquivo…</Loading>;
  if (item.mime === "application/pdf")
    return (
      <object
        className="if-ev-pdf"
        data={src + "#view=FitH&navpanes=0"}
        type="application/pdf"
        aria-label={"PDF · " + item.caption}
      >
        <div className="if-ev-file">
          Baixe o PDF para abri-lo neste aparelho.
        </div>
      </object>
    );
  if (failed)
    return (
      <div className="if-feedback" role="alert">
        <ImageOff size={22} />
        Não foi possível exibir a foto. Baixe o arquivo para conferir.
      </div>
    );
  if (!zoomable) return picture;
  return (
    <div className="if-ev-zoom" data-zoomed={zoomed}>
      <div
        tabIndex={zoomed ? 0 : undefined}
        role="region"
        aria-label={
          zoomed
            ? "Foto ampliada. Use as setas para percorrer a imagem."
            : "Foto inteira"
        }
      >
        {picture}
      </div>
      <button type="button" onClick={() => zoom(!zoomed)} aria-pressed={zoomed}>
        {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
        {zoomed ? "Ajustar" : "Ampliar"}
      </button>
    </div>
  );
}

export function Media({
  item,
  expanded = false,
}: {
  item: Evidence;
  expanded?: boolean;
}) {
  const Icon = item.restricted
    ? ShieldCheck
    : item.mime === "text/csv"
      ? FileSpreadsheet
      : FileText;
  const canShowPDF =
    item.mime === "application/pdf" && navigator.pdfViewerEnabled;
  return (isPhoto(item) && (expanded || !item.restricted)) ||
    (canShowPDF && expanded) ? (
    <Original key={item.id} item={item} zoomable={expanded} />
  ) : (
    <div className="if-ev-file">
      <div aria-hidden>
        <Icon size={43} strokeWidth={1.5} />
        <b>{format(item)}</b>
      </div>
      <strong>
        {item.restricted ? "Acesso restrito" : format(item) + " privado"}
      </strong>
      <span>
        {size(item)} ·{" "}
        {isPhoto(item) || canShowPDF
          ? "Abra para consultar o conteúdo"
          : "Baixe para consultar o conteúdo"}
      </span>
    </div>
  );
}

export function DownloadButton({ item }: { item: Evidence }) {
  const scope = useScope(),
    lock = useRef(false);
  const [error, fail] = useState(""),
    [busy, set] = useState(false);
  async function save() {
    if (lock.current) return;
    lock.current = true;
    set(true);
    fail("");
    try {
      await downloadFile(scope.id, item.id);
    } catch (e) {
      fail(errorText(e));
    } finally {
      lock.current = false;
      set(false);
    }
  }
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={save}
        aria-label="Baixar arquivo"
      >
        <Download size={17} />
        {busy ? "Baixando…" : "Baixar"}
      </button>
      {error && (
        <span className="if-ev-download-error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}

function Compare({ photos }: { photos: Evidence[] }) {
  const [reverse, swap] = useState(false),
    [overlay, toggle] = useState(false),
    [split, set] = useState(50);
  const ordered = reverse ? photos : [...photos].reverse();
  return (
    <div className="if-ev-pair">
      <div className="if-ev-pair-tools">
        <div role="group" aria-label="Visualização da comparação">
          <button
            type="button"
            onClick={() => toggle(false)}
            aria-pressed={!overlay}
          >
            <Columns2 size={17} />
            <span className="if-ev-columns">Lado a lado</span>
            <span className="if-ev-stack">Separadas</span>
          </button>
          <button
            type="button"
            onClick={() => toggle(true)}
            aria-pressed={overlay}
          >
            <PanelLeft size={17} />
            Sobrepor
          </button>
        </div>
        <button type="button" onClick={() => swap(!reverse)}>
          <ArrowLeftRight size={17} />
          Inverter ordem
        </button>
      </div>
      <div className="if-ev-comparison" data-overlay={overlay}>
        {ordered.map((photo, index) => (
          <figure key={photo.id}>
            <figcaption>
              <b>{index === 0 ? "Antes" : "Depois"}</b>
              <strong>{photo.caption}</strong>
              <small>
                {stamp(photo.created_at)} · {photo.author}
              </small>
            </figcaption>
            <div
              className="if-ev-stage"
              style={
                overlay
                  ? {
                      clipPath:
                        index === 0
                          ? "inset(0 " + (100 - split) + "% 0 0)"
                          : "inset(0 0 0 " + split + "%)",
                    }
                  : undefined
              }
            >
              <Media item={photo} expanded={false} />
            </div>
          </figure>
        ))}
        {overlay && (
          <div className="if-ev-curtain">
            <div aria-hidden style={{ left: split + "%" }}>
              <ChevronsLeftRight size={23} />
            </div>
            <input
              type="range"
              aria-label="Divisão entre antes e depois"
              aria-valuetext={split + "% da primeira foto"}
              min={0}
              max={100}
              value={split}
              onChange={(e) => set(Number(e.target.value))}
            />
          </div>
        )}
      </div>
      {overlay && (
        <div
          className="if-ev-presets"
          role="group"
          aria-label="Posição da divisão"
        >
          {[
            ["Só antes", 100],
            ["Metade", 50],
            ["Só depois", 0],
          ].map(([label, value]) => (
            <button
              type="button"
              key={label}
              aria-pressed={split === value}
              onClick={() => set(Number(value))}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <small>
        Ordem {reverse ? "inversa à" : "pela"} data de envio. Inverta se a
        sequência das fotos for diferente.
      </small>
    </div>
  );
}

function PairData({ ids }: { ids: string[] }) {
  const pair = useRead<Album>("files", { ids, limit: 2, summary: true });
  return (
    <Resource query={pair}>
      {({ rows }) =>
        rows.length === 2 && rows.every((x) => isPhoto(x) && !x.restricted) ? (
          <Compare photos={rows} />
        ) : (
          <Empty title="Comparação indisponível">
            Confira a seleção e o acesso às duas fotos.
          </Empty>
        )
      }
    </Resource>
  );
}

export function Comparison({
  ids,
  trigger,
}: {
  ids: string[];
  trigger: ReactNode;
}) {
  return (
    <Modal title="Antes e depois" wide trigger={trigger}>
      <PairData ids={ids} />
    </Modal>
  );
}
