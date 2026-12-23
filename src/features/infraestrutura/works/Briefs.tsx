import { rowData } from "../forms";
import { useEffect, useState } from "react";
import { Download, FileCheck2, FilePlus2, Images } from "lucide-react";
import { dateKey, number, stamp, type Page } from "../domain";
import { Action, Field, Fold, Resource } from "../ui";
import { useRead, useScope } from "../scope";
import { Lines } from "../rows";
import { read, errorText } from "../api";
import { fileURL, prepareFile } from "../files";
import { savePDF, type DocumentData } from "../documents/output";
import { revision, type WorkDetail } from "./model";

interface Requirement {
  label: string;
  lead_days: number;
  version: number;
}
interface Photo {
  id: string;
  caption: string;
  mime: string;
}
export interface Brief {
  id: string;
  at: string;
  place: string;
  scope: string;
  discipline: string;
  delivery: string;
  reply_on: string;
  photos: string[];
  lines: { label: string; quantity: number; unit: string }[];
  requirements: Requirement[];
}
function quotationDocument(
  b: Brief,
  edition: number,
  images: string[],
): DocumentData {
  return {
    edition,
    title: "Solicitação de orçamento",
    kind: "quote",
    subtitle: b.discipline + " · " + b.place,
    ref: "Ref. " + b.id.slice(0, 8).toUpperCase(),
    location: b.id.slice(0, 8).toUpperCase(),
    at: b.at,
    classification: "Para cotação",
    highlight: {
      label: "Enviar proposta até",
      value: stamp(b.reply_on),
      detail: "Orçamento em reais (R$)",
      secondary: [
        { label: "Entrega prevista", value: stamp(b.delivery) },
        { label: "Itens", value: String(b.lines.length) },
      ],
    },
    sections: [
      { title: "Escopo do serviço", text: b.scope },
      {
        title: "Medidas e quantidades",
        columns: [
          "Descrição",
          "Quantidade",
          "Unidade",
          "Preço unitário",
          "Total",
        ],
        widths: [38, 16, 12, 18, 16],
        numeric: [1, 3, 4],
        emphasize: [0],
        rows: b.lines.map((x) => [
          x.label,
          number(x.quantity, 3),
          x.unit,
          "",
          "",
        ]),
      },
      {
        title: "Condições da proposta",
        style: "note",
        text: "Informe validade, prazo, preço por unidade, frete e total entregue. Identifique substituições ou itens fora do escopo.",
      },
      ...(b.requirements.length
        ? [
            {
              title: "Requisitos documentais publicados",
              columns: ["Documento", "Antecedência", "Versão"],
              widths: [58, 25, 17],
              numeric: [1, 2],
              rows: b.requirements.map((t) => [
                t.label,
                t.lead_days + " dias",
                String(t.version),
              ]),
            },
          ]
        : []),
      ...images.map((image, i) => ({
        title: "Referência visual " + (i + 1) + " · " + b.place,
        image,
      })),
    ],
  };
}
function PreviewPhoto({ photo }: { photo: Photo }) {
  const q = useRead<{ bytes: string; mime: string }>("file", { id: photo.id }),
    [url, set] = useState("");
  useEffect(() => {
    if (!q.value) return;
    const url = fileURL(q.value.bytes, q.value.mime);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [q.value]);
  return (
    <div>
      <Resource query={q}>
        {() =>
          url && (
            <label className="if-stack">
              <img
                src={url}
                alt={photo.caption}
                style={{ maxHeight: 200, objectFit: "contain" }}
              />
              <span className="if-check">
                <input type="checkbox" name="include" value={photo.id} />
                {photo.caption}
              </span>
            </label>
          )
        }
      </Resource>
    </div>
  );
}
function PacketPhotos({ id }: { id: string }) {
  const [offset, set] = useState(0),
    photos = useRead<Page<Photo>>("files", {
      work_id: id,
      kind: "work",
      offset,
      limit: 8,
    });
  return (
    <Resource query={photos}>
      {(data) =>
        data.total ? (
          <div className="if-span if-stack">
            <p>
              Inclua só imagens já revisadas, sem pessoas, dados privados ou
              informações de terceiros.
            </p>
            <div className="if-grid">
              {data.rows
                .filter((x) => x.mime.startsWith("image/"))
                .map((x) => (
                  <PreviewPhoto key={x.id} photo={x} />
                ))}
            </div>
            {data.total > 8 && (
              <div className="if-inline">
                <span>Seleção desta página</span>
                <button
                  type="button"
                  disabled={offset === 0}
                  onClick={() => set(offset - 8)}
                >
                  Anteriores
                </button>
                <button
                  type="button"
                  disabled={offset + 8 >= data.total}
                  onClick={() => set(offset + 8)}
                >
                  Próximas
                </button>
              </div>
            )}
          </div>
        ) : (
          <small>Nenhuma foto de obra disponível.</small>
        )
      }
    </Resource>
  );
}
function Export({ brief: b }: { brief: Brief }) {
  const s = useScope(),
    [error, set] = useState(""),
    [busy, start] = useState(false);
  async function download() {
    start(true);
    set("");
    try {
      const images = [];
      for (const id of b.photos) {
        const { data } = await read<{ bytes: string; mime: string }>(
          s.id,
          "file",
          { id },
        );
        const picture = new File(
          [Uint8Array.from(atob(data.bytes), (n) => n.charCodeAt(0))],
          "foto",
          { type: data.mime },
        );
        const clean = await prepareFile(picture, "work", "Foto revisada");
        images.push("data:image/jpeg;base64," + clean.bytes);
      }
      await savePDF(
        quotationDocument(b, s.edition, images),
        "cotacao-" + b.id.slice(0, 8),
      );
    } catch (e) {
      set(errorText(e));
    } finally {
      start(false);
    }
  }
  return (
    <div className="if-stack">
      <button type="button" onClick={download} disabled={busy}>
        <Download size={17} />
        {busy ? "Preparando…" : "Baixar pacote PDF"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function Briefs({ work: w }: { work: WorkDetail }) {
  const s = useScope();
  const [onlyBalance, set] = useState(
    w.sections.some((x) => x.balance > 0) && w.state === "done",
  );
  const list = useRead<{ briefs: Brief[]; requirements: Requirement[] }>(
    "briefs",
    { work_id: w.id },
  );
  const defaults = w.sections.length
    ? w.sections
        .filter((x) => !onlyBalance || x.balance > 0)
        .map((x) => ({
          label: x.place,
          quantity: onlyBalance ? x.balance : x.planned,
          unit: x.unit,
        }))
    : undefined;
  return (
    <Resource query={list}>
      {(data) => (
        <div className="if-stack">
          <div className="if-inline">
            <Action
              title="Preparar cotação"
              icon={FilePlus2}
              button="Salvar pacote para cotação"
              action="brief"
              params={{ ...revision(w), requirements: data.requirements }}
              prepare={(d, f) => {
                const photos = new FormData(f).getAll("include");
                delete d.include;
                return {
                  id: w.id,
                  version: w.version,
                  scope: d.scope,
                  place: d.place,
                  reply_on: d.reply_on,
                  delivery: d.delivery,
                  photos,
                  confirmed: d.confirmed,
                  requirements: d.requirements,
                  lines: rowData(d, "line", ["label", "unit", "quantity"]),
                };
              }}
              review="Revisei o escopo e as fotos. Retirei valores internos, contatos e dados de terceiros."
            >
              <Field
                name="scope"
                label="Escopo para os fornecedores"
                type="textarea"
                maxLength={3000}
                value={w.scope ?? w.title}
              />
              <Field
                name="place"
                label="Local de execução"
                value={w.place}
                wide
              />
              <Field
                name="reply_on"
                label="Retorno até"
                type="date"
                min={dateKey(new Date(s.serverAt))}
              />
              <Field
                name="delivery"
                label="Entrega até"
                type="date"
                value={w.due}
              />
              {w.sections.some((x) => x.balance > 0) && (
                <div
                  role="group"
                  aria-label="Escopo da cotação"
                  className="if-tabs if-span"
                >
                  <button
                    type="button"
                    aria-pressed={!onlyBalance}
                    onClick={() => set(false)}
                  >
                    Frente completa
                  </button>
                  <button
                    type="button"
                    aria-pressed={onlyBalance}
                    onClick={() => set(true)}
                  >
                    Saldo a executar
                  </button>
                </div>
              )}
              <Lines
                prefix="line"
                key={String(onlyBalance)}
                legend="Item da cotação"
                max={200}
                initial={defaults}
                add="Adicionar item"
              >
                {(name, v) => (
                  <>
                    <Field
                      name={name("label")}
                      label="Trecho ou material"
                      value={String(v.label ?? "")}
                      wide
                    />
                    <Field
                      name={name("quantity")}
                      label="Quantidade"
                      value={String(v.quantity ?? "")}
                      type="number"
                      min={0.001}
                      step={0.001}
                    />
                    <Field
                      name={name("unit")}
                      label="Unidade"
                      value={String(v.unit ?? "")}
                    />
                  </>
                )}
              </Lines>
              <div className="if-span">
                {data.requirements.length ? (
                  <>
                    <h3>Requisitos aprovados</h3>
                    {data.requirements.map((r, i) => (
                      <p key={i}>
                        {r.label} · v{r.version}
                      </p>
                    ))}
                  </>
                ) : (
                  <small>
                    Sem requisitos gerais publicados para esta frente.
                  </small>
                )}
              </div>
              {s.can("coord", "audit", "technical", "central") && (
                <div className="if-span">
                  <Fold title="Revisar fotos para o pacote" icon={Images}>
                    <PacketPhotos id={w.id} />
                  </Fold>
                </div>
              )}
            </Action>
          </div>
          {data.briefs.map((b) => (
            <div key={b.id} className="if-row">
              <FileCheck2 size={19} />
              <div>
                <b>
                  {b.discipline} · {stamp(b.at)}
                </b>
                <small>
                  {b.lines.length} item(ns) · {b.photos.length} foto(s) ·
                  Resposta até {stamp(b.reply_on)}
                </small>
              </div>
              <Export brief={b} />
            </div>
          ))}
        </div>
      )}
    </Resource>
  );
}
