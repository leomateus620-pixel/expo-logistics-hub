import { useDeferredValue, useId, useState } from "react";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  ContactRound,
  FileText,
  Files,
  FolderKanban,
  GitCompareArrows,
  HardHat,
  History,
  Link2,
  MessageSquarePlus,
  PackageCheck,
  PackageOpen,
  Plus,
  Truck,
  UserRound,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { Link, useLocation } from "@/lib/app-router";
import { identity, useRead, useScope, volatile } from "../scope";
import { number, stamp, type Option, type Page } from "../domain";
import {
  Action,
  Empty,
  Field,
  Form,
  Modal,
  PageHeader,
  Pager,
  Resource,
} from "../ui";
import { Finder } from "../Finder";
import { Lookup } from "../rows";
import { EvidenceList } from "../Gallery";
import { Quotes } from "./Quotes";
import "./vendors.css";

interface Supplier extends Option {
  specialty: string;
  owner?: string;
  cnpj?: string;
  contact?: string;
  source?: string;
  external_id?: string;
  fronts: (Option & { sector: string })[];
  orders?: number;
  proposals?: number;
  pending?: number;
  late?: number;
  next_due?: string;
  events?: {
    id: string;
    at: string;
    event: string;
    description: string;
    work_id?: string;
  }[];
}
type Situation = "all" | "linked" | "quoted" | "open" | "late";
interface Directory extends Page<Supplier> {
  counts: Record<Situation, number>;
}
interface Delivery {
  id: string;
  document: string;
  due: string;
  open: boolean;
  late: boolean;
  work?: string;
  lines: {
    id: string;
    label: string;
    code: string;
    unit: string;
    received: number;
    quantity: number;
    outstanding: number;
    receipts: { returned: number }[];
  }[];
}
const quantity = (count: number, one: string, many: string) =>
  number(count) + " " + (count === 1 ? one : many);
const taxNumber = (v: string) =>
  v.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5");

function TaxField() {
  const [error, set] = useState("");
  const id = useId();
  return (
    <label className="if-field" htmlFor={id}>
      <span>
        CNPJ <small>· opcional</small>
      </span>
      <input
        id={id}
        name="cnpj"
        placeholder="00.000.000/0000-00"
        maxLength={20}
        autoCapitalize="characters"
        aria-invalid={!!error || undefined}
        aria-describedby={error ? id + "-error" : undefined}
        onChange={({ currentTarget: e }) => {
          const clean = e.value.trim().replace(/[./ -]/g, "");
          e.setCustomValidity(
            !e.value.trim() || /^[A-Za-z0-9]{12}[0-9]{2}$/.test(clean)
              ? ""
              : "Use 14 caracteres, com dois números no final.",
          );
          if (error) set(e.validationMessage);
        }}
        onInvalid={(e) => set(e.currentTarget.validationMessage)}
        onBlur={(e) => set(e.currentTarget.validationMessage)}
      />
      {error && (
        <small id={id + "-error"} className="if-error-text" role="alert">
          {error}
        </small>
      )}
    </label>
  );
}

function Registration({ saved }: { saved: (id: string) => void }) {
  const people = useRead<Option[]>("people");
  const [reference, showReference] = useState(false);
  return (
    <Form
      action="supplier"
      className="if-ven-form"
      submit="Salvar fornecedor"
      draftKey="supplier-new"
      disabled={!people.value?.length}
      after={(r) => saved(r.id)}
      onDraft={(d) => showReference(!!(d.source || d.external_id))}
    >
      <h3 className="if-ven-legend">
        <Building2 size={19} />
        Identificação
      </h3>
      <Field
        name="name"
        label="Nome ou razão social"
        placeholder="Empresa ou prestador"
        autoComplete="organization"
      />
      <TaxField />
      <Field
        name="specialty"
        label="Especialidades"
        placeholder="Ex. pintura, montagem"
        wide
      />
      <h3 className="if-ven-legend">
        <ContactRound size={19} />
        Contato e responsável
      </h3>
      <Field
        name="contact"
        label="Contato"
        placeholder="Telefone ou e-mail"
        optional
      />
      <Resource query={people}>
        {(rows) =>
          rows.length ? (
            <Field
              name="owner_id"
              label="Responsável interno"
              options={rows}
              placeholder="Selecione na equipe"
            />
          ) : (
            <Empty title="Sem pessoas vinculadas">
              Confira a equipe institucional para concluir o cadastro.
            </Empty>
          )
        }
      </Resource>
      <details
        className="if-fold if-span"
        open={reference}
        onToggle={(e) => showReference(e.currentTarget.open)}
      >
        <summary>
          <Link2 size={18} />
          Vínculo com outro cadastro
          <ChevronDown size={17} className="if-drop" />
        </summary>
        <div className="if-form">
          <Field
            name="source"
            label="Origem do cadastro"
            placeholder="Sistema ou base de origem"
            optional
          />
          <Field
            name="external_id"
            label="Referência externa"
            placeholder="Código de origem"
            optional
          />
        </div>
      </details>
    </Form>
  );
}

