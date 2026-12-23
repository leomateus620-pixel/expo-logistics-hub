import { isCurrent } from "./shift";
import { useId, useState, type ReactNode } from "react";
import { Link } from "@/lib/app-router";
import {
  ArrowUpRight,
  ArrowRight,
  Boxes,
  CalendarClock,
  ChartNoAxesColumn,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock3,
  Construction,
  Flag,
  HardHat,
  Radio,
  TriangleAlert,
  UsersRound,
  Wallet,
} from "lucide-react";
import {
  duration,
  elapsed,
  services,
  reasons,
  money,
  number,
  percent,
  textLabel,
  time,
  type Filters,
  type Ticket,
  type Team,
  type Page,
} from "./domain";
import { useRead, useScope } from "./scope";
import { Resource, Empty, Modal, Panel } from "./ui";
import { Claim, TicketQueue, ServiceIcon, type Board } from "./TicketParts";
import type { WorkList } from "./works/model";
import type { Item, Summary as Inventory } from "./stock/model";

interface Summary {
  received: number;
  completed: number;
  cohort_done: number;
  visits: number;
  returns: number;
  first_resolved: number;
  first_closed: number;
  first: { n: number; median: number | null };
  waiting: { n: number; median: number | null };
  finance?: {
    approved: number | null;
    executed: number;
    balance: number | null;
    free: number | null;
    committed: number;
    by_discipline: { label: string; amount: number }[];
  };
  portfolio?: {
    critical: number;
    overdue: number;
    active: number;
    progress: number | null;
    measured: number;
    total: number;
  };
  procurement?: { late: number; open: number };
  power?: { undeclared: number; shortage: number; unplanned: number };
  prevention?: { pending: number; expired: number; undefined: number };
  office?: { sent: number; overdue: number };
}

