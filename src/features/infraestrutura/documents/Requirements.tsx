import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CalendarX,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Copy,
  FileCheck2,
  FileClock,
  FilePlus2,
  FileQuestion,
  FileSearch,
  Files,
  FileX2,
  HardHat,
  History,
  Info,
  Link2,
  ListChecks,
  MapPin,
  Maximize2,
  MessageSquareWarning,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Unlink,
  UserRoundX,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import {
  dateKey,
  keyMaterial,
  fingerprint,
  privateURL,
  stamp,
  textLabel,
  type Option,
  type Receipt,
} from "../domain";
import { workStates } from "../works/model";
import { useScope } from "../scope";
import { Action, Field, Fold, Form, Modal } from "../ui";
import { FileButton, FilePicker } from "../Gallery";
import { useFilePipeline } from "./pipeline";
import {
  frontSummary,
  decisions,
  fileStatuses,
  scopeStatuses,
  type Item,
  type Pair,
  type Submission,
} from "./safetyModel";

interface Origin {
  work_id: string;
  supplier_id: string;
  requirement_id: string;
  date: string;
}
function Invitation({
  origin,
  item,
  supplier,
  work,
}: {
  origin: Origin;
  item: Item;
  supplier: string;
  work: string;
}) {
  const [open, show] = useState(false),
    [secret, set] = useState(""),
    [expires, issued] = useState<string>();
  const [result, confirm] = useState("");
  const url = privateURL("documento", secret);
  function toggle(v: boolean) {
    show(v);
    set(v ? keyMaterial() : "");
    issued(undefined);
    confirm("");
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      confirm("Link copiado.");
    } catch {
      confirm("Selecione e copie o endereço do convite.");
    }
  };
  return (
    <>
      <Modal
        title={
          expires
            ? "Convite privado"
            : item.invite_id
              ? "Renovar convite"
              : "Solicitar documento"
        }
        trigger={
          <button
            type="button"
            className={item.submissions.length ? "" : "if-blue"}
          >
            <Link2 size={17} />
            {item.invite_id ? "Renovar convite" : "Solicitar documento"}
          </button>
        }
        open={open}
        onOpenChange={toggle}
      >
        {expires ? (
          <div className="if-stack">
            <h3>{supplier}</h3>
            <p>{item.label}</p>
            <p>
              Envie este link apenas ao prestador conferido. Válido até{" "}
              {stamp(expires)}.
            </p>
            <input
              aria-label="Link privado do prestador"
              readOnly
              type="password"
              autoComplete="off"
              value={url}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button type="button" className="if-blue" onClick={copy}>
              <Copy size={17} />
              Copiar convite
            </button>
            {result && <p role="status">{result}</p>}
          </div>
        ) : (
          <Form
            className="if-safe-form"
            action="invite_submission"
            params={{ ...origin }}
            prepare={async (d) => ({
              ...d,
              fingerprint: await fingerprint(secret),
            })}
            review="Conferi a empresa e o documento solicitado."
            submit="Gerar convite privado"
            after={(v) =>
              issued((v as Receipt & { expires_at: string }).expires_at)
            }
          >
            <div className="if-safe-scope if-span">
              <strong>{item.label}</strong>
              <span>{supplier}</span>
              <small>
                {work} · {stamp(origin.date)}
              </small>
            </div>
            <p>
              O convite dá acesso apenas ao envio deste documento. Compartilhe o
              link diretamente com o prestador.
            </p>
            {item.invite_id && (
              <p className="if-alert">O convite atual será revogado.</p>
            )}
          </Form>
        )}
      </Modal>
      {item.invite_id && (
        <Action
          title="Revogar convite"
          icon={Unlink}
          className="if-safe-form"
          action="invite_submission"
          params={{ id: item.invite_id, revoke: true }}
          review="Confirmo a revogação deste convite."
        >
          <div className="if-safe-scope if-span">
            <strong>{item.label}</strong>
            <span>
              {supplier} · {work}
            </span>
          </div>
          <Field label="Motivo" name="reason" maxLength={600} wide />
        </Action>
      )}
    </>
  );
}
function Receive({
  origin,
  item,
  pair,
}: {
  origin: Origin;
  item: Item;
  pair: Pair;
}) {
  const [open, show] = useState(false),
    [file, choose] = useState<File>();
  const stage = useFilePipeline();
  const title = item.submissions.length
    ? "Substituir documento"
    : "Receber documento";
  return (
    <Modal
      title={title}
      open={open}
      onOpenChange={(value) => {
        show(value);
        choose(undefined);
      }}
      trigger={
        <button type="button">
          <FilePlus2 size={17} />
          {title}
        </button>
      }
    >
      <Form
        className="if-safe-form"
        action="submission"
        params={{ ...origin }}
        submit="Registrar recebimento"
        prepare={async (d) => {
          if (!file) throw Error("Selecione o documento do prestador.");
          if (String(d.valid_from) > String(d.valid_until))
            throw Error("Confira o período de validade.");
          return {
            ...d,
            file_id: await stage.upload(
              file,
              "safety",
              item.label.slice(0, 160),
            ),
          };
        }}
        after={() => {
          show(false);
          choose(undefined);
        }}
      >
        <div className="if-safe-scope if-span">
          <strong>{item.label}</strong>
          <span>
            {pair.supplier} · {pair.work}
          </span>
          <small>Conferência em {stamp(origin.date)}</small>
        </div>
        <Field label="Entregue por" name="submitted_by" wide />
        <Field label="Válido desde" name="valid_from" type="date" />
        <Field label="Válido até" name="valid_until" type="date" />
        <FilePicker label="Documento do prestador" onFile={choose} />
        {item.invite_id && (
          <p className="if-alert">
            O recebimento substitui o convite em aberto.
          </p>
        )}
        {stage.progress > 0 && stage.progress < 100 && (
          <progress
            aria-label="Preparação do documento"
            className="if-span"
            max={100}
            value={stage.progress}
          />
        )}
        {stage.error && <p role="alert">{stage.error}</p>}
      </Form>
    </Modal>
  );
}