function Create({
  open,
  first = false,
}: {
  open: (id: string) => void;
  first?: boolean;
}) {
  const [adding, set] = useState(false);
  return (
    <Modal
      title="Novo fornecedor"
      wide
      open={adding}
      onOpenChange={set}
      trigger={
        <button
          type="button"
          className="if-primary if-ven-new"
          aria-label={
            first ? "Cadastrar primeiro fornecedor" : "Novo fornecedor"
          }
        >
          <Plus size={19} />
          {first ? (
            "Cadastrar primeiro fornecedor"
          ) : (
            <>
              Novo <span>fornecedor</span>
            </>
          )}
        </button>
      }
    >
      <Registration
        saved={(id) => {
          set(false);
          open(id);
        }}
      />
    </Modal>
  );
}

function Monogram({ name }: { name: string }) {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const letters =
    words.length > 1
      ? [words.at(0)?.[0], words.at(-1)?.[0]].join("")
      : words[0]?.slice(0, 2);
  const tone = Array.from(name).reduce((a, x) => a + x.charCodeAt(0), 0) % 5;
  return (
    <span className="if-ven-monogram" aria-hidden data-tone={tone}>
      {letters?.toLocaleUpperCase("pt-BR") || <Building2 size={23} />}
    </span>
  );
}

function Status({ supplier: v }: { supplier: Supplier }) {
  if (v.orders == null) return null;
  const Icon = v.late
    ? CalendarClock
    : v.pending
      ? Truck
      : v.orders
        ? PackageCheck
        : PackageOpen;
  const status = v.late
    ? "late"
    : v.pending
      ? "open"
      : v.orders
        ? "done"
        : "none";
  return (
    <span className="if-ven-status">
      <span className="if-ven-badge" data-status={status}>
        <Icon size={16} />
        {v.late
          ? v.late + " em atraso"
          : v.pending
            ? v.pending + " em aberto"
            : v.orders
              ? "Recebido"
              : "Sem pedidos"}
      </span>
      {v.next_due ? (
        <small>
          {v.late ? "Prazo " : "Até "}
          {stamp(v.next_due)}
        </small>
      ) : (
        v.orders > 0 && <small>{quantity(v.orders, "pedido", "pedidos")}</small>
      )}
    </span>
  );
}

function Entry({
  supplier: v,
  open,
}: {
  supplier: Supplier;
  open: (id: string) => void;
}) {
  const s = useScope();
  return (
    <button
      type="button"
      className="if-ven-row"
      aria-haspopup="dialog"
      aria-expanded={s.filters.id === v.id}
      onClick={(e) => {
        e.currentTarget.focus({ preventScroll: true });
        open(v.id);
      }}
    >
      <span className="if-ven-id">
        <Monogram name={v.label} />
        <span>
          <strong>{v.label}</strong>
          <small>{v.specialty}</small>
        </span>
      </span>
      {v.orders != null && (
        <span className="if-ven-assignee">
          <span>
            <UserRound size={15} />
            {v.owner || "Sem responsável"}
          </span>
          {v.contact && <small>{v.contact}</small>}
        </span>
      )}
      <span className="if-ven-links">
        <span>
          {v.fronts.length
            ? quantity(v.fronts.length, "frente", "frentes")
            : "Sem frentes"}
        </span>
        {v.proposals != null && (
          <small>
            {v.proposals
              ? quantity(v.proposals, "cotação", "cotações")
              : "Sem cotações"}
          </small>
        )}
      </span>
      <Status supplier={v} />
      <ChevronRight size={18} className="if-ven-arrow" />
    </button>
  );
}

