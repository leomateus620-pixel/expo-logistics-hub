import { useState } from "react";
import {
  Eye,
  Files,
  History,
  Landmark,
  NotebookText,
  Paperclip,
  ShieldCheck,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { stamp, textLabel } from "../domain";
import { useRead, useScope } from "../scope";
import { PageHeader, Empty, Fold, Modal, Panel, Resource } from "../ui";
import { FileButton } from "../Gallery";
import { Templates } from "./Templates";
import { EditLetter } from "./LetterEditor";
import { LetterActions } from "./LetterActions";
import { Paper } from "./LetterPaper";
import { InboxList } from "./LetterInbox";
import { Deadline, Progress, Status } from "./LetterStatus";
import { phases, type Letter } from "./letterModel";
import "./documents.css";
import "./letters.css";

function Archive({ letter: l }: { letter: Letter }) {
  return (
    <>
      <Fold title={"Versões · " + l.versions.length} icon={Files}>
        {l.versions.map((v) => (
          <div className="if-row" key={v.version}>
            <div>
              <strong>
                v{v.version} · {v.subject}
              </strong>
              <small>
                {v.number || "Minuta"} · {stamp(v.updated_at ?? v.date)}
              </small>
            </div>
            <Modal
              title={"Versão " + v.version}
              trigger={<button type="button">Conferir</button>}
            >
              <div className="if-stack">
                {v.signed_file_id && (
                  <FileButton id={v.signed_file_id} label="PDF recebido" />
                )}
                {v.attachments?.map((file) => (
                  <FileButton id={file.id} label={file.caption} key={file.id} />
                ))}
                <Paper letter={v} archive />
              </div>
            </Modal>
          </div>
        ))}
      </Fold>
      <Panel title="Histórico" icon={History}>
        <ol className="if-history">
          {[...l.history]
            .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
            .map((h) => (
              <li key={h.version}>
                <strong>
                  {textLabel(phases, h.state)}
                  {h.manual ? " · Registro manual" : ""}
                </strong>
                <small>
                  {[stamp(h.at), h.author, "v" + h.revision]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                {h.protocol && <p>Protocolo · {h.protocol}</p>}
                {h.reason && <p>{h.reason}</p>}
                {h.file_id && <FileButton id={h.file_id} />}
              </li>
            ))}
        </ol>
      </Panel>
    </>
  );
}
function Details({ id }: { id: string }) {
  const s = useScope(),
    letter = useRead<Letter>("letter", { id });
  const [preview, show] = useState(false);
  return (
    <Resource query={letter}>
      {(l) => (
        <>
          <header className="if-pagehead">
            <h1>{l.number ? "Ofício " + l.number : "Minuta de ofício"}</h1>
            <Status letter={l} />
          </header>
          <div
            className="if-tabs if-edit-mode"
            role="group"
            aria-label="Visualização do ofício"
          >
            <button aria-pressed={!preview} onClick={() => show(false)}>
              <NotebookText size={16} /> Ficha
            </button>
            <button aria-pressed={preview} onClick={() => show(true)}>
              <Eye size={16} /> Prévia
            </button>
          </div>
          <div className="if-letter-editor" data-preview={preview}>
            <div className="if-stack">
              <section className="if-panel if-mail-details">
                <div className="if-mail-meta">
                  <small>
                    Versão {l.revision} · {stamp(l.date)}
                  </small>
                  <Deadline letter={l} />
                </div>
                <div className="if-mail-name">
                  <span className="if-mail-institution">
                    <Landmark size={23} />
                  </span>
                  <div>
                    <h2>{l.subject}</h2>
                    <span>
                      {[l.agency, l.department].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                </div>
                <Progress letter={l} />
                <dl className="if-ledger">
                  <div>
                    <dt>Destinatário</dt>
                    <dd>{l.recipient}</dd>
                  </div>
                  <div>
                    <dt>Local</dt>
                    <dd>{l.place}</dd>
                  </div>
                  <div>
                    <dt>Signatário indicado</dt>
                    <dd>{l.signatory}</dd>
                  </div>
                  {l.deadline && (
                    <div>
                      <dt>Prazo de resposta</dt>
                      <dd>{stamp(l.deadline)}</dd>
                    </div>
                  )}
                </dl>
                <p>{l.request}</p>
                <small className="if-mail-approved">
                  <ShieldCheck size={16} />
                  {l.template?.approved_at
                    ? l.template.title + " · v" + l.template.version
                    : "Sem modelo homologado. Mantenha como minuta."}
                </small>
                {l.signed_file_id && (
                  <FileButton
                    id={l.signed_file_id}
                    label="Conferir PDF assinado"
                  />
                )}
                <div className="if-inline if-letter-actions">
                  <LetterActions letter={l} />
                  {s.can("office") && l.state !== "cancelled" && (
                    <EditLetter letter={l} />
                  )}
                </div>
              </section>
              {(l.work_id ||
                l.request_id ||
                l.location_id ||
                !!l.attachments?.length) && (
                <Fold title="Vínculos e anexos" icon={Paperclip}>
                  {l.work_id && (
                    <Link
                      className="if-btn"
                      to={s.href("obras/" + l.work_id)}
                      state={{ infraOrigin: "oficios" }}
                    >
                      Abrir obra
                    </Link>
                  )}
                  {l.request_id && s.can("central", "technical", "audit") && (
                    <Link
                      className="if-btn"
                      to={s.href("demandas/" + l.request_id)}
                      state={{ infraOrigin: "oficios" }}
                    >
                      Abrir demanda
                    </Link>
                  )}
                  {l.location_id && (
                    <Link
                      className="if-btn"
                      to={s.href("energia", {
                        id: l.location_id,
                        tipo: "local",
                      })}
                    >
                      Abrir ponto
                    </Link>
                  )}
                  {l.attachments?.map((f) => (
                    <FileButton key={f.id} id={f.id} label={f.caption} />
                  ))}
                </Fold>
              )}
              <Archive letter={l} />
            </div>
            <div className="if-preview-column">
              <Paper key={l.version} letter={l} />
            </div>
          </div>
        </>
      )}
    </Resource>
  );
}
export default function Letters({ id }: { id?: string }) {
  const s = useScope();
  if (!s.can("office", "issue"))
    return (
      <>
        {id ? (
          <h1>Ofícios e solicitações</h1>
        ) : (
          <PageHeader title="Ofícios e solicitações" />
        )}
        <Empty title="Acesso restrito">
          Solicite à coordenação a função de ofícios ou emissão.
        </Empty>
        <Templates kind="letter" />
      </>
    );
  return id ? <Details id={id} key={id} /> : <InboxList />;
}
