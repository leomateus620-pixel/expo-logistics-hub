import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  History,
  MessageSquare,
  Send,
  ShieldCheck,
  Unlink,
  TriangleAlert,
} from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { read, errorText } from "./api";
import {
  channels,
  fingerprint,
  keyMaterial,
  privateURL,
  stamp,
  type TicketDetail,
} from "./domain";
import { useScope } from "./scope";
import { Action, Field, Fold, Modal } from "./ui";
import "./outbox.css";

type ReturnMessage = NonNullable<TicketDetail["messages"]>[number];
type Contact = NonNullable<TicketDetail["contacts"]>[number];
const statuses = {
  prepared: "Preparada",
  manual: "Compartilhamento manual",
  failed: "Falhou",
  accepted: "Aceita pelo provedor",
  delivered: "Entregue",
};

function OpenConversation({
  ticket,
  contact,
  message,
}: {
  ticket: string;
  contact: Contact;
  message: ReturnMessage;
}) {
  const scope = useScope();
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => () => pending.current?.abort(), []);

  async function open() {
    if (pending.current) return;
    setError(undefined);
    if (!navigator.onLine) {
      setError("Reconecte para conferir o destinatário.");
      return;
    }
    // Reserve the tab inside the click gesture. Never navigate externally
    // until the current server response matches the reviewed recipient and text.
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      setError("Permita abrir uma nova aba para continuar no WhatsApp.");
      return;
    }
    tab.opener = null;
    tab.document.title = "Conferindo destinatário…";
    const policy = tab.document.createElement("meta");
    policy.name = "referrer";
    policy.content = "no-referrer";
    tab.document.head.appendChild(policy);
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      const { data } = await read<{ phone: string; message: string }>(
        scope.id,
        "message",
        { id: message.id, contact_id: contact.id, request_id: ticket },
        controller.signal,
      );
      if (controller.signal.aborted || tab.closed) {
        if (!tab.closed) tab.close();
        return;
      }
      if (data.phone !== contact.phone || data.message !== message.message) {
        throw new Error(
          "O destinatário ou o texto mudou. Confira o retorno atualizado.",
        );
      }
      tab.location.replace(buildWhatsAppUrl(data.phone, data.message));
    } catch (e) {
      if (!tab.closed) tab.close();
      if (!controller.signal.aborted) {
        setError(errorText(e));
        scope.refresh();
      }
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="if-primary"
        disabled={busy}
        onClick={open}
      >
        <Send size={16} />
        {busy ? "Conferindo contato…" : "Abrir WhatsApp"}
      </button>
      {error && (
        <p role="alert" className="if-negative">
          {error}
        </p>
      )}
    </>
  );
}

function Message({
  m,
  main,
  ticket,
}: {
  m: ReturnMessage;
  main: Contact;
  ticket: string;
}) {
  const actionable = m.current && m.contact_id === main.id;
  const pending = m.state === "prepared" || m.state === "failed";
  return (
    <div className="if-stack if-return">
      <div className="if-section">
        <span
          className="if-chip"
          data-tone={
            m.state === "failed" && actionable
              ? "red"
              : m.state === "delivered"
                ? "green"
                : undefined
          }
        >
          {!actionable && pending
            ? "Orientação substituída"
            : statuses[m.state]}
        </span>
        <small>{stamp(m.created_at)}</small>
      </div>
      <p className="if-return-body">{m.message}</p>
      {actionable && m.state === "prepared" && (
        <>
          <small>
            Para {main.contact} · {main.phone}
          </small>
          <div className="if-return-actions">
            <OpenConversation ticket={ticket} contact={main} message={m} />
            <Action
              title="Compartilhei"
              button="Registrar compartilhamento"
              icon={Check}
              action="manual"
              review="Compartilhei manualmente com o contato conferido."
              params={{ id: m.id }}
            >
              <strong>
                {main.contact} · {main.phone}
              </strong>
              <p className="if-return-body">{m.message}</p>
            </Action>
            <Action
              title="Falhou"
              button="Registrar falha"
              icon={TriangleAlert}
              action="failed"
              params={{ id: m.id }}
            >
              <Field name="reason" label="Motivo" maxLength={500} wide />
            </Action>
          </div>
          <small>
            Confira o destinatário antes de colar o link. Abrir a conversa não
            comprova entrega.
          </small>
        </>
      )}
      {actionable &&
        m.state === "failed" &&
        (m.attempts < 5 ? (
          <Action
            title="Preparar novamente"
            action="retry"
            params={{ id: m.id }}
          >
            <p>{m.message}</p>
          </Action>
        ) : (
          <small>
            Limite de tentativas atingido. Confira o contato com a central.
          </small>
        ))}
    </div>
  );
}