function Deliveries({ supplier }: { supplier: string }) {
  const s = useScope(),
    [offset, set] = useState(0);
  const q = useRead<Page<Delivery>>("orders", {
    supplier_id: supplier,
    limit: 6,
    offset,
  });
  return (
    <Resource query={q}>
      {(p) => (
        <div className="if-stack">
          {!p.total && <Empty title="Sem pedidos nesta edição" />}
          {p.rows.map((o) => (
            <article key={o.id} className="if-ven-order">
              <header className="if-section">
                <div>
                  <h3>{o.document}</h3>
                  {o.work && <small>{o.work}</small>}
                </div>
                <span
                  className="if-ven-badge"
                  data-status={o.late ? "late" : o.open ? "open" : "done"}
                >
                  {o.late ? (
                    <CalendarClock size={16} />
                  ) : o.open ? (
                    <Truck size={16} />
                  ) : (
                    <CheckCheck size={16} />
                  )}
                  {o.late ? "Em atraso" : o.open ? "Em aberto" : "Recebido"} ·
                  Prazo {stamp(o.due)}
                </span>
              </header>
              {o.lines.map((x) => {
                const returned = x.receipts.reduce((n, r) => n + r.returned, 0);
                return (
                  <div key={x.id} className="if-ven-supply">
                    <div>
                      <strong>{x.label}</strong>
                      <small>{x.code}</small>
                    </div>
                    <div>
                      <span>
                        {number(x.received, 3)} de {number(x.quantity, 3)}{" "}
                        {x.unit}
                      </span>
                      <progress
                        aria-label={"Recebido de " + x.label}
                        max={x.quantity}
                        value={x.received}
                      />
                    </div>
                    <div>
                      <b data-open={x.outstanding > 0}>
                        {x.outstanding
                          ? "A receber · " +
                            number(x.outstanding, 3) +
                            " " +
                            x.unit
                          : "Recebido"}
                      </b>
                      {returned > 0 && (
                        <small>
                          Devolvido · {number(returned, 3)} {x.unit}
                        </small>
                      )}
                    </div>
                  </div>
                );
              })}
              <Link
                className="if-text"
                to={s.href("materiais", {
                  estado: "orders",
                  id: o.id,
                  origem: "fornecedores",
                })}
              >
                Conferir recebimentos
                <ArrowRight size={16} />
              </Link>
            </article>
          ))}
          <Pager limit={6} total={p.total} offset={offset} set={set} />
        </div>
      )}
    </Resource>
  );
}

function Occurrences({
  supplier: v,
  workLink,
}: {
  supplier: Supplier;
  workLink: (id: string) => string;
}) {
  return (
    <div className="if-stack">
      <div className="if-section">
        <h3>Histórico de ocorrências</h3>
        <Action
          title="Registrar ocorrência"
          icon={MessageSquarePlus}
          action="supplier"
          params={{ id: v.id }}
        >
          <Field
            label="Tipo de ocorrência"
            name="event"
            placeholder="Ex. alteração de prazo"
            wide
          />
          <Lookup name="work_id" view="works" label="Frente" optional />
          <Field
            label="Registro"
            name="description"
            type="textarea"
            maxLength={1500}
          />
        </Action>
      </div>
      {!v.events?.length ? (
        <Empty title="Nenhuma ocorrência registrada" />
      ) : (
        v.events.map((e) => (
          <article key={e.id} className="if-ven-event">
            <div className="if-section">
              <strong>{e.event}</strong>
              <small>{stamp(e.at)}</small>
            </div>
            <p>{e.description}</p>
            {e.work_id && (
              <Link className="if-text" to={workLink(e.work_id)}>
                {v.fronts.find((w) => w.id === e.work_id)?.label ??
                  "Abrir obra"}
                <ArrowRight size={15} />
              </Link>
            )}
          </article>
        ))
      )}
    </div>
  );
}

