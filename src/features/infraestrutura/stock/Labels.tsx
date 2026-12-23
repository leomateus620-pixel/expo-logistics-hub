import { useEffect, useId, useState } from "react";
import { Camera, Download, ImagePlus, Printer, ScanLine } from "lucide-react";
import { Link } from "@/lib/app-router";
import { useRead, useScope } from "../scope";
import type { Page } from "../domain";
import { Field, Loading, Modal, Resource } from "../ui";
import { download } from "../documents/output";
import {
  fromLabel,
  labelPath,
  type Asset,
  type Depot,
  type Item,
  type LabelType,
} from "./model";

interface Tag {
  type: LabelType;
  id: string;
  code: string;
}
const names = {
  material: "Material",
  ativo: "Patrimônio",
  endereco: "Endereço",
};
function Paper({ tag }: { tag: Tag }) {
  const s = useScope(),
    [qr, set] = useState(""),
    [error, warn] = useState("");
  const target = location.origin + labelPath(tag.type, tag.id, s.edition);
  useEffect(() => {
    let active = true;
    import("qrcode")
      .then((m) =>
        m.toDataURL(target, {
          width: 560,
          margin: 4,
          errorCorrectionLevel: "M",
        }),
      )
      .then((value) => {
        if (active) set(value);
      })
      .catch(() => {
        if (active) warn("Não foi possível gerar a etiqueta. Tente novamente.");
      });
    return () => {
      active = false;
    };
  }, [target]);
  const save = async () => {
    try {
      const { labelPDF } = await import("../documents/print/tag");
      const doc = await labelPDF(qr, names[tag.type], tag.code);
      download(doc.output("blob"), "etiqueta-" + tag.code + ".pdf");
    } catch {
      warn("A geração do PDF falhou. Tente novamente.");
    }
  };
  return (
    <div className="if-stack">
      <div className="if-stock-label">
        <header>
          <b>
            <img
              src="/alvorada/fenasoja-symbol-official.png"
              alt=""
              width="26"
              height="26"
            />{" "}
            FENASOJA
          </b>{" "}
          <span>Infraestrutura</span>
        </header>
        {qr ? (
          <img src={qr} alt={"QR para " + tag.code} />
        ) : (
          !error && <Loading>Gerando QR…</Loading>
        )}
        <div>
          <small>{names[tag.type]}</small>
          <h2>{tag.code}</h2>
          <small>Acesso com identificação</small>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="if-actions">
        {qr && (
          <a className="if-btn" href={qr} download="etiqueta.png">
            <Download size={17} />
            Baixar QR
          </a>
        )}
        <button
          type="button"
          className="if-primary"
          disabled={!qr}
          onClick={save}
        >
          <Printer size={17} />
          PDF · 100 × 50 mm
        </button>
      </div>
    </div>
  );
}
export function Label(tag: Tag) {
  return (
    <Modal
      title="Etiqueta para impressão"
      trigger={
        <button type="button">
          <Printer size={17} />
          Etiqueta
        </button>
      }
    >
      <Paper tag={tag} />
    </Modal>
  );
}
function Search({ code, close }: { code: string; close: () => void }) {
  const s = useScope(),
    filter = { q: code, limit: 10 };
  const materials = useRead<Page<Item>>("stock", filter),
    assets = useRead<Page<Asset>>("assets", filter),
    depots = useRead<Page<Depot>>("depots", filter);
  return (
    <div className="if-stack">
      {(
        [
          { type: "material", query: materials },
          { type: "ativo", query: assets },
          { type: "endereco", query: depots },
        ] as const
      ).map(({ type, query }) => (
        <Resource<Page<{ code: string; id: string; label: string }>>
          key={type}
          query={query}
        >
          {(page) =>
            page.rows.map((x) => (
              <Link
                className="if-row"
                key={x.id}
                onClick={close}
                to={labelPath(type, x.id, s.edition)}
              >
                <div>
                  <strong>
                    {x.code} · {x.label}
                  </strong>
                  <small>{names[type]}</small>
                </div>
              </Link>
            ))
          }
        </Resource>
      ))}
      {materials.value?.total === 0 &&
        assets.value?.total === 0 &&
        depots.value?.total === 0 && (
          <p role="status">Nenhum código encontrado nesta edição.</p>
        )}
    </div>
  );
}
function Reader({ close }: { close: () => void }) {
  const s = useScope(),
    [error, warn] = useState(""),
    [lookup, find] = useState(""),
    [camera, toggle] = useState(false);
  const [file, choose] = useState<File>();
  const readerId = "infra-scan-" + useId().replace(/[^a-z0-9]/gi, "");
  const [target, go] = useState("");
  useEffect(() => {
    if (target) {
      close();
      s.navigate(target);
    }
  }, [s, close, target]);
  useEffect(() => {
    if (!camera && !file) return;
    let active = true,
      scanner: import("html5-qrcode").Html5Qrcode | undefined;
    const cleanup = async () => {
      if (!scanner) return;
      try {
        if (scanner.isScanning) await scanner.stop();
        scanner.clear();
      } catch {
        /* The library also releases tracks after an interrupted start. */
      }
    };
    const read = (code: string) => {
      if (!active) return;
      const path = fromLabel(code, location.origin);
      if (path) {
        active = false;
        go(path);
      } else warn("QR não reconhecido. Confira a etiqueta da Infraestrutura.");
    };
    async function start() {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } =
          await import("html5-qrcode");
        if (!active) return;
        scanner = new Html5Qrcode(readerId, {
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
          verbose: false,
        });
        if (file) read(await scanner.scanFile(file, false));
        else {
          await scanner.start(
            { facingMode: "environment" },
            { fps: 8, aspectRatio: 1 },
            read,
            () => {},
          );
          if (!active) await cleanup();
        }
      } catch {
        if (active)
          warn(
            file
              ? "Não foi possível ler o QR. Escolha outra imagem ou digite o código."
              : "Câmera indisponível. Digite o código ou abra uma imagem.",
          );
      }
    }
    void start();
    return () => {
      active = false;
      void cleanup();
    };
  }, [camera, file, readerId]);
  return (
    <div className="if-stack">
      <div className="if-stock-scanner" id={readerId} hidden={!camera} />
      <div className="if-inline">
        <button
          type="button"
          aria-pressed={camera}
          onClick={() => {
            warn("");
            choose(undefined);
            toggle(!camera);
          }}
        >
          <Camera size={18} />
          {camera ? "Parar câmera" : "Usar câmera"}
        </button>
        {!camera && (
          <label className="if-field if-stock-upload">
            <span>
              <ImagePlus size={17} /> Ler imagem
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                warn("");
                choose(e.target.files?.[0]);
              }}
            />
          </label>
        )}
      </div>
      {error && (
        <p className="if-alert" role="alert">
          {error}
        </p>
      )}
      <form
        className="if-form"
        onSubmit={(e) => {
          e.preventDefault();
          find(String(new FormData(e.currentTarget).get("code")).trim());
        }}
      >
        <Field
          name="code"
          label="Código ou número de série"
          maxLength={80}
          wide
        />
        <button type="submit" className="if-primary if-span">
          Localizar
        </button>
      </form>
      {lookup && <Search code={lookup} close={close} />}
    </div>
  );
}
export function Scan() {
  const [open, show] = useState(false);
  return (
    <Modal
      title="Ler etiqueta"
      open={open}
      onOpenChange={show}
      trigger={
        <button
          type="button"
          className="if-stock-scan"
          aria-label="Ler etiqueta"
        >
          <ScanLine size={18} />
          <span className="if-desktop">Ler etiqueta</span>
        </button>
      }
    >
      {open && <Reader close={() => show(false)} />}
    </Modal>
  );
}