export function Replies({ t }: { t: TicketDetail }) {
  const main = t.contacts?.find((x) => x.main);
  const pending = useRef<{ contact: string; key: string }>(undefined);
  const [issued, setIssued] = useState<{ owner: Contact; url: string }>();
  const [copy, setCopy] = useState("");
  if (!main) return null;
  const latest = t.messages?.find((m) => m.current);
  const history = t.messages?.filter((m) => !m.current) ?? [];
  const hasAccess = t.links?.some(
    (link) => link.purpose === "track" && link.contact_id === main.id,
  );
  return (
    <Fold
      title="Contatos e retornos"
      icon={MessageSquare}
      open={t.state === "exhibitor" || t.state === "done" || t.repeat_count > 0}
    >
      {latest && (
        <Message key={latest.id} ticket={t.id} main={main} m={latest} />
      )}
      {t.contacts?.map((x) => (
        <div className="if-row if-return-contact" key={x.id}>
          <div>
            <div className="if-section">
              <span
                className="if-chip"
                data-tone={x.main ? "green" : undefined}
              >
                {x.main ? "Principal" : "Registro adicional"}
              </span>
              <small>{channels[x.origin]}</small>
            </div>
            <strong>
              {x.contact} · {x.company}
            </strong>
            {x.reference && <small>Referência · {x.reference}</small>}
            <div className="if-return-details">
              <span>{x.phone}</span>
              <span>{x.email}</span>
            </div>
            {!x.main && <p>{x.description}</p>}
          </div>
          <Action
            title={
              x.main
                ? hasAccess
                  ? "Renovar link"
                  : "Gerar link privado"
                : "Validar responsável"
            }
            icon={ShieldCheck}
            action={x.main ? "recover" : "verify_contact"}
            params={{
              id: x.id,
              request_id: t.id,
              expected_contact: main.id,
              verified: true,
            }}
            prepare={async (d) => {
              if (pending.current?.contact !== x.id)
                pending.current = { contact: x.id, key: keyMaterial() };
              return {
                ...d,
                fingerprint: await fingerprint(pending.current.key),
              };
            }}
            after={() => {
              if (pending.current?.contact !== x.id) return;
              setIssued({
                owner: x,
                url: privateURL("acompanhar", pending.current.key),
              });
              pending.current = undefined;
            }}
            review="Verifiquei o contato por um canal conhecido."
          >
            <p>
              Confirme o vínculo de {x.contact} · {x.phone}.
            </p>
            {!x.main && (
              <p>
                Este contato passará a receber os retornos no lugar de{" "}
                {main.contact}.
              </p>
            )}
            {t.links?.length ? <p>O acesso anterior será revogado.</p> : null}
            <Field
              name="reason"
              label="Como foi verificado?"
              maxLength={500}
              wide
            />
          </Action>
          {t.links
            ?.filter((v) => v.contact_id === x.id)
            .map((link) => (
              <div key={link.id} className="if-section">
                <small>
                  {link.purpose === "track" && x.main ? "Acesso" : "Recibo"} até{" "}
                  {stamp(link.expires_at)}
                </small>
                <Action
                  title="Revogar"
                  action="revoke"
                  params={{ id: link.id }}
                  review="Confirmo a revogação do acesso."
                  icon={Unlink}
                >
                  <strong>
                    {x.contact} · {x.phone}
                  </strong>
                  <p>
                    O link válido até {stamp(link.expires_at)} deixará de
                    funcionar.
                  </p>
                </Action>
              </div>
            ))}
        </div>
      ))}
      <Modal
        title="Novo acesso privado"
        open={!!issued}
        onOpenChange={(v) => {
          if (!v) {
            setIssued(undefined);
            setCopy("");
          }
        }}
      >
        {issued && (
          <>
            <p>
              Copie agora e encaminhe somente a {issued.owner.contact} ·{" "}
              {issued.owner.phone}.
            </p>
            <input
              aria-label="Link privado"
              value={issued.url}
              type="password"
              autoComplete="off"
              readOnly
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(issued.url);
                  setCopy("Link copiado");
                } catch {
                  setCopy("Selecione o endereço para copiar.");
                }
              }}
            >
              {copy === "Link copiado" ? (
                <Check size={18} />
              ) : (
                <Copy size={18} />
              )}
              Copiar link
            </button>
            {copy && <p role="status">{copy}</p>}
          </>
        )}
      </Modal>
      {history.length > 0 && (
        <Fold title={"Retornos anteriores · " + history.length} icon={History}>
          {history.map((m) => (
            <Message key={m.id} ticket={t.id} main={main} m={m} />
          ))}
        </Fold>
      )}
    </Fold>
  );
}