function Dossier({ supplier: v }: { supplier: Supplier }) {
  const s = useScope(),
    costs = s.can("cost"),
    orders = s.can("stock", "cost", "coord");
  const [view, setView] = useState(orders ? "orders" : "fronts");
  const workLink = (id: string) =>
    s.href("obras/" + id, {
      origem: "fornecedores",
      id: v.id,
      estado: s.filters.estado,
    });
  const tabs: [string, string, LucideIcon, number?, boolean?][] = [
    ["orders", "Entregas e pendências", Truck, v.orders, orders],
    ["fronts", "Frentes", HardHat, v.fronts.length, true],
    ["quotes", "Cotações", Files, v.proposals, costs],
    ["events", "Histórico", History, v.events?.length, costs],
    ["files", "Anexos", FileText, undefined, costs],
  ];
  return (
    <div className="if-ven-dossier">
      <div className="if-ven-profile">
        <div className="if-ven-id">
          <Monogram name={v.label} />
          <div>
            <h3>{v.label}</h3>
            <small>{v.specialty}</small>
          </div>
        </div>
        {v.owner && (
          <div>
            <small>Responsável interno</small>
            <b>{v.owner}</b>
          </div>
        )}
        {costs && (
          <div>
            <small>Contato</small>
            <b>{v.contact || "Não informado"}</b>
          </div>
        )}
        {v.cnpj && (
          <div>
            <small>CNPJ</small>
            <b>{taxNumber(v.cnpj)}</b>
          </div>
        )}
        {(v.source || v.external_id) && (
          <small className="if-span">
            Origem · {[v.source, v.external_id].filter(Boolean).join(" · ")}
          </small>
        )}
      </div>
      {(s.period.sector || s.period.from || s.period.to) && (
        <small>
          Ficha completa da edição {s.edition}, em todos os setores e datas.
        </small>
      )}
      <div className="if-ven-tabs" role="group" aria-label="Seção da ficha">
        {tabs
          .filter((t) => t[4])
          .map(([key, title, Icon, count]) => (
            <button
              type="button"
              key={key}
              aria-pressed={view === key}
              onClick={() => setView(key)}
            >
              <Icon size={17} />
              {title}
              {count != null && <b>{count}</b>}
            </button>
          ))}
      </div>
      {view === "orders" && orders && <Deliveries supplier={v.id} />}
      {view === "fronts" &&
        (!v.fronts.length ? (
          <Empty title="Nenhuma frente vinculada" />
        ) : (
          <div className="if-ven-fronts">
            {v.fronts.map((w) => (
              <Link key={w.id} to={workLink(w.id)} className="if-btn">
                <HardHat size={19} />
                <span>
                  {w.label}
                  <small>{w.sector}</small>
                </span>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        ))}
      {view === "quotes" && costs && <Quotes supplier={v.id} name={v.label} />}
      {view === "events" && costs && (
        <Occurrences supplier={v} workLink={workLink} />
      )}
      {view === "files" && costs && (
        <EvidenceList
          compact
          target={{ supplier_id: v.id, kind: "cost" }}
          kind="cost"
        />
      )}
    </div>
  );
}

function Comparison() {
  const [front, select] = useState<{ id: string; title: string }>();
  const [comparing, show] = useState(false);
  return (
    <Modal
      title="Comparar cotações por frente"
      wide
      open={comparing}
      onOpenChange={show}
      trigger={
        <button
          type="button"
          className="if-ven-compare"
          aria-label="Comparar cotações"
        >
          <GitCompareArrows size={18} />
          <span>Comparar cotações</span>
        </button>
      }
    >
      <div className="if-ven-comparison" data-active={!!front}>
        <Lookup<{ id: string; title: string }>
          view="works"
          name="work_id"
          value={front?.id}
          label="Obra ou serviço"
          choose={select}
        />
        {front && <Quotes key={front.id} work={front.id} name={front.title} />}
      </div>
    </Modal>
  );
}

const limit = 12;
function DirectoryPage() {
  const s = useScope(),
    client = useQueryClient(),
    costs = s.can("cost"),
    orders = s.can("stock", "cost", "coord");
  const location = useLocation();
  // Search can contain a tax number. Keep it in session memory, out of URLs and persisted data.
  const key = [...identity(s), "vendor-search", s.rights];
  const emptySearch = { q: "", offset: 0, period: "", state: "" };
  const { data: remembered = emptySearch } = useQuery({
    ...volatile,
    queryKey: key,
    queryFn: skipToken,
    gcTime: 5 * 60 * 1000,
    initialData: emptySearch,
  });
  const [search, setSearch] = useState(remembered);
  const change = (
    q: string,
    offset = 0,
    state = s.filters.estado ?? search.state,
  ) => {
    const next = { q, offset, period: JSON.stringify(s.period), state };
    setSearch(next);
    client.setQueryData(key, next);
  };
  const options: [Situation, string, LucideIcon, boolean][] = [
    ["all", "Todos", UsersRound, true],
    ["linked", "Com frente", FolderKanban, true],
    ["quoted", "Com cotação", Files, costs],
    ["open", "Entrega pendente", Truck, orders],
    ["late", "Em atraso", CircleAlert, orders],
  ];
  const visible = options.filter((x) => x[3]);
  const active =
    visible.find((x) => x[0] === (s.filters.estado ?? search.state))?.[0] ??
    "all";
  const needle = useDeferredValue(search.q.trim());
  const query =
    costs &&
    /^[a-zA-Z0-9./ -]+\d{2}$/.test(needle) &&
    needle.replace(/[./ -]/g, "").length === 14
      ? needle.replace(/[./ -]/g, "")
      : needle;
  const offset = search.period === JSON.stringify(s.period) ? search.offset : 0;
  const data = useRead<Directory>("suppliers", {
    directory: true,
    ...s.period,
    q: query || undefined,
    state: active === "all" ? undefined : active,
    offset,
    limit,
  });
  const detail = useRead<Directory>(
    "suppliers",
    { directory: true, id: s.filters.id, limit: 1 },
    !!s.filters.id,
  );
  const filter = (value: string) => {
    change(search.q, 0, value);
    s.update({ estado: value === "all" ? undefined : value });
  };
  const clear = () => {
    change("", 0, "");
    s.update({
      estado: undefined,
      setor: undefined,
      de: undefined,
      ate: undefined,
    });
  };
  const localFilter = !!(query || offset || active !== "all");
  const filtered =
    localFilter || !!(s.period.sector || s.period.from || s.period.to);
  const open = (id: string) =>
    s.navigate(s.href("fornecedores", { ...s.filters, id }), {
      state: { supplierSheet: s.id },
    });
  const close = () =>
    location.state?.supplierSheet === s.id
      ? s.navigate(-1)
      : s.update({ id: undefined });
  return (
    <>
      <PageHeader
        title="Fornecedores"
        styleName="if-ven-header"
        search={
          <Finder
            label="Buscar fornecedor ou especialidade"
            placeholder="Fornecedor ou especialidade"
            compact="Buscar fornecedor"
            value={search.q}
            onChange={change}
            limit={160}
            shortcut
          />
        }
      >
        {costs && <Create open={open} />}
      </PageHeader>
      <div className="if-ven-toolbar">
        <div
          role="group"
          aria-label="Filtrar fornecedores"
          className="if-ven-tabs"
        >
          {visible.map(([key, title, Icon]) => (
            <button
              key={key}
              type="button"
              data-key={key}
              aria-pressed={active === key}
              onClick={() => filter(active === key ? "all" : key)}
            >
              <Icon size={17} />
              {title}
              <b>{data.value?.counts[key] ?? "–"}</b>
            </button>
          ))}
        </div>
        <label className="if-ven-mobile">
          <select
            aria-label="Filtrar fornecedores"
            value={active}
            onChange={(e) => filter(e.target.value)}
          >
            {visible.map(([key, title]) => (
              <option key={key} value={key}>
                {key === "open" ? "Pendentes" : title} ·{" "}
                {data.value?.counts[key] ?? "–"}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </label>
        {costs && <Comparison />}
      </div>
      <Resource query={data}>
        {(p) => (
          <>
            <div className="if-section if-ven-title">
              <h2>
                <Building2 size={20} />
                Empresas e prestadores <span aria-live="polite">{p.total}</span>
              </h2>
              {localFilter && p.rows.length > 0 && (
                <button type="button" className="if-text" onClick={clear}>
                  <X size={16} />
                  Limpar filtros
                </button>
              )}
            </div>
            {p.rows.length ? (
              <div className="if-ven-list" data-orders={orders}>
                <div className="if-ven-cols" aria-hidden>
                  <span>Nome e especialidades</span>
                  {orders && (
                    <span>
                      {costs ? "Responsável e contato" : "Responsável"}
                    </span>
                  )}
                  <span>{costs ? "Frentes e cotações" : "Frentes"}</span>
                  {orders && <span>Entregas</span>}
                </div>
                {p.rows.map((v) => (
                  <Entry key={v.id} supplier={v} open={open} />
                ))}
              </div>
            ) : (
              <Empty
                title={
                  filtered
                    ? "Nenhum resultado neste filtro"
                    : "Nenhum fornecedor cadastrado"
                }
                action={
                  filtered ? (
                    <button type="button" onClick={clear}>
                      Limpar filtros
                    </button>
                  ) : costs ? (
                    <Create open={open} first />
                  ) : undefined
                }
              />
            )}
            <Pager
              limit={limit}
              offset={offset}
              set={(n) => change(search.q, n)}
              total={p.total}
            />
          </>
        )}
      </Resource>
      <Modal
        title="Ficha do fornecedor"
        wide
        open={!!s.filters.id}
        onOpenChange={(v) => {
          if (!v) close();
        }}
      >
        <Resource query={detail}>
          {(p) =>
            p.rows[0] ? (
              <Dossier key={p.rows[0].id} supplier={p.rows[0]} />
            ) : (
              <Empty
                title="Fornecedor não encontrado nesta edição"
                action={<button onClick={close}>Voltar à lista</button>}
              />
            )
          }
        </Resource>
      </Modal>
    </>
  );
}

export default function Suppliers() {
  const s = useScope();
  if (!s.can("coord", "cost", "safety", "office", "stock"))
    return (
      <>
        <PageHeader title="Fornecedores" />
        <Empty title="Cadastro restrito à equipe autorizada" />
      </>
    );
  return <DirectoryPage />;
}
