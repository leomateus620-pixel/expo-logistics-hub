import { useRef, useState, type FormEvent } from "react";
import { Check, FileUp, LoaderCircle, ShieldCheck } from "lucide-react";
import { errorText, external } from "../api";
import { type Receipt } from "../domain";
import { prepareFile } from "../files";
import { Field } from "../ui";
import { formValues } from "../forms";
import {
  usePublicAction,
  useRestrictedLink,
  type RestrictedSession,
} from "./access";
import { Shell, Access, Revalidating } from "./Shell";

interface SubmissionInfo {
  edition: number;
  supplier: string;
  work: string;
  requirement: string;
  submitted: boolean;
}
function Send({
  access,
  info,
  accessState,
}: {
  access: RestrictedSession;
  info: SubmissionInfo;
  accessState: ReturnType<typeof useRestrictedLink<SubmissionInfo>>;
}) {
  const { session } = access;
  const [failure, showFailure] = useState(""),
    [progress, setProgress] = useState(0);
  const [sending, setSending] = useState(false),
    [receipt, finish] = useState<Receipt>();
  const staged = useRef<{ source: File; id?: string; key: string }>(undefined),
    lock = useRef(false);
  const submit = usePublicAction(access);
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (lock.current || !access.current() || info.submitted) return;
    const data = formValues(e.currentTarget),
      source =
        e.currentTarget.querySelector<HTMLInputElement>("input[type=file]")
          ?.files?.[0];
    if (!(source instanceof File) || !source.size) {
      showFailure("Escolha o documento para enviar.");
      return;
    }
    if (String(data.valid_until) < String(data.valid_from)) {
      showFailure(
        "O vencimento deve ser igual ou posterior ao início da validade.",
      );
      return;
    }
    lock.current = true;
    setSending(true);
    showFailure("");
    try {
      if (staged.current?.source !== source)
        staged.current = { source, key: crypto.randomUUID() };
      if (!staged.current.id) {
        const file = await prepareFile(
          source,
          "safety",
          "Documento do prestador",
          setProgress,
        );
        if (!access.current()) return;
        const result = await external<Receipt>(
          "public_file",
          session,
          file,
          staged.current.key,
        );
        staged.current.id = result.id;
      }
      const result = await submit.run("submit_document", session, {
        ...data,
        file_id: staged.current.id,
      });
      if (result && access.current()) {
        finish(result);
        staged.current = undefined;
      }
    } catch (e) {
      showFailure(errorText(e));
    } finally {
      lock.current = false;
      setSending(false);
      setProgress(0);
    }
  };
  return (
    <Shell
      title={
        receipt || info.submitted ? "Documento recebido" : "Enviar documento"
      }
      restricted
      edition={info.edition}
    >
      <Revalidating link={accessState}>
        <div className="if-hero">
          <span>{info.supplier}</span>
          <h2>{info.requirement}</h2>
          <p>{info.work}</p>
        </div>
        {receipt || info.submitted ? (
          <div className="if-receipt" role="status">
            <ShieldCheck size={26} />
            <strong>{receipt?.receipt || "Recebido"}</strong>
            <p>A equipe vai conferir o documento.</p>
          </div>
        ) : (
          <form className="if-stack" onSubmit={send} aria-busy={sending}>
            {access.scope !== access.revision && (
              <small role="status">
                Acesso revalidado. Confira os dados antes de confirmar.
              </small>
            )}
            <Field
              label="Quem está enviando"
              name="submitted_by"
              autoComplete="name"
            />
            <div className="if-form">
              <Field name="valid_from" type="date" label="Válido desde" />
              <Field name="valid_until" type="date" label="Válido até" />
            </div>
            <label className="if-field">
              <span>
                <FileUp size={17} /> Documento
              </span>
              <input
                type="file"
                name="file"
                accept="image/*,application/pdf"
                required
                disabled={sending}
              />
              <small>Foto ou PDF de até 4 MB após a compressão.</small>
            </label>
            <Field
              key={access.revision}
              type="checkbox"
              name="confirmed"
              label="Conferi a empresa, o documento e a validade."
            />
            {progress > 0 && progress < 100 && (
              <progress
                value={progress}
                max={100}
                aria-label="Preparação do arquivo"
              />
            )}
            {(failure || submit.error) && (
              <div role="alert" className="if-negative">
                <p>{failure || submit.error}</p>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => {
                    showFailure("");
                    void accessState.renew();
                  }}
                >
                  Revalidar acesso
                </button>
              </div>
            )}
            <button className="if-primary" disabled={sending}>
              {sending ? (
                <>
                  <LoaderCircle className="if-spin" size={18} />
                  Enviando…
                </>
              ) : (
                <>
                  <Check size={18} />
                  Confirmar envio
                </>
              )}
            </button>
          </form>
        )}
      </Revalidating>
    </Shell>
  );
}
export default function SubmitDocument() {
  const link = useRestrictedLink<SubmissionInfo>("submission_form");
  if (!link.state?.form)
    return (
      <Shell title="Enviar documento" restricted>
        <Access link={link} invitation />
      </Shell>
    );
  return (
    <Send
      key={link.state.scope}
      access={link.state}
      info={link.state.form}
      accessState={link}
    />
  );
}