const frontIcons = {
  undefined: ShieldQuestion,
  no_provider: UserRoundX,
  pending: FileClock,
  reviewed: ShieldCheck,
  blocked: ShieldAlert,
  expiring: CalendarClock,
};
const documentIcons = {
  missing: FileQuestion,
  review: FileSearch,
  expired: CalendarX,
  future: CalendarRange,
  correction: MessageSquareWarning,
  rejected: FileX2,
  approved: FileCheck2,
  undefined: ShieldQuestion,
  no_provider: UserRoundX,
};
function ScopeStatus({ pair: p }: { pair: Pair }) {
  const Icon = frontIcons[p.status];
  return (
    <span className="if-safe-flag" data-state={p.status}>
      <Icon size={16} />
      {scopeStatuses[p.status]}
    </span>
  );
}

export function FrontOption({
  pair: p,
  active,
  detailId,
  onSelect,
}: {
  pair: Pair;
  active: boolean;
  detailId: string;
  onSelect: () => void;
}) {
  const { approved, attention } = frontSummary(p);
  return (
    <button
      type="button"
      aria-controls={detailId}
      aria-pressed={active}
      onClick={onSelect}
      className="if-safe-option"
    >
      <span className="if-safe-option-title">
        <strong>{p.work}</strong>
        <ChevronRight size={18} />
      </span>
      <span className="if-safe-meta">
        <MapPin size={15} />
        {p.place} · {p.sector}
      </span>
      <span className="if-safe-meta">
        <Building2 size={15} />
        {p.supplier ?? "Prestador a vincular"}
      </span>
      <span className="if-safe-option-state">
        <ScopeStatus pair={p} />
        {!!p.requirements.length && (
          <small>
            <Files size={15} />
            {approved}/{p.requirements.length}{" "}
            {p.requirements.length === 1 ? "conferido" : "conferidos"}
          </small>
        )}
      </span>
      {attention && (
        <span
          className="if-safe-urgency"
          data-expired={attention.status === "expired"}
        >
          <CalendarClock size={15} />
          {attention.status === "expired" ? "Vencido em " : "Vence em "}
          {stamp(attention.submissions[0]?.valid_until)} · {attention.label}
        </span>
      )}
    </button>
  );
}
function Received({
  value: v,
  current = false,
  onReviewed,
  date,
  item,
  pair,
}: {
  value: Submission;
  current?: boolean;
  onReviewed?: () => void;
  date: string;
  item: Item;
  pair: Pair;
}) {
  const s = useScope();
  const expired = v.valid_until < dateKey(new Date(s.serverAt));
  return (
    <div className="if-safe-file">
      <div className="if-section">
        <strong>
          Versão {v.version} · {v.submitted_by}
        </strong>
        <small>{stamp(v.at)}</small>
      </div>
      <div className="if-safe-meta">
        <CalendarDays size={16} />
        De {stamp(v.valid_from)} a {stamp(v.valid_until)}
      </div>
      {v.state && (
        <div className="if-safe-opinion" data-state={v.state}>
          <strong>{textLabel(fileStatuses, v.state)}</strong>
          <p>{v.opinion}</p>
          <small>
            {[v.reviewer_name, stamp(v.reviewed_at)]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
      )}
      <div className="if-inline">
        <FileButton id={v.file_id} label="Ver documento" />
        {current && !v.state && item.reviewer === s.user && (
          <Action
            title="Conferir"
            action="review"
            className="if-safe-form"
            icon={ClipboardCheck}
            primary
            button="Registrar parecer"
            after={onReviewed}
            params={{ id: v.id, version: v.version, date }}
            review="Conferi o documento e a vigência para este escopo."
          >
            <div className="if-safe-scope if-span">
              <strong>
                {item.label} · v{v.version}
              </strong>
              <span>
                {pair.supplier} · {pair.work}
              </span>
              <small>
                Validade de {stamp(v.valid_from)} a {stamp(v.valid_until)}
              </small>
              <small>Data de conferência · {stamp(date)}</small>
            </div>
            {expired && (
              <p className="if-alert">
                <CalendarX size={19} />
                Documento vencido. Devolva para correção ou registre a recusa.
              </p>
            )}
            <Field
              label="Parecer"
              name="state"
              options={
                expired
                  ? {
                      correction: decisions.correction,
                      rejected: decisions.rejected,
                    }
                  : decisions
              }
              wide
            />
            <Field
              label="Fundamentação"
              name="opinion"
              type="textarea"
              maxLength={3000}
            />
          </Action>
        )}
      </div>
    </div>
  );
}

function Requirement({
  item,
  pair,
  date,
  reviewers,
  open,
  toggle,
}: {
  item: Item;
  pair: Pair;
  date: string;
  reviewers: Option[];
  open: boolean;
  toggle: () => void;
}) {
  const heading = useRef<HTMLButtonElement>(null);
  const origin = pair.supplier_id
    ? {
        work_id: pair.work_id,
        supplier_id: pair.supplier_id,
        requirement_id: item.id,
        date,
      }
    : undefined;
  const [current, ...previous] = item.submissions;
  const reviewer = reviewers.find((x) => x.id === item.reviewer)?.label;
  const Icon = documentIcons[item.status];
  const tone =
    item.blocking || item.status === "expired" || item.status === "rejected"
      ? "red"
      : item.warning
        ? "amber"
        : item.status === "approved"
          ? "green"
          : item.status === "review"
            ? "blue"
            : "amber";
  const beforeEnd =
    item.warning && current && pair.due && current.valid_until < pair.due;
  return (
    <section className="if-safe-requirement" data-open={open}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          ref={heading}
        >
          <span className="if-safe-doc-title">
            <Icon size={19} />
            {item.label}
          </span>
          <span className="if-chip" data-tone={tone}>
            {item.warning ? "Vencimento próximo" : fileStatuses[item.status]}
          </span>
          <ChevronDown className="if-drop" size={18} />
        </button>
      </h3>
      {open && (
        <div className="if-safe-doc-body">
          <div>
            <p>
              {item.mandatory ? "Obrigatório" : "Opcional"} ·{" "}
              {item.effect === "block"
                ? "A pendência impede a mobilização"
                : "Pendência informativa"}
            </p>
            <small>
              Revisão · {reviewer ?? "Conferir responsável na matriz"}
            </small>
            {item.person_ref && <p>{item.person_ref}</p>}
          </div>
          {item.warning && current && (
            <p className="if-safe-notice" data-state="expiring">
              <CalendarClock size={18} />
              {beforeEnd
                ? "Vence em " +
                  stamp(current.valid_until) +
                  ", antes do fim previsto em " +
                  stamp(pair.due) +
                  "."
                : "Vence em " +
                  stamp(current.valid_until) +
                  ". Confira a renovação."}
            </p>
          )}
          {current && (
            <Received
              key={current.id}
              value={current}
              current
              onReviewed={() =>
                requestAnimationFrame(() =>
                  heading.current?.focus({ preventScroll: true }),
                )
              }
              date={date}
              item={item}
              pair={pair}
            />
          )}
          {previous.length > 0 && (
            <Fold
              title={"Versões anteriores · " + previous.length}
              icon={History}
            >
              {previous.map((x) => (
                <Received
                  key={x.id}
                  value={x}
                  date={date}
                  item={item}
                  pair={pair}
                />
              ))}
            </Fold>
          )}
          {item.invite_id && (
            <small>
              <Clock size={16} /> Convite em aberto até {stamp(item.expires_at)}
            </small>
          )}
          {origin && (
            <div className="if-inline if-safe-document-actions">
              <Invitation
                origin={origin}
                item={item}
                supplier={pair.supplier ?? ""}
                work={pair.work}
              />
              <Receive origin={origin} item={item} pair={pair} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function ProviderFront({
  pair: p,
  date,
  reviewers,
  id,
  focused,
  onFocus,
  onMatrix,
  onLeave,
}: {
  onLeave: () => void;
  pair: Pair;
  date: string;
  reviewers: Option[];
  id: string;
  focused: boolean;
  onFocus: (value: boolean) => void;
  onMatrix: () => void;
}) {
  const s = useScope();
  const [selected, choose] = useState<string>();
  const { approved, notes, attention } = frontSummary(p);
  const requirements = p.requirements;
  const active =
    (selected === "" || requirements.some((x) => x.id === selected)
      ? selected
      : undefined) ??
    requirements.find((x) => x.blocking)?.id ??
    attention?.id ??
    requirements.find((x) => x.status !== "approved")?.id ??
    requirements[0]?.id;
  const Icon = frontIcons[p.status];
  const heading = id + "-title";
  return (
    <article
      className="if-safe-detail"
      id={id}
      tabIndex={-1}
      aria-labelledby={heading}
    >
      <header className="if-safe-banner">
        <div className="if-section">
          <span>
            <HardHat size={19} />
            {p.discipline} · {workStates[p.work_state]}
          </span>
          <button
            type="button"
            onClick={() => onFocus(!focused)}
            aria-expanded={focused}
          >
            {focused ? (
              <>
                <ArrowLeft size={17} />
                Voltar às frentes
              </>
            ) : (
              <>
                <Maximize2 size={16} />
                Ampliar ficha
              </>
            )}
          </button>
        </div>
        <h2 id={heading}>{p.work}</h2>
        <div className="if-inline">
          <span>
            <MapPin size={16} />
            {p.place} · {p.sector}
          </span>
          <span>
            <CalendarDays size={16} />
            {p.due ? "Até " + stamp(p.due) : "Sem prazo"}
          </span>
        </div>
      </header>
      <div className="if-safe-party">
        <Building2 size={19} />
        <div>
          <small>Prestador</small>
          <strong>{p.supplier ?? "A vincular na obra"}</strong>
        </div>
        <Link
          to={s.href("obras/" + p.work_id)}
          onClick={onLeave}
          state={{ infraOrigin: "seguranca-do-trabalho" }}
          className="if-text"
        >
          Abrir obra
          <ArrowRight size={16} />
        </Link>
      </div>
      <div className="if-safe-check">
        <div className="if-safe-verdict" data-state={p.status}>
          <span>
            <Icon size={24} />
          </span>
          <div>
            <strong>{scopeStatuses[p.status]}</strong>
            <p>
              {!requirements.length
                ? "Sem exigências vigentes para esta frente em " +
                  stamp(date) +
                  "."
                : !p.supplier_id
                  ? "Vincule um prestador à obra para receber os documentos."
                  : notes.length
                    ? notes.join(" · ")
                    : "Conferência de " +
                      stamp(date) +
                      ". A autorização do serviço é separada."}
            </p>
          </div>
        </div>
        {!!requirements.length && (
          <>
            <div className="if-safe-progress">
              <span>
                <ListChecks size={18} />
                Documentos
              </span>
              <strong>
                {approved} de {requirements.length}{" "}
                {requirements.length === 1 ? "conferido" : "conferidos"}
              </strong>
              <progress
                max={requirements.length}
                value={approved}
                aria-label="Documentos conferidos"
              />
            </div>
            <div className="if-safe-documents">
              {requirements.map((item) => (
                <Requirement
                  key={item.id}
                  item={item}
                  pair={p}
                  date={date}
                  reviewers={reviewers}
                  open={active === item.id}
                  toggle={() => choose(active === item.id ? "" : item.id)}
                />
              ))}
            </div>
          </>
        )}
        <div className="if-section if-safe-footer">
          <button
            type="button"
            className={requirements.length ? "if-link" : "if-blue"}
            onClick={onMatrix}
          >
            <Files size={17} />
            Consultar matriz
            <ChevronRight size={15} />
          </button>
          {(notes.length > 0 || !requirements.length) && (
            <small>
              <Info size={16} />A conferência documental não autoriza o serviço.
            </small>
          )}
        </div>
      </div>
    </article>
  );
}
