import {
  lazy,
  Suspense,
  useDeferredValue,
  useState,
  useImperativeHandle,
  useRef,
  useMemo,
  type Ref,
  type FormEvent,
} from "react";
import {
  ChevronDown,
  Eye,
  FilePenLine,
  Landmark,
  Link2,
  NotebookText,
  Paperclip,
  PenLine,
  Plus,
  Trash2,
} from "lucide-react";
import { useLocation } from "@/lib/app-router";
import { dateKey, type Place, type Ticket } from "../domain";
import { useRead, useScope } from "../scope";
import { Field, Form, Loading, Modal, Resource } from "../ui";

import { Lookup } from "../rows";
import type { Template } from "./Templates";
import { useFilePipeline } from "./pipeline";
import type { Letter, LetterFields, Attachment } from "./letterModel";
const Preview = lazy(() => import("./LetterPreview"));

function Locations({ value }: { value?: string }) {
  const q = useRead<Place[]>("locations");
  return (
    <Resource query={q}>
      {(rows) => (
        <Field
          label="Ponto do parque"
          name="location_id"
          optional
          value={value}
          options={rows.map((l) => ({
            id: l.id,
            label: l.code + " · " + l.label,
          }))}
        />
      )}
    </Resource>
  );
}
type Fields = Partial<LetterFields> & { reason?: string };
interface Draft {
  data: Fields;
  files: File[];
  attachments: Attachment[];
  version?: number;
}

