import {
  Fragment,
  lazy,
  Suspense,
  useDeferredValue,
  useEffect,
  useState,
} from "react";
import {
  ArrowRight,
  Banknote,
  Clock3,
  ChevronRight,
  ClipboardList,
  Flag,
  History,
  ImagePlus,
  Link2,
  MapPin,
  Phone,
  Truck,
  X,
} from "lucide-react";
import { Finder } from "./Finder";
import { Replies } from "./Outbox";
import { Link } from "@/lib/app-router";
import {
  channels,
  elapsed,
  time,
  duration,
  events,
  services,
  stamp,
  states,
  textLabel,
  reasons,
  type Page,
  type Ticket,
  type TicketDetail,
  mapPath,
} from "./domain";
import { useRead, useScope } from "./scope";
import {
  Action,
  Empty,
  Field,
  Fold,
  Loading,
  Modal,
  Pager,
  PageHeader,
  Panel,
  Resource,
} from "./ui";
import {
  NextActions,
  OpenRequest,
  State,
  TicketQueue,
  TicketRow,
  type Board,
} from "./TicketParts";
import { EvidenceList } from "./Gallery";
import "./dispatch.css";
const NewWork = lazy(() =>
  import("./works/Editor").then((m) => ({ default: m.NewWork })),
);
const Costs = lazy(() => import("./works/Costs"));

function AdminActions({ t }: { t: TicketDetail }) {
  const s = useScope(),
    closed = ["done", "refused", "cancelled"].includes(t.state);
  const params = { id: t.id, version: t.version };
  const similar = useRead<Page<Ticket>>(
    "requests",
    { state: "active", service: t.service, limit: 100 },
    t.state === "received" && s.can("coord"),
  );
  return (
    <Fold title="Revisão do atendimento" icon={ClipboardList}>
      {s.can("coord") &&
        ["received", "queued", "internal", "exhibitor"].includes(t.state) && (
          <Action
            title="Alterar prioridade"
            icon={Flag}
            action="priority"
            params={params}
          >
            <Field
              name="priority"
              label="Prioridade"
              options={{ 0: "Normal", 1: "Prioritária", 2: "Urgente" }}
              value={t.priority}
            />
            <Field name="reason" label="Justificativa" />
          </Action>
        )}
      {t.state === "assigned" && (
        <Action title="Retirar atribuição" action="unassign" params={params}>
          <Field label="Motivo" name="reason" wide />
        </Action>
      )}
      {t.state === "received" && s.can("coord") && (
        <Action
          title="Consolidar pedido repetido"
          icon={Link2}
          action="merge"
          params={params}
          review="É o mesmo serviço, local, ocupação e entrada."
          prepare={async (d) => {
            const target = similar.value?.rows.find((x) => x.id === d.target);
            if (!target) throw new Error("Confira o protocolo a manter.");
            return { ...d, target_version: target.version };
          }}
        >
          {t.different && (
            <p className="if-alert">
              Este pedido foi marcado como outro problema. Confira com o
              solicitante antes de consolidar.
            </p>
          )}
          <Field
            label="Manter este protocolo"
            name="target"
            options={
              similar.value?.rows
                .filter(
                  (x) =>
                    x.id !== t.id &&
                    (!t.location_id || x.location_id === t.location_id) &&
                    (!["energy", "fault"].includes(t.service) ||
                      x.entry_code === t.entry_code),
                )
                .map((x) => ({
                  id: x.id,
                  label:
                    x.protocol + " · " + x.place + " " + (x.entry_code || ""),
                })) ?? []
            }
            wide
          />
          <Field label="Motivo" name="reason" wide />
        </Action>
      )}
      {!closed ? (
        ["cancel", "refuse"].map((a) => (
          <Action
            title={a === "cancel" ? "Cancelar pedido" : "Recusar atendimento"}
            key={a}
            action={a}
            params={params}
            review="Revisei o encerramento e a resposta."
          >
            <Field name="reason" label="Justificativa" wide />
            <Field
              name="reply"
              label="Resposta ao solicitante"
              type="textarea"
            />
          </Action>
        ))
      ) : (
        <>
          {s.can("coord") && (
            <Action
              title="Reabrir pedido"
              action="reopen"
              params={params}
              review="Confirmei a reabertura deste protocolo."
            >
              <p>
                O pedido volta à triagem. A nova situação ficará disponível ao
                solicitante.
              </p>
              <Field
                name="reason"
                label="Motivo da reabertura"
                maxLength={600}
                wide
              />
            </Action>
          )}
          <OpenRequest previous={t.id} />
        </>
      )}
      <Action title="Registrar retificação" action="rectify" params={params}>
        <Field name="reason" type="textarea" label="Correção e justificativa" />
      </Action>
    </Fold>
  );
}

