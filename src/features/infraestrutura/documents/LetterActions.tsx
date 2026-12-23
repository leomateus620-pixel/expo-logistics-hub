import { useState } from "react";
import {
  Check,
  FileCheck2,
  FileDigit,
  FileInput,
  MailCheck,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { type Params } from "../domain";
import { useScope } from "../scope";
import { Action, Field, Form, Modal } from "../ui";
import { FilePicker } from "../Gallery";
import { useFilePipeline } from "./pipeline";
import type { Letter } from "./letterModel";

const identify = (letter: Letter) => ({
  id: letter.id,
  version: letter.version,
});
function Receive({ letter, signed }: { letter: Letter; signed: boolean }) {
  const [open, show] = useState(false);
  const [file, choose] = useState<File>();
  const stage = useFilePipeline(),
    title = signed ? "Anexar ofício assinado" : "Registrar resposta";
  return (
    <Modal
      title={title}
      open={open}
      onOpenChange={(value) => {
        show(value);
        choose(undefined);
      }}
      trigger={
        <button type="button" className="if-primary">
          <FileInput size={18} />
          {title}
        </button>
      }
    >
      <Form
        className="if-mail-command"
        action="letter_state"
        params={{ ...identify(letter), state: signed ? "signed" : "answered" }}
        submit="Confirmar recebimento"
        after={() => {
          show(false);
          choose(undefined);
        }}
        review={
          signed
            ? "Conferi o número, a versão e a assinatura no PDF recebido."
            : "Conferi a resposta recebida."
        }
        prepare={async (d) => {
          if (signed && !file) throw Error("Escolha o PDF assinado.");
          if (!file && !d.reason && !d.protocol)
            throw Error("Informe a resposta, o protocolo ou um anexo.");
          if (!file) return d;
          if (signed && file.type !== "application/pdf")
            throw Error("O original assinado precisa ser um PDF.");
          const caption =
            (signed ? "Ofício assinado · " : "Resposta · ") +
            (letter.number ?? "") +
            " · v" +
            letter.revision;
          return {
            ...d,
            file_id: await stage.upload(file, "letter", caption, {
              letter_id: letter.id,
            }),
          };
        }}
      >
        <strong className="if-span">
          {letter.number} · {letter.subject}
        </strong>
        {signed ? (
          <p>
            {letter.signatory} · v{letter.revision}
          </p>
        ) : (
          <>
            <Field
              label="Resposta recebida"
              name="reason"
              type="textarea"
              optional
            />
            <Field
              label="Protocolo da resposta"
              name="protocol"
              optional
              wide
            />
          </>
        )}
        <FilePicker
          onFile={choose}
          label={signed ? "PDF assinado" : "Arquivo da resposta · opcional"}
          required={signed}
          pdf={signed}
        />
        {stage.error && <p className="if-negative">{stage.error}</p>}
      </Form>
    </Modal>
  );
}
function Dispatch({ letter }: { letter: Letter }) {
  const [manual, set] = useState(false);
  return (
    <Action
      className="if-mail-command"
      title="Registrar envio"
      icon={Send}
      primary
      action="letter_state"
      button="Confirmar envio"
      params={{ ...identify(letter), state: "sent" }}
      review="Conferi o destinatário e o registro do envio."
      prepare={(d: Params) => {
        if (d.manual && !d.reason)
          throw Error("Informe como e quando o documento foi enviado.");
        if (!d.manual && !d.protocol)
          throw Error("Informe o protocolo ou use o registro manual.");
        return d;
      }}
    >
      <p>
        {letter.recipient} · {letter.agency}
      </p>
      <label className="if-check">
        <input
          type="checkbox"
          name="manual"
          checked={manual}
          onChange={(e) => set(e.currentTarget.checked)}
        />
        Registro manual
      </label>
      <Field
        label="Protocolo de envio"
        name="protocol"
        optional={manual}
        wide
      />
      <Field
        label="Como e quando foi enviado"
        name="reason"
        type="textarea"
        optional={!manual}
      />
    </Action>
  );
}
function Next({ letter: l }: { letter: Letter }) {
  const s = useScope(),
    params = identify(l),
    office = s.can("office");
  if (l.state === "signed")
    return s.can("issue") ? (
      <Action
        className="if-mail-command"
        title="Emitir ofício"
        button="Confirmar emissão"
        icon={ShieldCheck}
        primary
        action="issue_letter"
        params={params}
        review="Conferi o PDF assinado, o número oficial, o modelo e a versão."
      >
        <p>
          Ofício {l.number} · {l.recipient}
        </p>
        <p>A emissão não registra envio.</p>
      </Action>
    ) : (
      <p className="if-alert">Aguardando emissão por pessoa autorizada.</p>
    );
  if (!office) return null;
  if (!l.template?.approved_at && ["numbering", "signature"].includes(l.state))
    return (
      <p className="if-alert">Inclua o modelo homologado antes de continuar.</p>
    );
  switch (l.state) {
    case "draft":
      return (
        <Action
          className="if-mail-command"
          title="Encaminhar para revisão"
          icon={FileCheck2}
          primary
          action="letter_state"
          params={{ ...params, state: "review" }}
          review="Conferi o texto e o destinatário."
        >
          <p>
            {l.subject} · {l.recipient}
          </p>
          <Field name="reason" label="Observação" optional wide />
        </Action>
      );
    case "review":
      return (
        <Action
          className="if-mail-command"
          title={l.number ? "Solicitar assinatura" : "Concluir revisão"}
          icon={Check}
          primary
          action="letter_state"
          params={{ ...params, state: l.number ? "signature" : "numbering" }}
          review="Conferi a prévia e os anexos desta versão."
        >
          <p>
            {l.number
              ? "O número será preservado na nova versão."
              : "O número oficial será informado na próxima etapa."}
          </p>
          <Field name="reason" label="Parecer" optional wide />
        </Action>
      );
    case "numbering":
      return (
        <Action
          className="if-mail-command"
          title="Informar número"
          icon={FileDigit}
          primary
          action="letter_number"
          params={params}
          review="Conferi o número recebido dos responsáveis institucionais."
        >
          <strong className="if-span">
            {l.subject} · v{l.revision}
          </strong>
          <Field
            name="number"
            label="Número oficial"
            maxLength={100}
            hint="Mantenha os zeros, a série e o sufixo."
            wide
          />
        </Action>
      );
    case "signature":
      return <Receive letter={l} signed />;
    case "issued":
      return <Dispatch letter={l} />;
    case "sent":
      return <Receive letter={l} signed={false} />;
    case "answered":
      return (
        <Action
          className="if-mail-command"
          title="Encerrar ofício"
          icon={MailCheck}
          primary
          action="letter_state"
          params={{ ...params, state: "closed" }}
          review="Conferi a resposta e o encerramento."
        >
          <Field label="Conclusão" name="reason" type="textarea" />
        </Action>
      );
    default:
      return null;
  }
}
export function LetterActions({ letter }: { letter: Letter }) {
  const s = useScope();
  return (
    <>
      <Next letter={letter} />
      {s.can("office") && !["cancelled", "closed"].includes(letter.state) && (
        <Action
          className="if-mail-command"
          title="Cancelar ofício"
          icon={X}
          action="letter_state"
          params={{ ...identify(letter), state: "cancelled" }}
          review="Confirmo o cancelamento, preservando o histórico."
        >
          <Field type="textarea" name="reason" label="Motivo do cancelamento" />
        </Action>
      )}
    </>
  );
}
