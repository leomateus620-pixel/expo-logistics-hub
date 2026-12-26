import type { Work, WorkDetail } from "./works/model";
import { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import {
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Columns2,
  Eye,
  FileType2,
  History,
  ImagePlus,
  Images,
  LayoutGrid,
  LockKeyhole,
  MapPin,
  Maximize2,
  MessageSquare,
  Plus,
  Rows3,
  ShieldCheck,
  Tag,
  UserRound,
  X,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { type Params, type Place, type Ticket, mapPath, stamp } from "./domain";
import { prepareFile } from "./files";
import { type Session, useScope, useRead, useOperation } from "./scope";
import { Finder } from "./Finder";
import { Lookup } from "./rows";
import { Empty, Field, Form, Modal, Pager, PageHeader, Resource } from "./ui";
import {
  type Album,
  type Evidence,
  canRevise,
  canWrite,
  categories,
  category,
  context,
  format,
  formats,
  isPhoto,
  size,
} from "./galleryModel";
import { Comparison, DownloadButton, Media, Thumbnail } from "./GalleryViewer";
import "./gallery.css";

export function FilePicker({
  onFile,
  label = "Anexo",
  photo = false,
  required = true,
  pdf = false,
}: {
  onFile: (f?: File) => void;
  label?: string;
  photo?: boolean;
  required?: boolean;
  pdf?: boolean;
}) {
  return (
    <label className="if-field if-span">
      <span>
        {photo ? <Camera size={18} /> : <ImagePlus size={18} />} {label}
      </span>
      <input
        type="file"
        accept={
          photo
            ? "image/*"
            : pdf
              ? "application/pdf"
              : "image/*,application/pdf"
        }
        capture={photo ? "environment" : undefined}
        required={required}
        onChange={(e) => onFile(e.currentTarget.files?.[0])}
      />
    </label>
  );
}
function WorkOrigin() {
  const [work, set] = useState<Work>();
  const q = useRead<WorkDetail>("work", { id: work?.id }, !!work);
  return (
    <>
      <Lookup<Work> view="works" label="Obra" name="work_id" choose={set} />
      {work && (
        <Resource query={q}>
          {(w) =>
            w.steps.length > 0 ? (
              <Field
                key={w.id}
                name="milestone_id"
                label="Etapa da obra"
                optional
                wide
                options={w.steps.map((t) => ({ id: t.id, label: t.title }))}
              />
            ) : null
          }
        </Resource>
      )}
    </>
  );
}
function Origin() {
  const [type, change] = useState("request_id"),
    locations = useRead<Place[]>("locations", {}, type === "location_id");
  return (
    <>
      <Field
        label="Vincular a"
        wide
        name="source"
        value={type}
        options={{
          request_id: "Demanda",
          work_id: "Obra",
          location_id: "Local",
        }}
        onChange={change}
      />
      {type === "request_id" ? (
        <Lookup<Ticket>
          key="requests"
          view="requests"
          label="Demanda"
          name="request_id"
          format={(t) => t.protocol + " · " + t.place}
        />
      ) : type === "work_id" ? (
        <WorkOrigin />
      ) : (
        <Resource query={locations}>
          {(rows) => (
            <Field
              name="location_id"
              label="Local"
              options={rows.map((x) => ({
                id: x.id,
                label: x.code + " · " + x.label,
              }))}
            />
          )}
        </Resource>
      )}
    </>
  );
}
export function Attach({
  target,
  kind = "photo",
  title = "Adicionar evidência",
  after,
  primary = false,
}: {
  target: Params;
  kind?: string;
  title?: string;
  primary?: boolean;
  after?: (id: string) => void;
}) {
  const op = useOperation(),
    [file, setFile] = useState<File>(),
    [progress, setProgress] = useState(0),
    [open, show] = useState(false);
  const [staged, remember] = useState<{
    file: File;
    id: string;
    caption: string;
    category: string;
  }>();
  const needsOrigin = !Object.keys(target).some(
    (k) => k.endsWith("_id") && target[k],
  );
  const close = () => {
    show(false);
    setProgress(0);
    setFile(undefined);
    remember(undefined);
  };
  return (
    <Modal
      title={title}
      trigger={
        <button
          type="button"
          className={primary ? "if-primary" : undefined}
          aria-label={title}
        >
          {primary ? <Plus size={18} /> : <ImagePlus size={18} />}
          {primary ? (
            <span>
              Adicionar<span className="if-ev-long"> evidência</span>
            </span>
          ) : (
            title
          )}
        </button>
      }
      open={open}
      onOpenChange={(v) => (v ? show(true) : close())}
    >
      <Form
        action="file_commit"
        className="if-ev-upload"
        submit="Vincular arquivo"
        prepare={async (d) => {
          if (!file) throw Error("Escolha o arquivo.");
          const source = String(d.source);
          const origin = needsOrigin
            ? {
                [source]: d[source],
                milestone_id: source === "work_id" ? d.milestone_id : undefined,
              }
            : target;
          if (needsOrigin && !d[source])
            throw Error("Selecione a origem do arquivo.");
          const caption = String(d.caption ?? "").trim();
          if (!caption) throw Error("Identifique a evidência.");
          const category = needsOrigin && source === "work_id" ? "work" : kind;
          let id =
            staged?.file === file &&
            staged.caption === caption &&
            staged.category === category
              ? staged.id
              : undefined;
          if (!id) {
            const result = await op.run(
              "file",
              {
                ...(await prepareFile(file, category, caption, setProgress)),
                ...(category === "work" ? origin : {}),
              },
              { quiet: true },
            );
            if (!result)
              throw Error(
                "Envio pendente. Mantenha esta tela aberta e tente de novo.",
              );
            id = result.id;
            remember({ id, file, caption, category });
          }
          return { ...origin, id };
        }}
        after={(r) => {
          close();
          after?.(r.id);
        }}
      >
        {needsOrigin && <Origin />}
        {target.previous_id != null && (
          <p className="if-hint">
            A versão anterior continuará disponível. O novo arquivo manterá os
            vínculos da origem.
          </p>
        )}
        <Field
          name="caption"
          label="Identificação da evidência"
          wide
          maxLength={160}
        />
        <FilePicker onFile={setFile} label="Imagem ou PDF de até 4 MB" />
        {progress > 0 && progress < 100 && (
          <progress
            value={progress}
            max={100}
            aria-label="Preparação do arquivo"
          />
        )}
        {op.error && <p role="alert">{op.error}</p>}
      </Form>
    </Modal>
  );
}

type Leave = (id: string) => void;
function Origins({
  item,
  onLeave,
  onWork,
}: Pick<InfoProps, "item" | "onLeave" | "onWork">) {
  const s = useScope(),
    links: [string, string][] = [];
  if (item.restricted && item.work_id && s.can("safety"))
    links.push([
      "Ver segurança",
      s.href("seguranca-do-trabalho", { id: item.work_id, tipo: "obra" }),
    ]);
  if (item.request_id && s.can("central", "field", "technical", "audit"))
    links.push(["Abrir demanda", s.href("demandas/" + item.request_id)]);
  if (item.work_id && onWork === undefined)
    links.push(["Abrir obra", s.href("obras/" + item.work_id)]);
  if (item.location_id && !item.request_id)
    links.push([
      "Local no mapa",
      s.href(mapPath, { tipo: "local", id: item.location_id }),
    ]);
  if (item.node_id)
    links.push([
      "Abrir equipamento",
      s.href(item.kind === "hydraulic" ? "hidraulica" : "energia", {
        tipo: "rede",
        id: item.node_id,
      }),
    ]);
  if (item.notice_id)
    links.push([
      "Abrir aviso",
      s.href("hidraulica", {
        estado: "notices",
        tipo: "alerta",
        id: item.notice_id,
      }),
    ]);
  if (item.declaration_id)
    links.push([
      "Abrir declaração",
      s.href("energia/declaracoes/" + item.declaration_id),
    ]);
  if (item.point_id)
    links.push([
      "Abrir ponto",
      s.href("energia", { tipo: "ponto", id: item.point_id }),
    ]);
  if (item.asset_id)
    links.push([
      "Abrir patrimônio",
      s.href("materiais", {
        estado: "assets",
        tipo: "ativo",
        id: item.asset_id,
      }),
    ]);
  if (item.item_id)
    links.push([
      "Abrir material",
      s.href("materiais", { tipo: "material", id: item.item_id }),
    ]);
  if (item.order_id)
    links.push([
      "Abrir pedido",
      s.href("materiais", { estado: "orders", id: item.order_id }),
    ]);
  if (item.loan_id)
    links.push([
      "Abrir empréstimo",
      s.href("materiais/emprestimos/" + item.loan_id),
    ]);
  if (item.letter_id)
    links.push(["Abrir ofício", s.href("oficios/" + item.letter_id)]);
  if (item.supplier_id && s.can("cost", "safety", "stock", "coord", "office"))
    links.push([
      "Abrir fornecedor",
      s.href("fornecedores", { id: item.supplier_id }),
    ]);
  if (item.import_id && s.can("cost"))
    links.push([
      "Abrir histórico",
      s.href("relatorios", { estado: "history" }),
    ]);
  const work = item.work_id;
  if (!links.length && !context(item) && !(onWork && work)) return null;
  return (
    <div className="if-ev-origins">
      {context(item) && (
        <div>
          <MapPin size={16} />
          <span>{context(item)}</span>
        </div>
      )}
      {onWork && work && (
        <button type="button" className="if-text" onClick={() => onWork(work)}>
          <MapPin size={16} /> Ver obra no mapa
        </button>
      )}
      {links.map(([title, to]) => (
        <Link
          className="if-text"
          key={title}
          to={to}
          state={onLeave ? { infraOrigin: "anexos" } : undefined}
          onClick={() => onLeave?.(item.id)}
        >
          {title}
          <ArrowUpRight size={15} />
        </Link>
      ))}
    </div>
  );
}

type InfoProps = {
  item: Evidence;
  allow: boolean;
  select: (id: string) => void;
  onLeave?: Leave;
  onWork?: Leave | false;
};
function Versions({ item, allow, select }: InfoProps) {
  const s = useScope();
  return (
    <div className="if-ev-versions">
      <small>
        {item.next_id
          ? "Há uma versão mais recente."
          : item.previous_id
            ? "Esta é a versão mais recente."
            : "Esta é a única versão."}
      </small>
      <div className="if-inline">
        {item.previous_id && (
          <button type="button" onClick={() => select(item.previous_id!)}>
            <ChevronLeft size={16} />
            Versão anterior
          </button>
        )}
        {item.next_id && (
          <button type="button" onClick={() => select(item.next_id!)}>
            Próxima versão
            <ChevronRight size={16} />
          </button>
        )}
        {allow && canRevise(item, s.can) && (
          <Attach
            target={{ previous_id: item.id }}
            kind={item.kind}
            title="Adicionar versão"
            after={select}
          />
        )}
      </div>
    </div>
  );
}

function Comments({ item }: { item: Evidence }) {
  const s = useScope();
  return (
    <div className="if-ev-thread">
      {item.comments?.length ? (
        <ol>
          {item.comments.map((c, i) => (
            <li key={c.at + i}>
              <p>{c.body}</p>
              <small>
                {c.author ?? "Equipe"} · {stamp(c.at)}
              </small>
            </li>
          ))}
        </ol>
      ) : (
        <small>Sem comentários nesta versão.</small>
      )}
      {canWrite(item.kind, s.can) && (
        <Form
          action="file_comment"
          className="if-ev-comment"
          params={{ id: item.id }}
          submit="Comentar"
        >
          <Field
            label="Comentário interno"
            name="body"
            type="textarea"
            rows={2}
            wide
            maxLength={600}
            placeholder="O que a equipe precisa saber?"
          />
        </Form>
      )}
    </div>
  );
}

function Info({ item, allow, select, onLeave, onWork }: InfoProps) {
  const [versions, toggleVersions] = useState(false),
    [comments, toggleComments] = useState(false);
  const versionsId = useId(),
    commentsId = useId();
  const details = useRead<Album>(
    "files",
    { id: item.id, limit: 1 },
    comments && item.comment_count != null,
  );
  const count = item.comment_count ?? item.comments?.length ?? 0;
  return (
    <div className="if-ev-data">
      <div className="if-ev-labels">
        <span>
          <Tag size={15} />
          {category(item)}
        </span>
        <small>
          {item.restricted ? (
            <ShieldCheck size={16} />
          ) : (
            <LockKeyhole size={14} />
          )}
          {item.restricted ? "Restrito" : "Privado"}
        </small>
      </div>
      <h2>{item.caption}</h2>
      <Origins item={item} onLeave={onLeave} onWork={onWork} />
      <div className="if-ev-byline">
        <span>
          <UserRound size={16} />
          {item.author}
        </span>
        <span>
          <Clock3 size={16} />
          {stamp(item.created_at)}
        </span>
      </div>
      <div className="if-ev-folds">
        <button
          type="button"
          aria-expanded={versions}
          aria-controls={versionsId}
          onClick={() => toggleVersions(!versions)}
        >
          <History size={18} />
          Versões
          {(item.previous_id || item.next_id) && (
            <small>{item.next_id ? "Anterior" : "Atual"}</small>
          )}
          <ChevronDown size={17} />
        </button>
        <div id={versionsId} hidden={!versions}>
          {versions && <Versions item={item} allow={allow} select={select} />}
        </div>
        <button
          type="button"
          aria-expanded={comments}
          aria-controls={commentsId}
          onClick={() => toggleComments(!comments)}
        >
          <MessageSquare size={17} />
          Comentários <b>{count}</b>
          <ChevronDown size={17} />
        </button>
        <div id={commentsId} hidden={!comments}>
          {item.comment_count != null ? (
            comments || details.value ? (
              <Resource query={details}>
                {({ rows }) =>
                  rows[0] ? (
                    <Comments item={rows[0]} />
                  ) : (
                    <Empty title="Arquivo indisponível" />
                  )
                }
              </Resource>
            ) : null
          ) : (
            <Comments item={item} />
          )}
        </div>
      </div>
    </div>
  );
}

type DetailProps = Omit<InfoProps, "item"> & { id: string };
function Details({ id, ...props }: DetailProps) {
  const query = useRead<Album>("files", { id, limit: 1 });
  return (
    <Resource query={query}>
      {({ rows: [item] }) =>
        item ? (
          <div className="if-ev-detail" key={item.id}>
            <div className="if-ev-viewer">
              <div className="if-ev-stage">
                <Media item={item} expanded />
              </div>
              <div className="if-ev-controls">
                <span>
                  {format(item)} · {size(item)}
                </span>
                <DownloadButton item={item} />
              </div>
            </div>
            <Info item={item} {...props} />
          </div>
        ) : (
          <Empty title="Arquivo indisponível">
            Confira seu acesso à origem.
          </Empty>
        )
      }
    </Resource>
  );
}
export function FileButton({
  id,
  label = "Abrir arquivo",
}: {
  id: string;
  label?: string;
}) {
  const [chosen, select] = useState(id);
  return (
    <Modal
      title="Arquivo privado"
      wide
      trigger={
        <button type="button" onClick={() => select(id)}>
          <Eye size={17} />
          {label}
        </button>
      }
    >
      <Details id={chosen} allow={false} select={select} />
    </Modal>
  );
}

function Picker({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  change: (value: string) => void;
}) {
  const Icon = label === "Categoria" ? Tag : FileType2;
  return (
    <label className="if-ev-picker" data-active={!!value}>
      <Icon size={16} />
      <span>{options[value] ?? label}</span>
      <ChevronDown size={16} />
      <select
        aria-label={
          label === "Categoria" ? "Categoria de evidência" : "Tipo de arquivo"
        }
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">
          {label === "Categoria" ? "Todas as categorias" : "Todos os formatos"}
        </option>
        {Object.entries(options).map(([k, v]) => (
          <option value={k} key={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

type Selection = { ids: string[]; pick: (value: string[]) => void };
const eligible = (item: Evidence) => isPhoto(item) && !item.restricted;
const togglePhoto = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(0, 2);
function Choose({ item, ids, pick }: { item: Evidence } & Selection) {
  const selected = ids.includes(item.id);
  return (
    <label
      className="if-ev-choose"
      title={selected ? "Remover da comparação" : "Selecionar para comparar"}
    >
      <input
        type="checkbox"
        aria-label={"Comparar " + item.caption}
        checked={selected}
        disabled={!selected && ids.length === 2}
        onChange={() => pick(togglePhoto(ids, item.id))}
      />
      <span>
        {selected ? (
          <Check size={15} strokeWidth={3} />
        ) : (
          <Columns2 size={16} />
        )}
      </span>
    </label>
  );
}
function CompareTools({
  page,
  ids,
  pick,
  compact,
  choosing,
  choose,
}: {
  page?: Album;
  compact: boolean;
  choosing: boolean;
  choose: (value: boolean) => void;
} & Selection) {
  const available = page?.rows.filter(eligible) ?? [];
  const auto =
    !choosing && !ids.length && available.length === 2 && page?.photos === 2;
  const ready = auto ? available.map((item) => item.id) : ids;

  if (
    !choosing &&
    !ids.length &&
    (!page || !available.length || page.photos < 2)
  )
    return null;
  return (
    <div className="if-ev-select" data-started={!!ids.length || choosing}>
      {ready.length === 2 ? (
        <Comparison
          ids={ready}
          trigger={
            <button type="button" className="if-ev-compare">
              <Columns2 size={18} />
              <span>Comparar fotos</span>
              {!compact && <span className="if-ev-hint">Antes e depois</span>}
            </button>
          }
        />
      ) : choosing || ids.length ? (
        <span role="status">
          <Columns2 size={17} />
          {ids.length ? "Selecione mais uma foto" : "Selecione duas fotos"}
        </span>
      ) : (
        <button
          type="button"
          className="if-ev-compare"
          onClick={() => choose(true)}
        >
          <Columns2 size={18} />
          Comparar fotos
        </button>
      )}
      {(!!ids.length || choosing) && (
        <button
          type="button"
          className="if-icon"
          aria-label="Limpar seleção"
          title="Limpar seleção"
          onClick={() => {
            pick([]);
            choose(false);
          }}
        >
          <X size={18} />
        </button>
      )}
    </div>
  );
}

function CompactItem({
  item,
  open,
  ids,
  pick,
  canCompare,
}: { item: Evidence; open: () => void; canCompare: boolean } & Selection) {
  return (
    <article className="if-media-item" data-checked={ids.includes(item.id)}>
      <div className="if-media-thumb">
        <Thumbnail item={item} />
      </div>
      <div className="if-media-copy">
        <small>
          {category(item)}
          {item.restricted ? " · Restrito" : ""}
          {item.previous_id ? " · Revisão" : ""}
        </small>
        <strong>{item.caption}</strong>
        {context(item) && <span>{context(item)}</span>}
        <small>
          {stamp(item.created_at)} · {item.author}
        </small>
      </div>
      <footer className="if-section">
        {canCompare && eligible(item) && (
          <Choose item={item} ids={ids} pick={pick} />
        )}
        <button type="button" className="if-link" onClick={open}>
          <Eye size={17} />
          Abrir
        </button>
      </footer>
    </article>
  );
}

type Point = {
  filters: string;
  q: string;
  kind: string;
  mime: string;
  offset: number;
  current: string;
  expanded: string;
  ids: string[];
  grid: boolean;
};
// Scope lives only while the same user, organization, edition and grants are
// active. Restore the selection once, with fresh metadata, never stored files.
const returns = new WeakMap<Session["park"], Point>();
export function EvidenceList(props: Parameters<typeof AlbumList>[0]) {
  return props.compact ? (
    <div className="if-stack">
      <AlbumList {...props} />
    </div>
  ) : (
    <AlbumList {...props} />
  );
}
function AlbumList({
  embedded = false,
  onWork,
  target = {},
  allow = true,
  kind = "photo",
  compact = false,
}: {
  target?: Params;
  embedded?: boolean;
  onWork?: Leave;
  allow?: boolean;
  kind?: string;
  compact?: boolean;
}) {
  const s = useScope();
  const filters = JSON.stringify(s.period);
  const [saved] = useState(() => {
    const current = compact || embedded ? undefined : returns.get(s.park);
    return current?.filters === filters ? current : undefined;
  });
  useEffect(() => {
    if (!compact && !embedded) returns.delete(s.park);
  }, [s.park, compact, embedded]);
  const [q, setQuery] = useState(saved?.q ?? ""),
    [filter, setFilter] = useState(saved?.kind ?? ""),
    [mime, setMime] = useState(saved?.mime ?? "");
  const [choosing, setChoosing] = useState(false);
  const [position, move] = useState({
    filters,
    offset: saved?.offset ?? 0,
    row: 0,
  });
  const offset = position.filters === filters ? position.offset : 0;
  const [ids, pick] = useState<string[]>(saved?.ids ?? []),
    [current, select] = useState(saved?.current ?? "");
  const [expanded, expand] = useState(saved?.expanded ?? ""),
    [grid, showGrid] = useState(saved?.grid ?? false);
  const thumbList = useRef<HTMLDivElement>(null),
    display = useRef<HTMLDivElement>(null);
  const limit = compact ? 6 : 12,
    needle = useDeferredValue(q.trim());
  const query = useRead<Album>("files", {
    ...(!compact && !embedded ? s.period : {}),
    kind: filter || undefined,
    mime: mime || undefined,
    ...target,
    q: needle || undefined,
    previews: true,
    summary: true,
    offset,
    limit,
  });
  const page = query.value,
    rows = page?.rows ?? [];
  const item =
    rows.find((x) => x.id === current) ??
    rows[position.filters === filters ? position.row : 0] ??
    rows[0];
  const index = rows.findIndex((x) => x.id === item?.id);
  const active = !!(
    q ||
    filter ||
    mime ||
    (!compact &&
      !embedded &&
      (s.filters.de || s.filters.ate || s.filters.setor))
  );
  function reset() {
    move({ filters, offset: 0, row: 0 });
    select("");
  }
  function clear() {
    setQuery("");
    setFilter("");
    setMime("");
    reset();
    if (!compact && !embedded)
      s.update({ setor: undefined, de: undefined, ate: undefined });
  }
  function remember(id: string) {
    returns.set(s.park, {
      filters,
      q,
      kind: filter,
      mime,
      offset,
      current: item?.id ?? "",
      expanded: expanded ? id : "",
      ids,
      grid,
    });
  }
  const leave = compact || embedded ? undefined : remember;
  const back = useRef(!!saved);
  const toTop = useRef(false),
    nextControl = useRef("");
  useEffect(() => {
    if (!compact && item && current !== item.id && needle === q.trim())
      select(item.id);
  }, [compact, current, item, needle, q]);
  useEffect(() => {
    if (!page || expanded) return;
    if (back.current || toTop.current) {
      const view = display.current ?? thumbList.current;
      const selected =
        grid && back.current
          ? thumbList.current?.querySelectorAll("article>button")[index]
          : null;
      const control = nextControl.current
        ? display.current?.querySelector(
            'button[aria-label="' + nextControl.current + '"]',
          )
        : null;
      const el = selected ?? control ?? view;
      if (el instanceof HTMLElement) {
        el.focus({ preventScroll: true });
        el.scrollIntoView({
          block: toTop.current && !control ? "start" : "nearest",
        });
      }
    }
    back.current = false;
    toTop.current = false;
    nextControl.current = "";
  }, [page, expanded, grid, index]);
  function choose(id: string) {
    select(id);
    if (grid) expand(id);
    else if (
      display.current &&
      display.current.getBoundingClientRect().top < 0
    ) {
      display.current.focus({ preventScroll: true });
      display.current.scrollIntoView({ block: "start" });
    }
  }
  function paginate(next: number, row = 0) {
    toTop.current = true;
    move({ filters, offset: next, row });
    select("");
  }
  function step(direction: 1 | -1) {
    if (!page?.total) return;
    const next = (offset + index + direction + page.total) % page.total;
    const start = next - (next % limit);
    if (start === offset) select(rows[next - start].id);
    else {
      nextControl.current =
        direction === 1 ? "Próximo arquivo" : "Arquivo anterior";
      paginate(start, next - start);
    }
  }
  function choosingMode(active: boolean) {
    setChoosing(active);
    if (!compact && active) {
      showGrid(true);
      requestAnimationFrame(() =>
        thumbList.current
          ?.querySelector<HTMLInputElement>("input[type=checkbox]")
          ?.focus({ preventScroll: true }),
      );
    }
  }
  const info = {
    allow: !compact || allow,
    select: expand,
    onLeave: leave,
    onWork: compact && target.work_id ? (false as const) : onWork,
  };
  const search = !compact && (
    <Finder
      label="Buscar evidências"
      placeholder="Local, protocolo, autor ou fornecedor"
      compact="Buscar evidência"
      value={q}
      shortcut={!embedded}
      busy={query.isFetching}
      onChange={(v) => {
        setQuery(v);
        reset();
      }}
    />
  );
  const canCompare = (page?.photos ?? 0) > 1 || !!ids.length || active;
  const selection = { ids, pick };
  const compare = {
    ...selection,
    page,
    compact,
    choosing,
    choose: choosingMode,
  };
  const attach = allow && (
    <Attach
      target={target}
      kind={kind}
      primary={!compact}
      after={
        compact
          ? undefined
          : (id) => {
              reset();
              expand(id);
            }
      }
    />
  );
  return (
    <>
      {compact ? (
        (attach || ids.length > 0 || (page?.photos ?? 0) > 1) && (
          <div className="if-inline">
            {attach}
            <CompareTools {...compare} />
          </div>
        )
      ) : (
        <>
          {embedded ? (
            <div className="if-map-ev-find">
              {search}
              {attach}
            </div>
          ) : (
            <PageHeader
              title="Anexos e evidências"
              styleName="if-ev-header"
              search={search}
            >
              {attach}
            </PageHeader>
          )}
          <div className="if-ev-tools">
            <div className="if-ev-count" role="status">
              <Images size={19} />
              {page
                ? page.total === 1
                  ? "1 arquivo"
                  : page.total + " arquivos"
                : "Consultando…"}
            </div>
            <div className="if-ev-pickers">
              <Picker
                label="Categoria"
                options={categories}
                value={filter}
                change={(v) => {
                  setFilter(v);
                  reset();
                }}
              />
              <Picker
                label="Formato"
                options={formats}
                value={mime}
                change={(v) => {
                  setMime(v);
                  reset();
                }}
              />
              {active && (
                <button
                  type="button"
                  aria-label="Limpar filtros da galeria"
                  title="Limpar filtros"
                  className="if-link"
                  onClick={clear}
                >
                  <X size={17} />
                </button>
              )}
            </div>
            <CompareTools {...compare} />
            <div
              className="if-ev-modes"
              role="group"
              aria-label="Exibição do arquivo"
            >
              <button
                type="button"
                className="if-icon"
                title="Prévia e detalhes"
                aria-label="Prévia e detalhes"
                aria-pressed={!grid}
                onClick={() => showGrid(false)}
              >
                <Rows3 size={18} />
              </button>
              <button
                type="button"
                className="if-icon"
                title="Grade de arquivos"
                aria-label="Grade de arquivos"
                aria-pressed={grid}
                onClick={() => showGrid(true)}
              >
                <LayoutGrid size={18} />
              </button>
            </div>
          </div>
        </>
      )}
      <Resource query={query}>
        {(result) => (
          <>
            {!result.total ? (
              compact ? (
                <small>Sem arquivos vinculados.</small>
              ) : active ? (
                <Empty
                  title="Nenhum resultado neste filtro"
                  action={
                    <button type="button" onClick={clear}>
                      Limpar filtros
                    </button>
                  }
                />
              ) : (
                <div className="if-ev-empty">
                  <Images size={36} />
                  <h2>Sem arquivos vinculados</h2>
                  <p>
                    {allow
                      ? "Adicione uma foto ou um PDF a uma demanda, uma obra ou um local."
                      : "Os arquivos disponíveis para o seu perfil aparecerão aqui."}
                  </p>
                </div>
              )
            ) : !rows.length ? (
              <Empty
                title="Esta página não tem mais arquivos"
                action={
                  <button type="button" onClick={() => paginate(0)}>
                    Voltar ao início
                  </button>
                }
              />
            ) : null}
            {!compact && !grid && item && (
              <div
                className="if-ev-detail"
                tabIndex={-1}
                ref={display}
                role="region"
                aria-label="Prévia do arquivo"
              >
                <div className="if-ev-viewer">
                  <div className="if-ev-stage">
                    <Media item={item} key={item.id} />
                  </div>
                  <div className="if-ev-controls">
                    {result.total > 1 && (
                      <div
                        role="group"
                        aria-label="Percorrer arquivos"
                        onKeyDown={(e) => {
                          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft")
                            return;
                          e.preventDefault();
                          step(e.key === "ArrowRight" ? 1 : -1);
                        }}
                      >
                        <button
                          type="button"
                          aria-label="Arquivo anterior"
                          onClick={() => step(-1)}
                        >
                          <ChevronLeft size={19} />
                        </button>
                        <span aria-live="polite">
                          {offset + index + 1} de {result.total}
                        </span>
                        <button
                          type="button"
                          aria-label="Próximo arquivo"
                          onClick={() => step(1)}
                        >
                          <ChevronRight size={19} />
                        </button>
                      </div>
                    )}
                    <span className="if-ev-format">
                      {format(item)} · {size(item)}
                    </span>
                    <button type="button" onClick={() => expand(item.id)}>
                      <Maximize2 size={17} />
                      Abrir
                    </button>
                    <DownloadButton item={item} />
                  </div>
                </div>
                <Info key={item.id} item={item} {...info} />
              </div>
            )}
            {compact ? (
              <div className="if-media if-media-compact">
                {rows.map((x) => (
                  <CompactItem
                    key={x.id}
                    item={x}
                    open={() => expand(x.id)}
                    canCompare={canCompare}
                    {...selection}
                  />
                ))}
              </div>
            ) : (
              (grid ||
                rows.length > 1 ||
                (canCompare && !!item && eligible(item))) &&
              !!rows.length && (
                <div
                  ref={thumbList}
                  tabIndex={-1}
                  className="if-ev-tiles"
                  data-grid={grid}
                  data-two={rows.length === 2}
                >
                  {rows.map((x) => (
                    <article
                      key={x.id}
                      className="if-ev-card"
                      data-selected={!grid && x.id === item.id}
                      data-checked={ids.includes(x.id)}
                    >
                      <button
                        type="button"
                        aria-current={
                          !grid && x.id === item.id ? true : undefined
                        }
                        aria-pressed={
                          choosing && eligible(x)
                            ? ids.includes(x.id)
                            : undefined
                        }
                        disabled={
                          choosing &&
                          eligible(x) &&
                          ids.length === 2 &&
                          !ids.includes(x.id)
                        }
                        onClick={() =>
                          choosing && eligible(x)
                            ? pick(togglePhoto(ids, x.id))
                            : choose(x.id)
                        }
                      >
                        <Thumbnail item={x} />
                        <span className="if-ev-copy">
                          <small>
                            {x.restricted ? (
                              <>
                                <ShieldCheck size={14} />
                                Restrito ·{" "}
                              </>
                            ) : null}
                            {category(x)}
                            {x.previous_id ? " · Revisão" : ""}
                          </small>
                          <strong>{x.caption}</strong>
                          <small>{stamp(x.created_at)}</small>
                          {grid && <span>{context(x) || x.author}</span>}
                        </span>
                      </button>
                      {canCompare && eligible(x) && (
                        <Choose item={x} {...selection} />
                      )}
                    </article>
                  ))}
                </div>
              )
            )}
            <Pager
              offset={offset}
              total={result.total}
              set={paginate}
              limit={limit}
            />
          </>
        )}
      </Resource>
      {expanded && (
        <Modal
          title="Arquivo privado"
          wide
          open
          onOpenChange={(v) => {
            if (!v) expand("");
          }}
        >
          <Details id={expanded} {...info} />
        </Modal>
      )}
    </>
  );
}
export default function Gallery() {
  const s = useScope();
  return <EvidenceList allow={s.can("central", "technical")} />;
}
