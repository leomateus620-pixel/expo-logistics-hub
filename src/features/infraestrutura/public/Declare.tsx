import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Download,
  FileText,
  LoaderCircle,
  Save,
  ShieldCheck,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { Shell, Access, Revalidating } from "./Shell";
import {
  useRestrictedLink,
  usePublicAction,
  type RestrictedSession,
} from "./access";
import { external, errorText } from "../api";
import { prepareFile } from "../files";
import { Failure, Field, Loading } from "../ui";
import { formValues, rowData } from "../forms";
import { Lines } from "../rows";
import { number, stamp, type Params, type Receipt } from "../domain";
import {
  downloadDeclaration,
  milliwatts,
  power,
  powerSum,
  wattsLabel,
  type Declaration,
} from "../network/load";
import "../network/network.css";

type Stored = Params & { items: Params[] };
type Draft = { version: number; at?: string; fields: Stored };
interface Invitation {
  edition: number;
  code: string;
  place: string;
  sector: string;
  operator: string;
  version: number;
  submitted: boolean;
  term_id?: string;
  term?: string;
  term_version?: number;
  draft?: Draft;
}
const cols = [
  "name",
  "quantity",
  "power",
  "unit",
  "plate",
  "voltage",
  "simultaneous",
];
function capture(form: HTMLFormElement): Stored {
  const d = formValues(form);
  const items = rowData(d, "item", cols);
  return { ...d, items };
}
function LoadItem({ name, row }: { name: (k: string) => string; row: Params }) {
  const value = (key: string) => String(row[key] ?? "");
  return (
    <>
      <Field
        label="Equipamento"
        name={name("name")}
        value={value("name")}
        maxLength={120}
        wide
      />
      <div className="if-load-units if-span">
        <Field
          label="Quantidade"
          name={name("quantity")}
          type="number"
          inputMode="numeric"
          min={1}
          max={99999}
          step={1}
          value={value("quantity")}
        />
        <Field
          label="Potência unitária"
          name={name("power")}
          type="number"
          inputMode="decimal"
          min={0.001}
          max={999999999.999}
          step={0.001}
          value={value("power")}
          optional
        />
        <Field
          label="Unidade"
          name={name("unit")}
          options={{ W: "W", kW: "kW" }}
          value={value("unit") || "W"}
        />
      </div>
      <p className="if-line-total if-span">
        <span>Subtotal</span>
        <b>{wattsLabel(milliwatts(row))}</b>
      </p>
      <details className="if-span if-fold">
        <summary>
          <FileText size={17} />
          Dados de placa
          <ChevronDown className="if-drop" size={17} />
        </summary>
        <div className="if-form">
          <Field
            label="Tensão informada"
            name={name("voltage")}
            maxLength={80}
            value={value("voltage")}
            optional
          />
          <Field
            label="Uso simultâneo"
            name={name("simultaneous")}
            options={{ true: "Sim", false: "Não" }}
            value={value("simultaneous")}
            optional
          />
          <Field
            label="Outros dados de placa"
            name={name("plate")}
            maxLength={300}
            value={value("plate")}
            optional
            wide
          />
        </div>
      </details>
    </>
  );
}
function Total({ items }: { items: Params[] }) {
  const { partial, total } = powerSum(items);
  return (
    <div className="if-load-total" data-partial={partial} aria-live="polite">
      <small>
        <Zap size={16} />
        Potência instalada declarada
      </small>
      <b className="if-load-number">{wattsLabel(total)}</b>
      {partial && (
        <p>
          <TriangleAlert size={16} /> Incompleta · Confira a quantidade e a
          potência de cada linha.
        </p>
      )}
    </div>
  );
}
function ReceiptView({
  session,
  renew,
}: {
  session: string;
  renew: () => void;
}) {
  const [receipt, set] = useState<Declaration>(),
    [error, fail] = useState<unknown>();
  useEffect(() => {
    let live = true;
    external<Declaration>("load_receipt", session)
      .then((r) => {
        if (live) set(r);
      })
      .catch((e) => {
        if (live) fail(e);
      });
    return () => {
      live = false;
    };
  }, [session]);
  if (error) return <Failure error={error} retry={renew} />;
  if (!receipt) return <Loading>Conferindo a versão recebida…</Loading>;
  return (
    <>
      <div className="if-receipt" role="status">
        <ShieldCheck size={26} />
        <strong>
          {receipt.accepted_at ? "Declaração recebida" : "Rascunho recebido"}
        </strong>
        <p>
          Versão {receipt.version} · {stamp(receipt.at)}
        </p>
      </div>
      <b>
        {receipt.code} · {receipt.place}
      </b>
      <p>
        {power(receipt.watts)}
        {receipt.partial ? " · Incompleta" : ""}
      </p>
      <p>
        {receipt.accepted_at
          ? "A equipe vai revisar os dados da instalação."
          : "A equipe vai conferir as pendências antes do aceite."}
      </p>
      <button
        className="if-primary"
        onClick={() => downloadDeclaration(receipt).catch(fail)}
      >
        <Download size={18} />
        Baixar {receipt.accepted_at ? "comprovante" : "rascunho"} PDF
      </button>
      <small>
        Guarde o link privado. Para retificar, solicite um novo convite à
        Infraestrutura.
      </small>
    </>
  );
}
const firstLine = { quantity: "1", unit: "W" };
function DeclarationForm({
  access,
  info,
  renew,
  finish,
}: {
  access: RestrictedSession;
  info: Invitation;
  renew: () => void;
  finish: () => void;
}) {
  const { session } = access;
  const [restored, resume] = useState<Draft>(),
    [local, cache] = useState<Draft>(),
    [draftVersion, record] = useState(info.draft?.version ?? 0);
  // A renewal can reveal a newer draft from a different session. Preserve
  // local edits and the expected version until the declarant elects to resume.
  const latest =
    local && local.version > (info.draft?.version ?? 0) ? local : info.draft;
  const initial = restored?.fields;
  const [rows, setRows] = useState<Params[]>([firstLine]),
    [review, show] = useState<Stored>();
  const [message, note] = useState(""),
    [progress, mark] = useState(0),
    [sending, start] = useState(false),
    [saved, confirm] = useState<number>();
  const form = useRef<HTMLFormElement>(null),
    first = useRef<HTMLHeadingElement>(null),
    summary = useRef<HTMLHeadingElement>(null);
  const upload = useRef<{ file: File; id?: string; key: string }>(undefined),
    lock = useRef(false);
  const action = usePublicAction(access),
    draft = usePublicAction(access);
  const unchanged = saved !== undefined && saved === latest?.version;
  const changed = () => confirm(undefined);
  const incomplete = powerSum(review?.items ?? rows).partial,
    formal = !!info.term && !incomplete;
  const save = async () => {
    if (!form.current) return;
    const fields = capture(form.current);
    const r = await draft.run("load_draft", session, {
      fields,
      version: draftVersion,
    });
    if (r?.version) {
      record(r.version);
      cache({ version: r.version, fields });
      if (
        form.current &&
        JSON.stringify(capture(form.current)) === JSON.stringify(fields)
      )
        confirm(r.version);
    }
  };
  const editing = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = capture(e.currentTarget);
    show(data);
    note("");
    requestAnimationFrame(() => {
      summary.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
  };
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!review || lock.current || !access.current()) return;
    const confirmValues = formValues(e.currentTarget);
    lock.current = true;
    start(true);
    note("");
    try {
      const photo =
        form.current?.querySelector<HTMLInputElement>("input[type=file]")
          ?.files?.[0];
      if (photo) {
        if (upload.current?.file !== photo)
          upload.current = { file: photo, key: crypto.randomUUID() };
        if (!upload.current.id) {
          const data = await prepareFile(
            photo,
            "load",
            "Placa do equipamento",
            mark,
          );
          if (!access.current()) return;
          upload.current.id = (
            await external<Receipt>(
              "public_file",
              session,
              data,
              upload.current.key,
            )
          ).id;
        }
      }
      const result = await action.run("submit_load", session, {
        ...review,
        ...confirmValues,
        term_id: info.term_id,
        version: info.version,
        file_id: photo ? upload.current?.id : undefined,
      });
      if (result && access.current()) finish();
    } catch (e) {
      note(errorText(e));
    } finally {
      lock.current = false;
      start(false);
      mark(0);
    }
  };
  return (
    <>
      <div className="if-hero">
        <span>
          {info.sector} · {info.code}
        </span>
        <h2>{info.place}</h2>
        <p>
          {info.operator} · Versão {info.version}
        </p>
      </div>
      {access.scope !== access.revision && (
        <small role="status">
          Acesso revalidado. Confira os dados antes de confirmar.
        </small>
      )}
      <form
        className="if-stack"
        key={"equipment-" + (restored?.version ?? 0)}
        ref={form}
        onSubmit={editing}
        hidden={!!review}
        onChange={changed}
      >
        <h2 className="if-load-review" tabIndex={-1} ref={first}>
          Equipamentos
        </h2>
        {latest && !unchanged && latest.version !== restored?.version && (
          <button
            type="button"
            disabled={draft.pending}
            onClick={() => {
              const list = latest.fields.items;
              setRows(
                Array.isArray(list) &&
                  list.length &&
                  list.every((x) => x && typeof x === "object")
                  ? list
                  : [firstLine],
              );
              upload.current = undefined;
              record(latest.version);
              resume(latest);
            }}
          >
            Retomar rascunho{latest.at ? " · " + stamp(latest.at) : ""}
          </button>
        )}
        <Lines
          prefix="item"
          legend="Equipamento"
          add="Adicionar equipamento"
          initial={rows}
          duplicate
          onChange={(next) => {
            changed();
            setRows(next);
          }}
        >
          {(name, row) => <LoadItem name={name} row={row} />}
        </Lines>
        <Total items={rows} />
        <label className="if-field">
          <span>Foto da placa · opcional</span>
          <input type="file" accept="image/*" capture="environment" />
        </label>
        <div className="if-grid">
          <Field
            type="checkbox"
            label="Preciso de água"
            name="water"
            optional
            value={!!initial?.water}
          />
          <Field
            type="checkbox"
            label="Preciso de esgoto"
            name="sewage"
            optional
            value={!!initial?.sewage}
          />
        </div>
        <Field
          type="textarea"
          name="notes"
          label="Observações"
          maxLength={1500}
          optional
          value={String(initial?.notes ?? "")}
        />
        <h2>Quem declara</h2>
        <div className="if-form">
          <Field
            label="Empresa"
            name="company"
            autoComplete="organization"
            value={String(initial?.company ?? info.operator)}
          />
          <Field
            label="Nome completo"
            name="declarant"
            autoComplete="name"
            value={String(initial?.declarant ?? "")}
          />
          <Field
            label="WhatsApp com DDD"
            name="phone"
            type="tel"
            autoComplete="tel"
            value={String(initial?.phone ?? "")}
          />
          <Field
            label="E-mail"
            name="email"
            type="email"
            autoComplete="email"
            value={String(initial?.email ?? "")}
          />
        </div>
        {unchanged && (
          <small role="status">
            Rascunho salvo. Abra o mesmo convite para continuar. Anexe a foto
            novamente ao retomar.
          </small>
        )}
        {draft.error && (
          <div role="alert" className="if-negative">
            <p>{draft.error}</p>
            <button type="button" onClick={renew}>
              Revalidar acesso
            </button>
          </div>
        )}
        <div className="if-actions">
          <button type="button" disabled={draft.pending} onClick={save}>
            <Save size={17} />
            Salvar rascunho
          </button>
          <button className="if-primary" disabled={draft.pending}>
            Revisar declaração
            <ArrowRight size={17} />
          </button>
        </div>
      </form>
      {review && (
        <form
          key={"review-" + access.revision}
          className="if-stack"
          onSubmit={send}
        >
          <div>
            <h2 tabIndex={-1} ref={summary} className="if-load-review">
              Conferir declaração
            </h2>
            <small>
              {info.code} · {info.place}
            </small>
          </div>
          {review.items.map((x, i) => (
            <div className="if-section" key={i}>
              <div>
                <b>{String(x.name)}</b>
                <p>
                  {String(x.quantity)} ×{" "}
                  {x.power
                    ? number(Number(x.power), 3) + " " + String(x.unit)
                    : "A informar"}
                </p>
              </div>
              <b>{wattsLabel(milliwatts(x))}</b>
            </div>
          ))}
          <Total items={review.items} />
          <p>
            Água · {review.water ? "Sim" : "Não"} &nbsp; Esgoto ·{" "}
            {review.sewage ? "Sim" : "Não"}
          </p>
          <p>
            {String(review.company)} · {String(review.declarant)}
            <br />
            {String(review.phone)} · {String(review.email)}
          </p>
          {formal ? (
            <>
              <h3>Termo · Versão {info.term_version}</h3>
              <div className="if-data-block">{info.term}</div>
              <Field
                type="checkbox"
                name="accepted"
                label="Li e aceito esta versão do termo."
              />
            </>
          ) : (
            <p className="if-alert">
              {!info.term
                ? "A comissão ainda não publicou o termo."
                : "Há equipamentos com potência pendente."}{" "}
              Os dados serão recebidos como rascunho.
            </p>
          )}
          <Field
            type="checkbox"
            name="confirmed"
            label="Conferi o ponto, os equipamentos e os dados de contato."
          />
          {progress > 0 && (
            <progress
              max="100"
              value={progress}
              aria-label="Preparação da foto"
            />
          )}
          {(message || action.error) && (
            <div className="if-negative" role="alert">
              <p>{message || action.error}</p>
              <button
                type="button"
                disabled={sending}
                onClick={() => {
                  note("");
                  renew();
                }}
              >
                Revalidar acesso
              </button>
            </div>
          )}
          <div className="if-actions">
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                show(undefined);
                requestAnimationFrame(() => first.current?.focus());
              }}
            >
              <ArrowLeft size={17} />
              Corrigir
            </button>
            <button className="if-primary" disabled={sending}>
              {sending ? (
                <LoaderCircle className="if-spin" size={18} />
              ) : (
                <Check size={17} />
              )}
              {formal ? "Confirmar declaração" : "Enviar para conferência"}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
export default function Declare() {
  const link = useRestrictedLink<Invitation>("load_form"),
    access = link.state;
  return access?.form ? (
    <Shell title="Declaração de carga" restricted edition={access.form.edition}>
      <Revalidating link={link}>
        <LoadInvitation
          key={access.scope}
          access={access}
          info={access.form}
          renew={link.renew}
        />
      </Revalidating>
    </Shell>
  ) : (
    <Shell title="Declaração de carga" restricted>
      <Access link={link} invitation />
    </Shell>
  );
}
function LoadInvitation({
  access,
  info,
  renew,
}: {
  access: RestrictedSession;
  info: Invitation;
  renew: () => void;
}) {
  const [sent, finish] = useState(false);
  return sent || info.submitted ? (
    <ReceiptView key={access.revision} session={access.session} renew={renew} />
  ) : (
    <DeclarationForm
      access={access}
      info={info}
      finish={() => finish(true)}
      renew={renew}
    />
  );
}