const indicators = [
  { name: "Sem equipe", icon: UsersRound, state: "unassigned" },
  { name: "Em triagem", icon: ClipboardList, state: "received" },
  { name: "Em atendimento", icon: HardHat, state: "working" },
  { name: "Concluídas", icon: CheckCircle2, state: "done" },
];
function Flow({ board }: { board: Board }) {
  const s = useScope();
  return (
    <nav className="if-flow" aria-label="Atendimentos por situação">
      {indicators.map((k) => (
        <Link
          key={k.state}
          data-state={k.state}
          to={s.href("demandas", { estado: k.state })}
        >
          <k.icon size={16} />
          <span>{k.name}</span>
          <b>{number(board.counts[k.state] ?? 0, 0)}</b>
        </Link>
      ))}
    </nav>
  );
}
function Next({ ticket: t }: { ticket: Ticket }) {
  const s = useScope();
  const detail = s.can("central", "field", "technical", "audit");
  return (
    <article className="if-next-line">
      <Link
        className="if-next-link"
        to={
          detail
            ? s.href("demandas/" + t.id)
            : s.href("demandas", { estado: "unassigned", servico: t.service })
        }
        state={{ infraOrigin: "dashboard" }}
      >
        <span className="if-next-glyph" data-service={t.service}>
          <ServiceIcon service={t.service} size={21} />
        </span>
        <span>
          <strong>
            {t.place}
            {t.entry_code && " · " + t.entry_code}
          </strong>{" "}
          <span>{services[t.service]}</span>
          <small>
            {t.sector} · {t.protocol}
          </small>
          {t.priority > 0 && (
            <small className="if-priority">
              <Flag size={14} /> {t.priority === 2 ? "Urgente" : "Prioridade"}
              {t.priority_reason && " · " + t.priority_reason}
            </small>
          )}
        </span>
        {t.entered_at && (
          <span className="if-next-time">
            <Clock3 size={15} />
            {elapsed(t.entered_at, s.serverAt)} min
          </span>
        )}
        {!s.can("central") && <ChevronRight size={17} />}
      </Link>
      <Claim ticket={t} compact />
    </article>
  );
}
const queueLabel = {
  energy: "Energia",
  fault: "Falha elétrica",
  water: "Água",
  sewage: "Esgoto",
  maintenance: "Manutenção",
  other: "Outros",
};
function Queue({ board: b }: { board: Board }) {
  const [expanded, expand] = useState(false);
  const breakdown = useId();
  const s = useScope(),
    filtered = !!(s.filters.de || s.filters.ate || s.filters.setor);
  return (
    <section className="if-brief if-ready">
      <div className="if-brief-head">
        <h2>
          <Radio size={19} />
          Próximos atendimentos
        </h2>
        <Link
          to={s.href("demandas", { estado: b.total ? "unassigned" : "active" })}
        >
          {b.total ? "Ver todos" : "Em aberto"} (
          {b.total || b.counts.active || 0}) <ArrowRight size={16} />
        </Link>
      </div>
      {!b.rows.length ? (
        <Empty
          title={
            filtered
              ? "Nenhum resultado neste filtro"
              : "Nenhum pedido pronto para despacho"
          }
          action={
            filtered ? (
              <button
                onClick={() =>
                  s.update({ setor: undefined, de: undefined, ate: undefined })
                }
              >
                Limpar filtros
              </button>
            ) : b.counts.received ? (
              <Link
                className="if-btn"
                to={s.href("demandas", { estado: "received" })}
              >
                Triar {b.counts.received}
              </Link>
            ) : undefined
          }
        >
          {!filtered &&
            !b.counts.received &&
            (s.intake
              ? "O formulário está recebendo solicitações."
              : "O formulário desta edição está fechado.")}
        </Empty>
      ) : (
        <>
          <TicketQueue
            rows={b.rows}
            render={(t) => <Next ticket={t} key={t.id} />}
          />
          <div className="if-ready-footer">
            <span>
              <Clock3 size={15} />
              Maior espera{" "}
              <b>
                {b.oldest
                  ? elapsed(b.oldest, s.serverAt) + " min"
                  : "Sem medição"}
              </b>
            </span>
            <button
              type="button"
              aria-controls={breakdown}
              aria-expanded={expanded}
              onClick={() => expand((open) => !open)}
            >
              <ClipboardList size={15} /> Por serviço <ChevronDown size={15} />
            </button>
            <nav id={breakdown} aria-label="Sem equipe por serviço">
              {b.services.map((v) => (
                <Link
                  key={v.service}
                  title={services[v.service] + " · Desde " + time(v.oldest)}
                  to={s.href("demandas", {
                    estado: "unassigned",
                    servico: v.service,
                  })}
                >
                  <ServiceIcon service={v.service} size={15} />
                  {queueLabel[v.service]} <strong>{v.n}</strong>
                </Link>
              ))}
            </nav>
          </div>
        </>
      )}
    </section>
  );
}
function TeamRing({ active }: { active: Team[] }) {
  const free = active.filter(
    (t) => t.available && !t.busy && !t.request_id,
  ).length;
  const busy = active.filter((t) => t.busy || t.request_id).length;
  const paused = active.length - free - busy;
  const series = [
    ["Livres", free],
    ["Em serviço", busy],
    ["Em pausa", paused],
  ] as const;
  return (
    <div className="if-roster-ring">
      <div
        className="if-ring"
        role="img"
        aria-label={
          number(active.length) +
          " equipes em turno. " +
          series.map(([label, n]) => label + " " + n).join(". ")
        }
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="43" />
          {active.length > 0 &&
            series.map(([label, n], i) => {
              const length = (100 * n) / active.length;
              const start =
                (series.slice(0, i).reduce((sum, [, count]) => sum + count, 0) *
                  100) /
                active.length;
              return (
                n > 0 && (
                  <circle
                    key={label}
                    data-part={i}
                    cx="50"
                    cy="50"
                    r="43"
                    pathLength="100"
                    strokeDasharray={length + " " + (100 - length)}
                    strokeDashoffset={-start}
                  />
                )
              );
            })}
        </svg>
        <div>
          <b>{active.length}</b>em turno
        </div>
      </div>
      <div>
        {series.map(([label, n], i) => (
          <div key={label}>
            <i data-part={i} />
            <span>{label}</span>
            <b>{n}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
function Coverage() {
  const s = useScope(),
    teams = useRead<Team[]>("teams");
  return (
    <Resource query={teams}>
      {(rows) => {
        const active = rows.filter((t) =>
          t.shifts.some((x) => isCurrent(x, s.serverAt)),
        );
        return (
          <section className="if-brief if-roster">
            <div className="if-brief-head">
              <h2>
                <UsersRound size={19} />
                Equipes de campo
              </h2>
              <Link to={s.href("equipes")}>
                Turnos <ArrowUpRight size={16} />
              </Link>
            </div>
            <TeamRing active={active} />
            {active.length ? (
              <div className="if-roster-links">
                {active.slice(0, 2).map((t) => (
                  <Link
                    key={t.id}
                    to={
                      t.request_id &&
                      s.can("central", "technical", "audit", "field")
                        ? s.href("demandas/" + t.request_id)
                        : s.href("equipes")
                    }
                    state={{ infraOrigin: "dashboard" }}
                  >
                    <HardHat size={16} />
                    <b>{t.name}</b>
                    <span>
                      {t.busy || t.request_id
                        ? "Em serviço"
                        : t.available
                          ? "Livre"
                          : "Em pausa"}
                    </span>
                    <ChevronRight size={15} />
                  </Link>
                ))}
              </div>
            ) : (
              <Link className="if-roster-empty" to={s.href("equipes")}>
                {rows.length
                  ? "Nenhum turno em andamento"
                  : "Cadastrar primeira equipe"}{" "}
                <ArrowRight size={16} />
              </Link>
            )}
          </section>
        );
      }}
    </Resource>
  );
}
function Issues({ board: b }: { board: Board }) {
  const s = useScope(),
    causes = Object.entries(b.blocked).sort(
      ([, a], [, z]) => (z ?? 0) - (a ?? 0),
    );
  const total = (b.counts.exhibitor ?? 0) + (b.counts.internal ?? 0);
  return (
    <section className="if-brief if-blockers" data-alert={total > 0}>
      <div className="if-brief-head">
        <h2>
          <TriangleAlert size={18} />
          Bloqueios
        </h2>
        <b>{total}</b>
      </div>
      <div className="if-reason-bar" aria-hidden="true">
        {(["exhibitor", "internal"] as const).map((key) => (
          <span key={key} style={{ flex: b.counts[key] ?? 0 }} />
        ))}
      </div>
      <div className="if-reason-totals">
        {(["exhibitor", "internal"] as const).map((key) => (
          <Link key={key} to={s.href("demandas", { estado: key })}>
            {key === "exhibitor" ? "Expositor" : "Infraestrutura"}
            <b>{b.counts[key] ?? 0}</b>
          </Link>
        ))}
      </div>
      {causes.length ? (
        <div className="if-reason-links">
          {causes.slice(0, 2).map(([k, n]) => (
            <Link
              key={k}
              to={s.href("demandas", {
                estado: "active",
                causa: k as Filters["causa"],
              })}
            >
              <span>{textLabel(reasons, k)}</span>
              <b>{n}</b>
              <ArrowUpRight size={16} />
            </Link>
          ))}
        </div>
      ) : (
        <small>Sem impedimentos registrados.</small>
      )}
      {causes.length > 2 && (
        <Link className="if-text" to={s.href("relatorios")}>
          Todas as causas <ArrowRight size={15} />
        </Link>
      )}
    </section>
  );
}
function Fronts() {
  const s = useScope(),
    works = useRead<WorkList>("works", { ...s.period, limit: 2 });
  return (
    <Resource query={works}>
      {(page) => (
        <section className="if-brief if-fronts">
          <div className="if-brief-head">
            <h2>
              <Construction size={19} />
              Obras e serviços
            </h2>
            <Link to={s.href("obras")}>
              Ver {page.total}
              <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="if-brief-states">
            <Link to={s.href("obras", { estado: "running" })}>
              <b>{page.running}</b> em execução
            </Link>
            <Link
              to={s.href("obras", { estado: "critical" })}
              data-alert={!!page.critical}
            >
              <b>{page.critical}</b>{" "}
              {page.critical === 1 ? "crítica" : "críticas"}
            </Link>
          </div>
          {page.rows.length ? (
            page.rows.map((x) => (
              <Link
                to={s.href("obras/" + x.id)}
                className="if-front-line"
                key={x.id}
                state={{ infraOrigin: "dashboard" }}
              >
                <span>{x.title}</span>
                {x.progress != null ? (
                  <>
                    <b>{number(x.progress, 2)}%</b>
                    <progress
                      aria-label={"Avanço de " + x.title}
                      max={100}
                      value={x.progress}
                    />
                  </>
                ) : (
                  <small>
                    {x.issues.includes("overdue") ? "Em atraso" : "Sem medição"}
                  </small>
                )}
              </Link>
            ))
          ) : (
            <small>Sem obras neste período.</small>
          )}
        </section>
      )}
    </Resource>
  );
}
function Materials() {
  const s = useScope(),
    items = useRead<Page<Item>>("stock", {
      ...s.period,
      state: "short",
      limit: 2,
    });
  const total = useRead<Inventory>(
    "stock_summary",
    s.period,
    items.value?.total === 0,
  );
  return (
    <Resource query={items}>
      {(page) => (
        <section className="if-brief if-supply">
          <div className="if-brief-head">
            <h2>
              <Boxes size={19} />
              Materiais
            </h2>
            <Link to={s.href("materiais")}>
              Estoque
              <ArrowUpRight size={16} />
            </Link>
          </div>
          <Link
            className="if-supply-total"
            to={s.href("materiais", { estado: "short" })}
          >
            <b>{page.total}</b>
            {page.total === 1 ? "variante a suprir" : "variantes a suprir"}
            <ChevronRight size={16} />
          </Link>
          {page.rows.length ? (
            page.rows.map((x) => (
              <Link
                key={x.id}
                className="if-small-row"
                to={s.href("materiais", {
                  estado: "short",
                  tipo: "material",
                  id: x.id,
                })}
              >
                <span>
                  {x.label} · {x.code}
                </span>
                <strong>
                  {number(x.needed, 3)} {x.unit}
                </strong>
              </Link>
            ))
          ) : (
            <Resource query={total}>
              {(data) =>
                data.by_unit.length ? (
                  <div className="if-balances">
                    {data.by_unit.slice(0, 3).map((x) => (
                      <Link
                        key={x.unit}
                        className="if-small-row"
                        to={s.href("materiais")}
                      >
                        <b>
                          {number(x.free, 3)} {x.unit}
                        </b>
                        <small>livres</small>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <small>Sem saldo informado.</small>
                )
              }
            </Resource>
          )}
        </section>
      )}
    </Resource>
  );
}

function Activity({ data }: { data: Summary }) {
  const s = useScope();
  const series = [
    ["Pedidos", data.received],
    ["Visitas", data.visits],
    ["Conclusões", data.completed],
  ] as const;
  const top = Math.max(1, ...series.map(([, n]) => n));
  return (
    <section className="if-brief if-activity">
      <div className="if-brief-head">
        <h2>
          <ChartNoAxesColumn size={18} />
          No período
        </h2>
        <Link to={s.href("relatorios")}>
          Detalhar <ArrowUpRight size={16} />
        </Link>
      </div>
      <Link to={s.href("relatorios")} className="if-activity-plot">
        {series.map(([label, n], i) => (
          <span key={label}>
            <span>{label}</span>
            <i>
              <i style={{ width: (100 * n) / top + "%" }} data-series={i} />
            </i>
            <b>{number(n)}</b>
          </span>
        ))}
      </Link>
      <small>
        Espera mediana · <strong>{duration(data.waiting.median)}</strong>
      </small>
    </section>
  );
}
function Budget({ finance: f }: { finance: NonNullable<Summary["finance"]> }) {
  const s = useScope(),
    total = f.approved,
    used = f.executed + f.committed,
    href = s.href("relatorios", { estado: "finance" });
  const denominator =
    total != null && total > 0 && f.executed >= 0
      ? Math.max(used, total)
      : null;
  return (
    <section className="if-brief if-budget">
      <div className="if-brief-head">
        <h2>
          <Wallet size={18} />
          Orçamento
        </h2>
        <Link to={href}>
          Conferir
          <ArrowUpRight size={16} />
        </Link>
      </div>
      <Link to={href} className="if-budget-details">
        <div>
          <b>{money(f.executed)}</b>
          <small>
            {total == null ? "Sem referência" : "de " + money(total)}
          </small>
        </div>
        {denominator != null && (
          <span className="if-budget-bar" aria-hidden="true">
            <i style={{ width: (f.executed / denominator) * 100 + "%" }} />
            <i style={{ width: (f.committed / denominator) * 100 + "%" }} />
          </span>
        )}
        <div>
          <small>Executado líquido</small>
          {!!total && total > 0 && <b>{percent(f.executed, total)}</b>}
        </div>
        <div>
          <small>
            <i />
            Em aberto
          </small>
          <b>{money(f.committed)}</b>
        </div>
        {f.free != null && (
          <div data-alert={f.free < 0}>
            <small>Após compromissos</small>
            <b>{money(f.free)}</b>
          </div>
        )}
      </Link>
    </section>
  );
}
function Preparation({ data }: { data: Summary }) {
  const s = useScope();
  const target = (estado: string) => s.href("relatorios", { estado });
  const {
    procurement: orders,
    portfolio: w,
    power: p,
    prevention: x,
    office: o,
  } = data;
  const concerns: { label: string; n: number; to: string }[] = [];
  if (w)
    concerns.push({
      label: "Obras ou marcos em atraso",
      n: w.overdue,
      to: target("portfolio"),
    });
  if (orders)
    concerns.push({
      label: "Pedidos atrasados",
      n: orders.late,
      to: target("procurement"),
    });
  if (p)
    concerns.push(
      {
        label: "Pontos sem declaração",
        n: p.undeclared,
        to: target("power"),
      },
      { label: "Sem planejamento", n: p.unplanned, to: target("power") },
      { label: "Medidores em falta", n: p.shortage, to: target("power") },
    );
  if (x)
    concerns.push(
      {
        label: "Critérios a definir",
        n: x.undefined,
        to: target("prevention"),
      },
      {
        label: "Pendências documentais",
        n: x.pending,
        to: target("prevention"),
      },
      {
        label: "Documentos vencidos",
        n: x.expired,
        to: target("prevention"),
      },
    );
  if (o)
    concerns.push(
      {
        label: "Ofícios sem resposta",
        n: o.sent,
        to: s.href("oficios", { estado: "sent" }),
      },
      {
        label: "Ofícios em atraso",
        n: o.overdue,
        to: s.href("oficios", { estado: "overdue" }),
      },
    );

  const pending = concerns.filter((c) => c.n > 0).sort((a, b) => b.n - a.n);
  const row = (c: (typeof concerns)[number]) => (
    <Link key={c.label} to={c.to} className="if-small-row">
      <span>{c.label}</span>
      <b>{number(c.n)}</b>
      <ArrowUpRight size={15} />
    </Link>
  );
  if (!concerns.length) return null;
  return (
    <section className="if-brief if-prepare">
      <div className="if-brief-head">
        <h2>
          <CalendarClock size={18} />
          Preparação
        </h2>
        <Modal
          title="Preparação da edição"
          trigger={
            <button type="button">
              Ver tudo
              <ArrowRight size={16} />
            </button>
          }
        >
          <div className="if-preparation-list">{concerns.map(row)}</div>
        </Modal>
      </div>
      {pending.length ? (
        pending.slice(0, 3).map(row)
      ) : (
        <small>Nenhuma exceção no período.</small>
      )}
    </section>
  );
}
function Insights() {
  const s = useScope(),
    query = useRead<Summary>("summary", s.period);
  return (
    <Resource query={query}>
      {(data) => (
        <div className="if-brief-grid if-insights">
          <Activity data={data} />
          {s.can("cost") && data.finance && <Budget finance={data.finance} />}
          <Preparation data={data} />
        </div>
      )}
    </Resource>
  );
}
export function DispatchOverview({ modes }: { modes: ReactNode }) {
  const s = useScope(),
    query = useRead<Board>("requests", {
      ...s.period,
      board: true,
      state: "unassigned",
      limit: 3,
    });
  const stock = s.can("stock", "adjust", "coord", "cost", "technical", "audit");
  return (
    <>
      <div className="if-command-mode">
        {modes}
        {query.value && <Flow board={query.value} />}
      </div>
      <Resource query={query}>
        {(board) => (
          <>
            <div className="if-brief-pair">
              <Queue board={board} />
              <Coverage />
            </div>
            <div className="if-brief-grid">
              <Fronts />
              <Issues board={board} />
              {stock && <Materials />}
            </div>
          </>
        )}
      </Resource>
      <Insights />
    </>
  );
}
export function ResourceTeams() {
  const s = useScope(),
    query = useRead<Team[]>("teams");
  return (
    <div className="if-brief-pair">
      <Panel
        title="Recursos em campo"
        icon={HardHat}
        aside={
          <Link className="if-text" to={s.href("equipes")}>
            Ver equipes <ArrowRight size={16} />
          </Link>
        }
      >
        <Resource query={query}>
          {(rows) =>
            rows.length ? (
              rows.slice(0, 5).map((t) => (
                <div className="if-row" key={t.id}>
                  <div>
                    <strong>{t.name}</strong>
                    <small>
                      {t.responsible} ·{" "}
                      {textLabel(
                        { ...services, all: "Multidisciplinar" },
                        t.specialty,
                      )}
                    </small>
                  </div>
                  <span className="if-chip">
                    {t.busy || t.request_id
                      ? "Em serviço"
                      : !t.available
                        ? "Indisponível"
                        : t.shifts.some((x) => isCurrent(x, s.serverAt))
                          ? "Livre"
                          : "Fora de turno"}
                  </span>
                </div>
              ))
            ) : (
              <Empty title="Nenhuma equipe cadastrada" />
            )
          }
        </Resource>
      </Panel>
      <Coverage />
    </div>
  );
}
