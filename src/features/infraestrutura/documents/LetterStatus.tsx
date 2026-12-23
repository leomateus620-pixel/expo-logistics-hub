import {
  CalendarCheck,
  CalendarClock,
  Check,
  CircleX,
  ClipboardCheck,
  FileCheck2,
  FilePenLine,
  Hash,
  Mail,
  MailCheck,
  PenLine,
  Send,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { dateKey, stamp } from "../domain";
import { useScope } from "../scope";
import { phases, type LetterVersion, type Phase } from "./letterModel";

const icons = {
  draft: FilePenLine,
  review: ClipboardCheck,
  numbering: Hash,
  signature: PenLine,
  signed: FileCheck2,
  issued: ShieldCheck,
  sent: Send,
  answered: MailCheck,
  closed: CalendarCheck,
  cancelled: CircleX,
};

export function Status({ letter: l }: { letter: LetterVersion }) {
  const Icon = icons[l.state] ?? Mail;
  return (
    <span className="if-mail-status" data-state={l.state}>
      <Icon size={16} />
      {phases[l.state]}
    </span>
  );
}

export function Deadline({ letter: l }: { letter: LetterVersion }) {
  const { serverAt } = useScope();
  if (!l.deadline || ["closed", "cancelled", "answered"].includes(l.state)) {
    return (
      <small className="if-mail-time">
        <CalendarCheck size={15} />
        Atualizado em {stamp(l.updated_at).split(",")[0]}
      </small>
    );
  }
  const days = Math.round(
    (Date.parse(l.deadline) - Date.parse(dateKey(new Date(serverAt)))) /
      86400000,
  );
  const Icon = l.overdue ? TriangleAlert : CalendarClock;
  const summary = l.overdue
    ? days === -1
      ? "1 dia de atraso"
      : Math.abs(days) + " dias de atraso"
    : days === 0
      ? "Vence hoje"
      : days === 1
        ? "Vence amanhã"
        : "Em " + days + " dias";
  return (
    <span
      className="if-mail-time"
      data-late={!!l.overdue}
      data-soon={days <= 1}
    >
      <Icon size={16} />
      <span>
        {summary} · <time dateTime={l.deadline}>{stamp(l.deadline)}</time>
      </span>
    </span>
  );
}

// Current step only. Signature, issue and delivery remain distinct states.
const flow: [Phase[], string][] = [
  [["draft"], "Minuta"],
  [["review"], "Revisão"],
  [["numbering"], "Número"],
  [["signature", "signed"], "Assinatura"],
  [["issued"], "Emissão"],
  [["sent"], "Envio"],
  [["answered", "closed"], "Resposta"],
];
export function Progress({ letter: l }: { letter: LetterVersion }) {
  const at = flow.findIndex(([states]) => states.includes(l.state));
  if (at < 0) return null;
  const next =
    l.state === "signature"
      ? "Receber assinatura"
      : l.state === "issued"
        ? "Registrar envio"
        : l.state === "sent"
          ? "Aguardar resposta"
          : l.state === "answered"
            ? "Encerrar ofício"
            : l.state === "review" && l.number
              ? "Solicitar assinatura"
              : flow[at + 1]?.[1];
  return (
    <div className="if-mail-steps">
      <ol className="if-mail-path" aria-label="Andamento do ofício">
        {flow.map(([states, label], i) => {
          const done =
            i < at ||
            (i === at &&
              ["signed", "issued", "sent", "answered", "closed"].includes(
                l.state,
              )) ||
            (states[0] === "numbering" && !!l.number);
          return (
            <li
              key={label}
              aria-current={at === i ? "step" : undefined}
              data-done={done}
            >
              <span>{done && <Check size={11} strokeWidth={3} />}</span>
              <strong>
                {l.state === "closed" && states[0] === "answered"
                  ? "Encerrado"
                  : label}
              </strong>
            </li>
          );
        })}
      </ol>
      {next && (
        <small>
          A seguir · <b>{next}</b>
        </small>
      )}
    </div>
  );
}
