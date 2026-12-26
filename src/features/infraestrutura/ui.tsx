import { formValues } from "./forms";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
  type HTMLInputTypeAttribute,
  type ComponentType,
} from "react";
import {
  AlertCircle,
  CloudUpload,
  History,
  Save,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  LoaderCircle,
  RefreshCw,
  X,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { motion, useReducedMotion } from "motion/react";
import { errorText } from "./api";
import { type Option, type Params, type Receipt } from "./domain";
import { useOperation, useRead, useScope } from "./scope";

type Icon = ComponentType<{ size?: number; className?: string }>;
export function Loading({
  children = "Consultando registros…",
}: {
  children?: ReactNode;
}) {
  return (
    <div className="if-feedback" role="status" aria-busy="true">
      <LoaderCircle size={19} className="if-spin" />
      {children}
    </div>
  );
}
export function Failure({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  return (
    <div className="if-feedback if-negative" role="alert">
      <AlertCircle size={20} />
      <span>{errorText(error)}</span>
      {retry && (
        <button type="button" onClick={retry}>
          <RefreshCw size={16} />
          Tentar novamente
        </button>
      )}
    </div>
  );
}
export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="if-empty">
      <ClipboardList size={23} />
      <div>
        <strong>{title}</strong>
        {children && <p>{children}</p>}
      </div>
      {action}
    </div>
  );
}
export function Resource<T>({
  query,
  children,
}: {
  query: {
    isPending: boolean;
    error: unknown;
    refetch: () => void;
    value: T | undefined;
  };
  children: (value: T) => ReactNode;
}) {
  if (query.error && query.value == null)
    return <Failure error={query.error} retry={query.refetch} />;
  if (query.isPending || query.value === undefined) return <Loading />;
  return (
    <>
      {query.error && <Failure error={query.error} retry={query.refetch} />}
      {children(query.value)}
    </>
  );
}
export function Panel({
  title,
  icon: Icon,
  aside,
  children,
  className = "",
}: {
  title: string;
  icon?: Icon;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"if-panel " + className}>
      <header className="if-section">
        <h2>
          {Icon && <Icon size={20} />}
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
export function Fold({
  title,
  icon: Icon = ClipboardList,
  children,
  open = false,
}: {
  title: string;
  icon?: Icon;
  children: ReactNode;
  open?: boolean;
}) {
  const [expanded, set] = useState(open);
  return (
    <details
      className="if-fold"
      open={expanded}
      onToggle={(e) => set(e.currentTarget.open)}
    >
      <summary>
        <Icon size={18} />
        {title}
        <ChevronDown className="if-drop" size={18} />
      </summary>
      {expanded && <div className="if-stack">{children}</div>}
    </details>
  );
}
export function Modal({
  title,
  open,
  onOpenChange,
  trigger,
  children,
  wide = false,
  desk = false,
}: {
  title: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  desk?: boolean;
}) {
  const reduce = useReducedMotion();
  const titleRef = useRef<HTMLHeadingElement>(null),
    returnTo = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="if-veil" />
        <Dialog.Content
          className={
            "infra if-modal" +
            (wide ? " if-wide" : "") +
            (desk ? " if-desk" : "")
          }
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            returnTo.current =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
            if (matchMedia("(pointer:coarse)").matches) {
              event.preventDefault();
              titleRef.current?.focus({ preventScroll: true });
            }
          }}
          onCloseAutoFocus={(event) => {
            // Safari may keep body focused after a touch/click. When this
            // dialog has a trigger, Radix restores that exact control.
            if (!trigger && returnTo.current?.isConnected) {
              event.preventDefault();
              returnTo.current.focus({ preventScroll: true });
            }
          }}
        >
          <div className="if-modal-head">
            <Dialog.Title ref={titleRef} tabIndex={-1}>
              {title}
            </Dialog.Title>
            <Dialog.Close className="if-icon" aria-label="Fechar">
              <X size={20} />
            </Dialog.Close>
          </div>
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.15 }}
            className="if-modal-content"
          >
            {children}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export type FieldProps = {
  label: string;
  name: string;
  optional?: boolean;
  type?: HTMLInputTypeAttribute | "textarea";
  options?: Record<string, string> | Option[];
  value?: string | number | boolean | null;
  min?: string | number;
  max?: string | number;
  step?: number | string;
  hint?: string;
  wide?: boolean;
  placeholder?: string;
  onChange?: (v: string) => void;
  maxLength?: number;
  autoComplete?: string;
  readOnly?: boolean;
  rows?: number;
  disabled?: boolean;
  inputMode?: "text" | "tel" | "decimal" | "numeric" | "email" | "url";
};
type Editable = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
function validationText(field: Editable) {
  const v = field.validity;
  if (v.valid) return "";
  if (v.valueMissing)
    return field.type === "checkbox"
      ? "Marque para confirmar."
      : field instanceof HTMLSelectElement
        ? "Selecione uma opção."
        : "Preencha este campo.";
  if (v.typeMismatch && field.type === "email")
    return "Informe o e-mail completo.";
  if (v.badInput) return "Confira o número informado.";
  if (field instanceof HTMLInputElement) {
    if (v.rangeUnderflow) return "Mínimo permitido · " + field.min;
    if (v.rangeOverflow) return "Máximo permitido · " + field.max;
    if (v.stepMismatch)
      return "Use incrementos de " + field.step.replace(".", ",") + ".";
  }
  return field.validationMessage;
}
export function Field({
  label,
  name,
  optional,
  type = "text",
  options,
  value,
  min,
  max,
  step,
  hint,
  wide,
  placeholder,
  onChange,
  maxLength,
  autoComplete,
  readOnly,
  rows = 3,
  disabled,
  inputMode,
}: FieldProps) {
  const id = useId(),
    [error, show] = useState("");
  const common = {
    id,
    name,
    disabled,
    required: !optional,
    "aria-invalid": !!error || undefined,
    "aria-describedby": error || hint ? id + "-msg" : undefined,
    onInvalid: (e: { currentTarget: Editable }) =>
      show(validationText(e.currentTarget)),
    onBlur: (e: { currentTarget: Editable }) => {
      if (e.currentTarget.value) show(validationText(e.currentTarget));
    },
    onChange: (e: { currentTarget: Editable }) => {
      if (error) show(validationText(e.currentTarget));
      onChange?.(e.currentTarget.value);
    },
  };
  const message = (error || hint) && (
    <small id={id + "-msg"} className={error ? "if-error-text" : undefined}>
      {error || hint}
    </small>
  );
  if (type === "checkbox")
    return (
      <label className="if-check">
        <input {...common} type="checkbox" defaultChecked={Boolean(value)} />
        <span>
          {label}
          {message}
        </span>
      </label>
    );
  const defaultValue = value == null ? undefined : String(value);
  return (
    <label
      className={"if-field" + (wide || type === "textarea" ? " if-span" : "")}
      htmlFor={id}
    >
      <span>
        {label}
        {optional && <small> · opcional</small>}
      </span>
      {options ? (
        <select {...common} defaultValue={defaultValue}>
          <option value="">{placeholder || "Selecione"}</option>
          {(Array.isArray(options)
            ? options
            : Object.entries(options).map(([id, label]) => ({ id, label }))
          ).map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea
          {...common}
          defaultValue={defaultValue}
          placeholder={placeholder}
          maxLength={maxLength ?? 1200}
          rows={rows}
          readOnly={readOnly}
        />
      ) : (
        <input
          {...common}
          defaultValue={defaultValue}
          inputMode={inputMode}
          readOnly={readOnly}
          type={type}
          autoComplete={autoComplete}
          placeholder={placeholder}
          min={type === "number" ? (min ?? 0) : min}
          max={max}
          step={step}
          maxLength={maxLength ?? 200}
        />
      )}
      {message}
    </label>
  );
}
export function Pager({
  offset,
  total,
  limit,
  set,
}: {
  offset: number;
  total: number;
  limit: number;
  set: (offset: number) => void;
}) {
  if (total <= limit && !offset) return null;
  return (
    <nav className="if-pager" aria-label="Paginação">
      <button
        type="button"
        disabled={!offset}
        onClick={() => set(Math.max(0, offset - limit))}
      >
        <ChevronLeft size={17} />
        Anterior
      </button>
      <span>
        {offset + 1}–{Math.min(offset + limit, total)} de {total}
      </span>
      <button
        type="button"
        disabled={offset + limit >= total}
        onClick={() => set(offset + limit)}
      >
        Próxima
        <ChevronRight size={17} />
      </button>
    </nav>
  );
}
type Draft = { values?: Record<string, string>; version?: unknown };
function draftable(form: HTMLFormElement) {
  // Never restore an approval, a file, a hidden identity or a checked box.
  return [
    ...form.querySelectorAll<Editable>(
      "input[name],textarea[name],select[name]",
    ),
  ].filter(
    (el) =>
      !el.disabled &&
      !el.matches(
        "[readonly],[type=checkbox],[type=radio],[type=hidden],[type=file],[type=password], [data-no-draft]",
      ),
  );
}
function draftValues(form: HTMLFormElement) {
  return Object.fromEntries(draftable(form).map((el) => [el.name, el.value]));
}
function applyDraft(form: HTMLFormElement, fields: Draft) {
  const values = fields.values;
  if (!values) return;
  const restored = new Set<Editable>();
  function restore() {
    for (const el of draftable(form)) {
      if (restored.has(el) || !Object.hasOwn(values!, el.name)) continue;
      const value = values![el.name];
      if (
        el instanceof HTMLSelectElement &&
        ![...el.options].some((x) => x.value === value)
      )
        continue;
      const prototype =
        el instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : el instanceof HTMLInputElement
            ? HTMLInputElement.prototype
            : HTMLTextAreaElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(el, value);
      el.dispatchEvent(
        new Event(el instanceof HTMLSelectElement ? "change" : "input", {
          bubbles: true,
        }),
      );
      restored.add(el);
    }
  }
  restore();
  // Selecting a service reveals service-specific fields on the following render.
  requestAnimationFrame(restore);
}
type FormProps = {
  action: string;
  params?: Params;
  submit: string;
  children?: ReactNode;
  after?: (receipt: Receipt) => void;
  prepare?: (d: Params, form: HTMLFormElement) => Promise<Params> | Params;
  review?: string;
  reviewKey?: string;
  className?: string;
  disabled?: boolean;
  draftKey?: string;
  onDraft?: (values: Record<string, string>) => void;
};
export function Form({
  action,
  params,
  submit,
  children,
  after,
  prepare,
  review,
  reviewKey,
  className = "",
  disabled = false,
  draftKey,
  onDraft,
}: FormProps) {
  const op = useOperation(),
    busy = useRef(false),
    draft = useOperation();
  const storage = useRead<Draft | null>("draft", { key: draftKey }, !!draftKey);
  const [validation, setValidation] = useState<string>(),
    [processing, setProcessing] = useState(false);
  const [saved, markSaved] = useState(""),
    [pinned, pin] = useState(params?.version);
  const activeDraft = useRef(false);
  const version = pinned ?? params?.version;
  const changed =
    version != null && params?.version != null && version !== params.version;
  const previous = storage.value;
  const canResume = !!previous?.values;
  const canSave = draftKey && !processing && !draft.pending;
  const formRef = useRef<HTMLFormElement>(null);
  const error = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (validation || op.error || draft.error) {
      error.current?.focus({ preventScroll: true });
      error.current?.scrollIntoView({ block: "center" });
    }
  }, [validation, op.error, draft.error]);
  async function save() {
    if (!canSave || !formRef.current) return;
    const values = draftValues(formRef.current);
    if (!Object.values(values).some(Boolean)) {
      markSaved("Preencha um campo antes de salvar.");
      return;
    }
    const result = await draft.run(
      "draft",
      { key: draftKey, fields: { version, values } },
      { quiet: true },
    );
    if (result) {
      activeDraft.current = true;
      markSaved("Rascunho salvo no servidor.");
      void storage.refetch();
    }
  }
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (busy.current || changed || draft.pending || disabled) return;
    busy.current = true;
    const form = e.currentTarget;
    setValidation(undefined);
    setProcessing(true);
    try {
      const body = {
        ...formValues(form),
        ...params,
        ...(version != null ? { version } : {}),
      };
      const result = await op.run(
        action,
        prepare ? await prepare(body, form) : body,
      );
      if (result) {
        form.reset();
        pin(undefined);
        if (draftKey && activeDraft.current) {
          activeDraft.current = false;
          markSaved("");
          await draft.run(
            "draft",
            { key: draftKey, fields: {} },
            { quiet: true },
          );
          void storage.refetch();
        }
        after?.(result);
      }
    } catch (e) {
      setValidation(errorText(e));
    } finally {
      busy.current = false;
      setProcessing(false);
    }
  }
  const locked = disabled || processing || draft.pending || changed;
  return (
    <form
      ref={formRef}
      onSubmit={send}
      className={"if-form " + className}
      onChange={(e) => {
        if (pinned == null && params?.version != null) pin(params.version);
        if (saved) markSaved("");
        // A review belongs to the current choice and its unedited fields.
        if (reviewKey) {
          const check = e.currentTarget.elements.namedItem("confirmed");
          if (
            check instanceof HTMLInputElement &&
            e.nativeEvent.target !== check
          )
            check.checked = false;
        }
      }}
      aria-busy={processing || draft.pending || undefined}
    >
      {draftKey && canResume && (
        <div className="if-section if-span if-resume">
          <small>
            <History size={16} /> Rascunho anterior
          </small>
          <button
            type="button"
            className="if-link"
            disabled={processing || draft.pending}
            onClick={() => {
              if (!formRef.current || !previous?.values) return;
              activeDraft.current = true;
              onDraft?.(previous.values);
              applyDraft(formRef.current, previous);
              markSaved(
                previous.version != null && previous.version !== version
                  ? "O registro mudou. Confira o rascunho com a versão atual."
                  : "Confira os campos e os anexos.",
              );
            }}
          >
            Retomar rascunho
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      {storage.error && draftKey && (
        <p className="if-alert" role="alert">
          Rascunho indisponível.{" "}
          <button type="button" onClick={() => storage.refetch()}>
            Tentar novamente
          </button>
        </p>
      )}
      {children}
      {review && (
        <Field
          key={reviewKey}
          label={review}
          type="checkbox"
          name="confirmed"
        />
      )}
      {changed && (
        <p className="if-alert" role="alert">
          <AlertCircle size={18} />O registro mudou enquanto você preenchia.
          Guarde suas alterações e reabra a ficha para conferir a versão atual.
        </p>
      )}
      {(validation || op.error || draft.error) && (
        <div
          ref={error}
          tabIndex={-1}
          className={"if-feedback " + (op.waiting ? "if-alert" : "if-negative")}
          role="alert"
        >
          {op.waiting ? <CloudUpload size={19} /> : <AlertCircle size={19} />}
          <span>{validation || op.error || draft.error}</span>
        </div>
      )}
      {saved && (
        <small className="if-span" role="status">
          {saved}
        </small>
      )}
      <div className="if-actions if-span">
        {draftKey && (
          <button type="button" disabled={!canSave} onClick={save}>
            <Save size={18} />
            {draft.pending ? "Salvando…" : "Salvar rascunho"}
          </button>
        )}
        <button className="if-primary" disabled={locked} type="submit">
          {processing ? (
            <>
              <LoaderCircle size={18} className="if-spin" />
              Enviando…
            </>
          ) : op.waiting ? (
            <>
              <RefreshCw size={18} />
              Retomar envio
            </>
          ) : (
            <>
              {review ? <Check size={18} /> : <ArrowRight size={18} />}
              {submit}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
export function Action({
  title,
  button,
  icon: Icon,
  primary,
  ...props
}: Omit<Parameters<typeof Form>[0], "submit"> & {
  title: string;
  button?: string;
  icon?: Icon;
  primary?: boolean;
}) {
  const [open, set] = useState(false);
  return (
    <Modal
      title={title}
      open={open}
      onOpenChange={set}
      trigger={
        <button
          type="button"
          disabled={props.disabled}
          className={primary ? "if-primary" : ""}
        >
          {Icon && <Icon size={18} />}
          {title}
        </button>
      }
    >
      <Form
        {...props}
        submit={button || title}
        after={(r) => {
          set(false);
          props.after?.(r);
        }}
      />
    </Modal>
  );
}

export function PageHeader({
  title,
  children,
  search,
  styleName = "",
}: {
  title: string;
  children?: ReactNode;
  search?: ReactNode;
  styleName?: string;
}) {
  const { tools } = useScope();
  return (
    <header className={"if-operation-head " + styleName}>
      <div className="if-operation-title">
        <h1>{title}</h1>
      </div>
      {search && <div className="if-operation-search">{search}</div>}
      {children && <div className="if-operation-actions">{children}</div>}
      {tools}
    </header>
  );
}