function Timeline({
  ticket: t,
  full,
}: {
  ticket: TicketDetail;
  full: boolean;
}) {
  const [all, expand] = useState(false);
  const rows = [...t.events].reverse();
  return (
    <Panel title="Histórico" icon={History} className="if-chronology">
      <ol className="if-history">
        {(all ? rows : rows.slice(0, full ? 6 : 3)).map((e) => (
          <li key={e.id}>
            <strong>
              {events[e.action]}
              {e.origin ? " · " + channels[e.origin] : ""}
            </strong>
            <small title={stamp(e.at)}>
              {full ? stamp(e.at) : time(e.at)} · {e.author}
            </small>
            {e.cause && <b>{reasons[e.cause]}</b>}
            {full && e.note && <p>{e.note}</p>}
            {(full || e.cause) && e.reply && <p>{e.reply}</p>}
            {e.visit_id && e.action === "finish" && (
              <Fold title="Evidência da visita" icon={ImagePlus}>
                <EvidenceList
                  compact
                  allow={false}
                  target={{ visit_id: e.visit_id }}
                />
              </Fold>
            )}
          </li>
        ))}
      </ol>
      {full && rows.length > 6 && (
        <button type="button" onClick={() => expand(!all)} aria-expanded={all}>
          <History size={17} />
          {all
            ? "Resumir histórico"
            : "Ver histórico completo (" + rows.length + ")"}
          <ChevronRight size={15} className="if-history-indicator" />
        </button>
      )}
    </Panel>
  );
}
function VisitHistory({ ticket: t }: { ticket: TicketDetail }) {
  return (
    <Fold title={"Visitas · " + t.visit_count} icon={MapPin}>
      {!t.visits.length && <small>Nenhuma tentativa registrada.</small>}
      {t.visits.map((v) => (
        <div className="if-stack" key={v.id}>
          <strong>
            <Truck size={17} /> {v.team}
          </strong>
          <dl className="if-ledger">
            <div>
              <dt>Despacho</dt>
              <dd>{stamp(v.dispatched_at)}</dd>
            </div>
            <div>
              <dt>Chegada</dt>
              <dd>{v.arrived_at ? stamp(v.arrived_at) : "Sem registro"}</dd>
            </div>
            {v.started_at && (
              <div>
                <dt>Início</dt>
                <dd>{stamp(v.started_at)}</dd>
              </div>
            )}
            <div>
              <dt>Fim</dt>
              <dd>{v.finished_at ? stamp(v.finished_at) : "Em aberto"}</dd>
            </div>
          </dl>
          {v.no_photo_reason && <small>Sem foto · {v.no_photo_reason}</small>}
          {v.meter_code && <p>Medidor · {v.meter_code}</p>}
          {v.materials && <p>Aplicado · {v.materials}</p>}
          {v.remedy && (
            <p>
              {v.remedy} · {v.owner}
            </p>
          )}
        </div>
      ))}
    </Fold>
  );
}
function VisitSummary({ ticket }: { ticket: TicketDetail }) {
  const first = ticket.visits.find((x) => x.arrived_at)?.arrived_at;
  const seconds = (a: string, b: string) =>
    Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 1000));
  const pauses = ticket.events.flatMap((start, i, events) => {
    if (
      start.action !== "finish" ||
      !["exhibitor", "internal"].includes(start.state)
    )
      return [];
    const end = events.slice(i + 1).find((e) => e.state !== start.state);
    return end
      ? [
          {
            cause: start.cause,
            state: start.state,
            seconds: seconds(start.at, end.at),
          },
        ]
      : [];
  });
  return (
    <>
      <dl className="if-ledger if-durations">
        <div>
          <dt>Até a chegada</dt>
          <dd>{duration(first ? seconds(ticket.created_at, first) : null)}</dd>
        </div>
        <div>
          <dt>Até a conclusão</dt>
          <dd>
            {duration(
              ticket.closed_at
                ? seconds(ticket.created_at, ticket.closed_at)
                : null,
            )}
          </dd>
        </div>
        {(["exhibitor", "internal"] as const).map((state) => {
          const matching = pauses.filter((x) => x.state === state);
          return matching.length ? (
            <div key={state}>
              <dt>
                {state === "exhibitor"
                  ? "Espera pelo expositor"
                  : "Espera pela feira"}
              </dt>
              <dd>{duration(matching.reduce((n, p) => n + p.seconds, 0))}</dd>
            </div>
          ) : null;
        })}
      </dl>
      {pauses.length > 0 && (
        <small>
          Retorno ·{" "}
          {Array.from(
            new Set(pauses.map((p) => textLabel(reasons, p.cause))),
          ).join(", ")}
        </small>
      )}
    </>
  );
}
function TicketBody({ t, full }: { t: TicketDetail; full: boolean }) {
  const s = useScope(),
    Heading = full ? "h1" : "h2";
  return (
    <div
      className={full ? "if-split if-ticket-full" : "if-stack if-brief-ticket"}
    >
      <div className="if-stack">
        <article className="if-panel if-ticket-detail">
          <div className="if-visit-identity">
            <div className="if-section">
              <span className="if-number">{t.protocol}</span>
              <State ticket={t} />
            </div>
            <div className="if-place">
              <Heading>
                {t.place}
                {t.entry_code ? " · " + t.entry_code : ""}
              </Heading>
              <strong>{services[t.service]}</strong>
              <small>
                <MapPin size={16} /> {t.sector}
                {t.team && (
                  <>
                    {" "}
                    · <Truck size={16} /> {t.team}
                  </>
                )}
              </small>
            </div>
            {t.entered_at && (
              <span className="if-ticket-pulse">
                <Clock3 size={16} />
                <b>{elapsed(t.entered_at, s.serverAt)} min</b> de espera
              </span>
            )}
          </div>
          {t.priority > 0 && (
            <p className="if-alert">
              <Flag size={17} />
              {t.priority === 2 ? "Urgente" : "Prioritária"}
              {t.priority_reason ? " · " + t.priority_reason : ""}
            </p>
          )}
          {t.different && (
            <p className="if-alert">
              <Flag size={17} />
              Outro problema informado pelo solicitante.
            </p>
          )}
          {t.repeat_count > 0 && (
            <p className="if-alert">
              <Phone size={18} />
              {t.repeat_count === 1
                ? "1 contato adicional consolidado"
                : t.repeat_count + " contatos adicionais consolidados"}{" "}
              neste pedido.
            </p>
          )}
          {t.cause && (
            <span className="if-priority">
              <Flag size={16} />
              {reasons[t.cause]}
            </span>
          )}
          {t.description.length > 220 ? (
            <Fold title="Descrição do pedido">
              <p>{t.description}</p>
            </Fold>
          ) : (
            <p>{t.description}</p>
          )}
          {full && t.state === "done" && <VisitSummary ticket={t} />}
          <div className="if-quick-actions">
            <NextActions ticket={t} />
          </div>
          {!s.can("central") && !(s.can("field") && t.mine) && (
            <Link
              className="if-btn"
              to={s.href(mapPath, { tipo: "demanda", id: t.id })}
            >
              <MapPin size={18} />
              Como chegar no mapa
            </Link>
          )}
          {!full && (
            <Link
              className="if-text"
              to={s.href("demandas/" + t.id, s.filters)}
              state={{ infraOrigin: "demandas" }}
            >
              Abrir ficha completa <ArrowRight size={17} />
            </Link>
          )}
          {t.location_id &&
            ["energy", "fault"].includes(t.service) &&
            (s.can("coord", "central", "technical") ||
              (s.can("field") && t.mine)) && (
              <Link
                className="if-text"
                to={s.href("energia", {
                  id: t.location_id,
                  tipo: "local",
                  origem: "demandas",
                })}
              >
                Declaração e medidores <ChevronRight size={16} />
              </Link>
            )}
        </article>
        {full && (
          <>
            <VisitHistory ticket={t} />
            {s.can("coord", "stock", "cost", "audit") && (
              <Link
                className="if-btn"
                to={s.href("materiais", {
                  tipo: "demanda",
                  id: t.id,
                  estado: "requests",
                  origem: "demandas",
                })}
              >
                Materiais do atendimento <ChevronRight size={16} />
              </Link>
            )}
            <Fold title="Evidências" icon={ImagePlus}>
              <EvidenceList
                compact
                target={{ request_id: t.id }}
                allow={s.can("central") || t.mine}
              />
            </Fold>
            {s.can("cost") && (
              <Fold title="Custos do atendimento" icon={Banknote}>
                <Suspense fallback={<Loading />}>
                  <Costs target={{ request_id: t.id }} />
                </Suspense>
              </Fold>
            )}
            {s.can("central") && <AdminActions t={t} />}
            {s.can("coord") && (
              <Suspense fallback={<Loading />}>
                <NewWork ticket={t} />
              </Suspense>
            )}
          </>
        )}
      </div>
      <div className="if-stack">
        {full && <Replies t={t} />}
        <Timeline ticket={t} full={full} />
      </div>
    </div>
  );
}
export function TicketSheet({
  id,
  full = false,
}: {
  id: string;
  full?: boolean;
}) {
  const s = useScope(),
    query = useRead<TicketDetail>("request", { id });
  if (query.denied && s.can("field") && !s.can("central"))
    return (
      <Empty
        title="Atendimento indisponível"
        action={
          <Link className="if-btn" to={s.href("dashboard")}>
            Conferir meu turno
          </Link>
        }
      >
        A atribuição pode ter mudado. Confira seu turno ou fale com a central.
      </Empty>
    );
  return (
    <Resource query={query}>{(t) => <TicketBody t={t} full={full} />}</Resource>
  );
}
const statusNames: Record<string, string> = {
  active: "Em aberto",
  unassigned: "Sem equipe",
  mine: "Minha equipe",
  ...Object.fromEntries(
    Object.entries(states).filter(
      ([k]) => !["merged", "review", "queued"].includes(k),
    ),
  ),
  all: "Todas as situações",
};
function lane(t: Ticket) {
  switch (t.state) {
    case "queued":
      return "Prontas para despacho";
    case "received":
      return "Triagem";
    case "assigned":
    case "working":
      return "Em campo";
    case "exhibitor":
    case "internal":
      return "Aguardando retorno";
    default:
      return "Encerradas";
  }
}
function DispatchList() {
  const s = useScope(),
    [q, setQ] = useState(""),
    [offset, setOffset] = useState(0),
    [selected, pick] = useState<string>();
  const [compact, setCompact] = useState(
    () => matchMedia("(max-width:1160px)").matches,
  );
  const raw = s.filters.estado === "queued" ? "unassigned" : s.filters.estado;
  const filter = raw && Object.hasOwn(statusNames, raw) ? raw : "active",
    limit = 20;
  const deferred = useDeferredValue(q.trim());
  const tickets = useRead<Board>("requests", {
    ...s.period,
    board: true,
    q: deferred || undefined,
    state: filter,
    cause: s.filters.causa,
    service: s.filters.servico,
    offset,
    limit,
  });
  const counts = tickets.value?.counts;
  const readOnly = !s.can("central", "field", "technical", "audit");
  const current =
    selected ?? (!compact ? tickets.value?.rows[0]?.id : undefined);
  const reset = () => {
    setOffset(0);
    pick(undefined);
  };
  const changeStatus = (estado: string) => {
    reset();
    s.update({ estado, causa: undefined });
  };
  const clear = () => {
    setQ("");
    reset();
    s.navigate(
      s.href("demandas", {
        estado: "all",
        setor: undefined,
        de: undefined,
        ate: undefined,
      }),
    );
  };
  useEffect(() => {
    const mq = matchMedia("(max-width:1160px)");
    const resize = () => {
      setCompact(mq.matches);
      pick(undefined);
    };
    mq.addEventListener("change", resize);
    return () => mq.removeEventListener("change", resize);
  }, []);
  useEffect(() => {
    if (offset && tickets.value && offset >= tickets.value.total) setOffset(0);
  }, [tickets.value, offset]);
  return (
    <>
      <PageHeader
        title="Demandas"
        styleName="if-dispatch-head"
        search={
          <>
            <Finder
              label="Buscar demanda"
              placeholder="Protocolo, local ou setor"
              compact="Buscar demanda"
              value={q}
              onChange={(v) => {
                setQ(v);
                reset();
              }}
              shortcut
            />
            <select
              aria-label="Situação"
              value={filter}
              onChange={(e) => changeStatus(e.target.value)}
            >
              {Object.entries(statusNames).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                  {counts ? " · " + (counts[k] ?? 0) : ""}
                </option>
              ))}
            </select>
            <select
              aria-label="Serviço"
              value={s.filters.servico ?? ""}
              onChange={(e) => {
                reset();
                s.update({ servico: e.target.value || undefined });
              }}
            >
              <option value="">Serviços</option>
              {Object.entries(services).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </>
        }
      >
        {s.can("central") && <OpenRequest />}
      </PageHeader>
      {s.filters.causa && (
        <div>
          <button
            onClick={() => {
              reset();
              s.update({ causa: undefined });
            }}
          >
            {textLabel(reasons, s.filters.causa)} · Limpar causa <X size={17} />
          </button>
        </div>
      )}
      <div
        className={
          "if-request-room " + (readOnly || !current ? "if-stack" : "if-split")
        }
      >
        <section className="if-panel if-dispatch">
          <header className="if-section">
            <h2>
              <ClipboardList size={21} />
              Fila de atendimento
            </h2>
            {tickets.value?.oldest &&
              ["active", "all", "unassigned"].includes(filter) &&
              !s.filters.causa && (
                <span className="if-oldest">
                  <Clock3 size={15} /> Maior espera{" "}
                  <b>{elapsed(tickets.value.oldest, s.serverAt)} min</b>
                </span>
              )}
            {!!tickets.value?.rows.length &&
            (q || s.filters.estado || s.filters.servico) ? (
              <button className="if-link" type="button" onClick={clear}>
                Limpar filtros
              </button>
            ) : null}
          </header>
          <Resource query={tickets}>
            {(p) => (
              <>
                {p.rows.length ? (
                  <TicketQueue
                    rows={p.rows}
                    render={(t, previous) => (
                      <Fragment key={t.id}>
                        {["active", "all"].includes(filter) &&
                          (!previous || lane(previous) !== lane(t)) && (
                            <h3 className="if-lane-title" data-phase={t.state}>
                              {lane(t)}
                            </h3>
                          )}
                        <TicketRow
                          ticket={t}
                          onSelect={() => pick(t.id)}
                          selected={current === t.id}
                        />
                      </Fragment>
                    )}
                  />
                ) : !p.counts.all &&
                  !deferred &&
                  !s.filters.servico &&
                  !s.filters.setor &&
                  !s.filters.de &&
                  !s.filters.ate ? (
                  <Empty title="Nenhuma demanda nesta edição" />
                ) : (
                  <Empty
                    title="Nenhum resultado neste filtro"
                    action={<button onClick={clear}>Limpar filtros</button>}
                  />
                )}
                <Pager
                  total={p.total}
                  limit={limit}
                  set={(n) => {
                    pick(undefined);
                    setOffset(n);
                  }}
                  offset={offset}
                />
              </>
            )}
          </Resource>
        </section>
        {current &&
          !readOnly &&
          (compact ? (
            <Modal
              title="Atendimento"
              open
              onOpenChange={(v) => {
                if (!v) pick(undefined);
              }}
            >
              <TicketSheet id={current} key={current} />
            </Modal>
          ) : (
            <aside className="if-context">
              <TicketSheet key={current} id={current} />
            </aside>
          ))}
      </div>
    </>
  );
}
export default function Dispatch({ id }: { id?: string }) {
  const s = useScope();
  return id ? (
    <TicketSheet key={id} id={id} full />
  ) : (
    <DispatchList
      key={[s.filters.setor, s.filters.de, s.filters.ate].join("/")}
    />
  );
}