function Editor({
  original,
  close,
  memory,
  snapshot,
  pipeline,
  discard,
}: {
  original?: Letter;
  close: () => void;
  memory?: Draft;
  snapshot: Ref<() => Draft | "busy" | undefined>;
  pipeline: ReturnType<typeof useFilePipeline>;
  discard: () => void;
}) {
  const { pathname } = useLocation();
  const s = useScope(),
    templates = useRead<Template[]>("templates", { kind: "letter" });
  const [preview, show] = useState(false),
    [files, add] = useState<File[]>(memory?.files ?? []),
    [attachments, select] = useState(
      memory?.attachments ?? original?.attachments ?? [],
    );
  const [initial] = useState<Fields>(
    memory?.data ??
      (original
        ? { ...original, reason: undefined }
        : { date: dateKey(new Date(s.serverAt)) }),
  );
  const [data, set] = useState<Fields>(initial);
  const [links, toggle] = useState(
    Boolean(initial.work_id || initial.request_id || initial.location_id),
  );
  const [base] = useState(memory?.version ?? original?.version);
  const dirty = useRef(Boolean(memory));
  const form = useRef<HTMLDivElement>(null);
  // Keep unsaved changes, including unsent attachments, only on this button.
  // A menu, user, edition or role change unmounts it. Private drafts are
  // persisted only when the author explicitly saves them through Form.
  useImperativeHandle(
    snapshot,
    () => () => {
      if (form.current?.querySelector("form[aria-busy=true]")) return "busy";
      return dirty.current
        ? { version: base, data, files, attachments }
        : undefined;
    },
    [data, files, attachments, base],
  );
  const stale = base !== original?.version;
  const approved = useMemo(
    () => templates.value?.filter((v) => v.approved_at) ?? [],
    [templates.value],
  );
  const entered = useDeferredValue(data);
  const copy = useMemo<Partial<LetterFields>>(
    () => ({
      ...entered,
      number: original?.number,
      signed_file_id: undefined,
      issued_at: undefined,
      template: approved.find((t) => t.id === entered.template_id),
      attachments: [
        ...attachments,
        ...files.map((f, i): Attachment => ({
          id: "file" + i,
          caption: f.name.slice(0, 160),
          mime: f.type,
        })),
      ],
    }),
    [entered, original?.number, approved, attachments, files],
  );
  const onEdit = (e: FormEvent<HTMLDivElement>) => {
    const el = e.target;
    if (
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement
    ) {
      if (!el.form || !el.name || el.type === "file") return;
      dirty.current = true;
      const name = el.name,
        value = el.value;
      set((old) => ({ ...old, [name]: value }));
    }
  };
  const revision =
    original &&
    ["issued", "sent", "answered", "closed"].includes(original.state);
  return (
    <div className="if-stack if-mail-edit">
      <div
        className="if-tabs if-edit-mode"
        role="group"
        aria-label="Modo de edição"
      >
        <button
          type="button"
          aria-pressed={!preview}
          onClick={() => show(false)}
        >
          <FilePenLine size={17} />
          Editar
        </button>
        <button type="button" aria-pressed={preview} onClick={() => show(true)}>
          <Eye size={17} />
          Prévia
        </button>
      </div>
      <div className="if-letter-editor" data-preview={preview}>
        <div onChange={onEdit} ref={form}>
          <Form
            action="letter"
            disabled={stale || !templates.value}
            params={
              original
                ? { id: original.id, version: original.version }
                : undefined
            }
            submit={original ? "Salvar revisão" : "Salvar minuta"}
            draftKey={"letter." + (original?.id ?? "new")}
            onDraft={(fields) => {
              dirty.current = true;
              set(fields);
              if (fields.request_id || fields.work_id || fields.location_id)
                toggle(true);
            }}
            prepare={async (d) => {
              if (attachments.length + files.length > 50)
                throw Error("O limite é de 50 anexos por ofício.");
              const ids = attachments.map((x) => x.id);
              for (const file of files)
                ids.push(
                  await pipeline.upload(
                    file,
                    "letter",
                    file.name.slice(0, 160),
                  ),
                );
              return {
                ...d,
                attachments: ids,
                work_id: data.work_id || undefined,
                request_id: data.request_id || undefined,
                location_id: data.location_id || undefined,
              };
            }}
            after={(r) => {
              close();
              s.letters.selected = r.id;
              s.letters.restore = true;
              if (!original || !pathname.endsWith("/" + r.id))
                s.navigate(s.href("oficios/" + r.id, s.filters));
            }}
          >
            {memory && (
              <div className="if-mail-resume if-span">
                <span role="status">
                  {stale
                    ? "O registro mudou. Guarde o rascunho e confira a versão atual."
                    : "Edição retomada nesta tela"}
                </span>
                <Modal
                  title="Descartar alterações locais?"
                  trigger={
                    <button type="button" className="if-link">
                      Descartar
                    </button>
                  }
                >
                  <div className="if-stack">
                    <p>
                      O rascunho salvo no servidor será mantido. As alterações e
                      os anexos desta tela serão removidos.
                    </p>
                    <button
                      className="if-danger"
                      type="button"
                      onClick={discard}
                    >
                      <Trash2 size={16} />
                      Descartar alterações locais
                    </button>
                  </div>
                </Modal>
              </div>
            )}
            <Resource query={templates}>
              {() =>
                approved.length ? (
                  <Field
                    name="template_id"
                    label="Modelo homologado"
                    placeholder="Manter como minuta"
                    wide
                    optional
                    value={initial.template_id}
                    options={approved.map((x) => ({
                      id: x.id,
                      label:
                        x.title +
                        " · v" +
                        x.version +
                        (x.id === approved[0]?.id ? " · Vigente" : ""),
                    }))}
                  />
                ) : (
                  <p className="if-mail-model">
                    <NotebookText size={17} />
                    Minuta sem modelo homologado
                  </p>
                )
              }
            </Resource>
            {data.template_id &&
              approved[0] &&
              data.template_id !== approved[0].id && (
                <p className="if-alert">
                  A emissão exige o modelo vigente, versão {approved[0].version}
                  . Confira a prévia antes de revisar.
                </p>
              )}
            {original && (
              <>
                <p className="if-hint">
                  {revision
                    ? "Retificação da versão emitida."
                    : "Nova versão da minuta."}{" "}
                  O histórico e o número serão mantidos.
                </p>
                <Field
                  name="reason"
                  value={memory?.data.reason}
                  label="Motivo da revisão"
                  wide
                  maxLength={600}
                />
              </>
            )}
            <h3 className="if-form-section">
              <Landmark size={18} />
              Endereçamento
            </h3>
            <Field name="agency" label="Órgão" value={initial.agency} />
            <Field
              name="department"
              label="Setor"
              optional
              value={initial.department}
            />
            <Field
              name="recipient"
              label="Destinatário"
              value={initial.recipient}
              wide
            />
            <Field name="city" label="Cidade" value={initial.city} />
            <Field
              name="date"
              label="Data do ofício"
              type="date"
              value={initial.date ?? dateKey(new Date(s.serverAt))}
            />
            <h3 className="if-form-section">
              <FilePenLine size={18} />
              Conteúdo do ofício
            </h3>
            <Field
              name="subject"
              label="Assunto"
              maxLength={500}
              value={initial.subject}
              wide
            />
            <Field
              name="request"
              label="Solicitação"
              type="textarea"
              rows={2}
              maxLength={5000}
              value={initial.request}
            />
            <Field
              name="place"
              label="Local"
              maxLength={300}
              value={initial.place}
            />
            <Field
              name="deadline"
              min={data.date}
              label="Prazo de resposta"
              optional
              type="date"
              value={initial.deadline}
            />
            <Field
              name="body"
              label="Texto do ofício"
              type="textarea"
              rows={6}
              maxLength={40000}
              value={initial.body}
            />
            <h3 className="if-form-section">
              <PenLine size={18} />
              Assinatura e anexos
            </h3>
            <Field
              name="signatory"
              label="Signatário autorizado"
              value={initial.signatory}
              wide
            />
            <div className="if-span if-stack">
              <button
                type="button"
                aria-expanded={links}
                onClick={() => toggle(!links)}
              >
                <Link2 size={17} />
                Vínculos operacionais
                <ChevronDown size={17} className="if-drop" />
              </button>
              <div className="if-stack" hidden={!links}>
                {(links ||
                  data.work_id ||
                  data.request_id ||
                  data.location_id) && (
                  <>
                    <Lookup
                      name="work_id"
                      label="Obra"
                      view="works"
                      optional
                      value={data.work_id}
                    />
                    {s.can("central", "technical", "audit") && (
                      <Lookup<Ticket>
                        name="request_id"
                        label="Demanda"
                        view="requests"
                        optional
                        value={data.request_id}
                        format={(t) => t.protocol + " · " + t.place}
                      />
                    )}
                    <Locations value={data.location_id} />
                  </>
                )}
              </div>
            </div>
            <label className="if-field if-span">
              <span>
                <Paperclip size={17} /> Anexos · opcional
              </span>
              <input
                type="file"
                multiple
                accept="image/*,application/pdf"
                onChange={(e) => {
                  const chosen = Array.from(e.currentTarget.files ?? []);
                  if (!chosen.length) return;
                  dirty.current = true;
                  add((items) => [...items, ...chosen]);
                  e.currentTarget.value = "";
                }}
              />
            </label>
            {files.map((f, i) => (
              <div className="if-mail-attachment if-span" key={f.name + i}>
                <span>{f.name}</span>
                <button
                  type="button"
                  aria-label={"Remover anexo " + f.name}
                  onClick={() => add(files.filter((_, j) => i !== j))}
                >
                  <Trash2 size={17} /> Remover
                </button>
              </div>
            ))}
            {attachments.map((item) => (
              <div className="if-span if-section" key={item.id}>
                <span>{item.caption}</span>
                <button
                  type="button"
                  onClick={() => {
                    dirty.current = true;
                    select(attachments.filter((a) => a.id !== item.id));
                  }}
                >
                  <Trash2 size={17} />
                  Retirar da revisão
                </button>
              </div>
            ))}
            {pipeline.progress > 0 && pipeline.progress < 100 && (
              <progress
                value={pipeline.progress}
                max={100}
                aria-label="Preparando anexo"
              />
            )}
            {pipeline.error && <p className="if-negative">{pipeline.error}</p>}
          </Form>
        </div>
        <div className="if-preview-column">
          <Suspense fallback={<Loading>Preparando a prévia…</Loading>}>
            <Preview source={copy} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
export function EditLetter({ letter }: { letter?: Letter }) {
  const [open, show] = useState(false),
    [memory, remember] = useState<Draft>();
  const snapshot = useRef<() => Draft | "busy" | undefined>(null);
  const pipeline = useFilePipeline();
  const close = () => {
    remember(undefined);
    show(false);
  };
  const title = letter
    ? ["issued", "sent", "answered", "closed"].includes(letter.state)
      ? "Retificar ofício"
      : "Editar minuta"
    : "Novo ofício";
  return (
    <Modal
      title={title}
      wide
      desk
      open={open}
      onOpenChange={(value) => {
        if (!value) {
          const unsaved = snapshot.current?.();
          if (unsaved === "busy") return;
          remember(unsaved);
        }
        show(value);
      }}
      trigger={
        <button type="button" className={letter ? "" : "if-primary"}>
          {letter ? <FilePenLine size={18} /> : <Plus size={18} />}
          {title}
        </button>
      }
    >
      <Editor
        original={letter}
        close={close}
        memory={memory}
        snapshot={snapshot}
        pipeline={pipeline}
        discard={close}
      />
    </Modal>
  );
}
