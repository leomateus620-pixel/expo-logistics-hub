import { useState, type ReactNode } from "react";
import {
  Banknote,
  Boxes,
  CalendarRange,
  ChartColumn,
  ChevronRight,
  CircleGauge,
  ClipboardCheck,
  ClipboardList,
  Droplets,
  FileCheck2,
  HardHat,
  Inbox,
  ListChecks,
  Mail,
  PackageCheck,
  PackageOpen,
  Repeat2,
  ShieldCheck,
  Timer,
  TriangleAlert,
  Truck,
  UsersRound,
  Waypoints,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { money, number, reasons, services } from "../domain";
import { useScope, useRead } from "../scope";
import { Resource } from "../ui";
import { Curve, Heatmap, Ring, Timing, Volumes } from "./Charts";
import {
  Entries,
  Explain,
  More,
  NoData,
  Panel,
  Tiles,
  Track,
  type Tile,
  type Entry,
} from "./Parts";
import {
  amount,
  canRead,
  distribution,
  lengthLabel,
  percentValue,
  priorities,
  ratio,
  serviceText,
  subsets,
  unitNames,
  type Board,
  type Extract,
  type Open,
  type Report,
  type Row,
  type Slice,
} from "./model";
import { simulate, type Plan } from "./series";

import { recommendations } from "./insights";
function Next({ v, open }: Pick<Board, "v" | "open">) {
  const list = recommendations(v),
    [all, toggle] = useState(false);
  return (
    <Panel
      icon={ListChecks}
      title="Próximas ações"
      className="ir-next"
      action={
        list.length > 3 && (
          <button
            type="button"
            className="ir-more"
            aria-expanded={all}
            onClick={() => toggle(!all)}
          >
            <ClipboardList size={16} />
            {all ? "Recolher" : "Ver todas (" + list.length + ")"}
            <ChevronRight size={16} />
          </button>
        )
      }
    >
      <div className="ir-list">
        {list
          .slice(0, all ? undefined : 3)
          .map(
            ({ topic, target: { section, ...x }, reason, action, owner }) => (
              <button
                key={topic}
                type="button"
                onClick={() => open(section, x)}
              >
                <span>
                  {topic}
                  <small>{reason}</small>
                </span>
                <span>
                  {action}
                  <small>{owner}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ),
          )}
      </div>
      {!list.length && (
        <small>Sem exceções nos indicadores deste recorte.</small>
      )}
    </Panel>
  );
}
function Budget({
  f,
  open,
  brief = false,
}: {
  f: NonNullable<Report["finance"]>;
  open: Open;
  brief?: boolean;
}) {
  return (
    <Panel
      title="Orçamento e execução"
      icon={Banknote}
      action={
        <Explain title="Orçamento e execução">
          <p>
            O saldo desconta o gasto líquido do orçamento aprovado vigente. O
            saldo livre desconta também os compromissos ainda em aberto.
          </p>
          <p>
            O realizado usa a competência do período. Orçamento e compromissos
            mostram a posição até o corte. Os rateios redistribuem o gasto
            original.
          </p>
        </Explain>
      }
    >
      <div className="ir-budget">
        <div>
          <small>Após compromissos</small>
          <strong data-negative={(f.free ?? 0) < 0}>{amount(f.free)}</strong>
        </div>
        {f.approved != null && f.approved > 0 && (
          <>
            <span>{ratio(f.executed, f.approved)} realizado</span>
            <Track value={f.executed} max={f.approved} />
          </>
        )}
      </div>
      <Entries
        open={open}
        items={[
          {
            name: "Aprovado",
            value: amount(f.approved),
            section: "finance",
            subset: "approved",
          },
          { name: "Realizado", value: money(f.executed), section: "finance" },
          {
            name: "Em aberto",
            value: money(f.committed),
            section: "finance",
            subset: "committed",
          },
        ]}
      />
      {!brief && (
        <>
          <div className="ir-pair">
            <span>Saldo orçamentário</span>
            <strong>{amount(f.balance)}</strong>
          </div>
          <Entries
            open={open}
            items={[
              {
                name: "Em estudo",
                value: f.study == null ? "Sem valor" : money(f.study),
                section: "finance",
                subset: "study",
              },
            ]}
          />
        </>
      )}
    </Panel>
  );
}
function Preview({
  source: x,
  title,
  icon,
  render,
  empty,
  action,
  limit = 4,
  children,
}: {
  source: Slice;
  title: string;
  icon: LucideIcon;
  render: (row: Row) => ReactNode;
  empty: string;
  action?: ReactNode;
  limit?: number;
  children?: ReactNode;
}) {
  const s = useScope(),
    query = useRead<Extract>("report_lines", { ...s.period, ...x, limit });
  return (
    <Panel icon={icon} title={title} action={action}>
      <Resource query={query}>
        {(d) => (
          <>
            {children}
            {d.rows.length ? (
              <div className="ir-preview">
                {d.rows.map((r, i) => (
                  <div key={r.id + i}>{render(r)}</div>
                ))}
              </div>
            ) : (
              <NoData title={empty} />
            )}
            {d.total > d.rows.length && (
              <small>
                Exibindo {d.rows.length} de {d.total} registros.
              </small>
            )}
          </>
        )}
      </Resource>
    </Panel>
  );
}
function WorksPreview({ open }: Pick<Board, "open">) {
  return (
    <Preview
      source={{ section: "portfolio" }}
      icon={HardHat}
      title="Frentes de trabalho"
      empty="Sem obras cadastradas"
      action={<More onClick={() => open("portfolio")}>Ver todas</More>}
      render={({ cells: r }) => (
        <>
          <div className="ir-pair">
            <b>{r[0]}</b>
            <strong>{percentValue(r[6] as number | null)}</strong>
          </div>
          <small>
            {r[1]} · {r[4]}
            {r[10] && " · " + r[10]}
          </small>
          {r[6] != null && <Track value={Number(r[6])} />}
          {r[8] && (
            <small className="ir-warn">
              {r[8]}
              {r[11] && " · " + r[11]}
            </small>
          )}
        </>
      )}
    />
  );
}
export function Summary(props: Board) {
  const { v, open } = props,
    s = useScope(),
    w = v.portfolio;
  const tiles: Tile[] = [
    {
      name: "Pedidos recebidos",
      icon: Inbox,
      value: number(v.received),
      caption: v.consolidated + " contatos consolidados",
      action: () => open("received"),
    },
    {
      name: "Na fila",
      icon: Timer,
      value: number(v.queue),
      caption: v.queue
        ? "Maior espera de " + lengthLabel(v.oldest_wait)
        : "Aguardando despacho",
      action: () => open("queue"),
    },
    {
      name: "Obras críticas",
      icon: HardHat,
      value: number(w.critical),
      caption: w.active + " obras ativas",
      action: () => open("portfolio", { subset: "critical" }),
      warning: !!w.critical,
    },
    v.stock
      ? {
          name: "Materiais em falta",
          icon: Boxes,
          value: number(v.stock.pending),
          caption: "Variantes a suprir",
          action: () => open("stock", { subset: "short" }),
          warning: !!v.stock.pending,
        }
      : {
          name: "Avanço físico",
          icon: ChartColumn,
          value: percentValue(w.progress),
          caption: w.measured + " de " + w.total + " obras medidas",
          action: () => open("portfolio", { subset: "measured" }),
        },
  ];
  const empty =
    !v.received &&
    !v.pending &&
    !v.completed &&
    !v.visits &&
    !w.total &&
    !v.stock?.by_unit.length &&
    !v.office?.all &&
    !v.procurement?.orders &&
    !v.power?.eligible &&
    !v.finance?.executed;
  return (
    <>
      <Tiles items={tiles} />
      {empty ? (
        <NoData
          title="Sem registros para o resumo"
          action={
            <Link className="if-btn" to={s.href("dashboard")}>
              Abrir painel
            </Link>
          }
        >
          Você pode conferir os relatórios específicos na barra acima.
        </NoData>
      ) : (
        <>
          <div className="ir-duo">
            <Volumes {...props} />
            <Ring {...props} />
          </div>
          <div className="ir-duo">
            <Next {...props} />
            {v.finance ? (
              <Budget f={v.finance} open={open} brief />
            ) : (
              <WorksPreview open={open} />
            )}
          </div>
        </>
      )}
    </>
  );
}
export function Service({ v, open, go, at }: Board) {
  const s = useScope();
  const peak = Math.max(v.initial_queue, ...v.hours.map((h) => h.peak));
  const reasonsList = Object.entries(v.reasons).sort((a, b) => b[1] - a[1]) as [
    keyof typeof reasons,
    number,
  ][];
  return (
    <>
      <div className="ir-filter-row">
        <label>
          Serviço
          <select
            value={s.filters.servico ?? ""}
            onChange={(e) => s.update({ servico: e.target.value || undefined })}
          >
            <option value="">Todos os serviços</option>
            {Object.entries(services).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <More onClick={() => go("equipes")}>Dimensionar equipes</More>
      </div>
      <Tiles
        items={[
          {
            name: "Recebidos",
            value: number(v.received),
            icon: Inbox,
            caption: "Por abertura",
            action: () => open("received"),
          },
          {
            name: "Conclusões",
            value: number(v.completed),
            icon: ClipboardCheck,
            caption: "Por data de conclusão",
            action: () => open("completed"),
          },
          {
            name: "Visitas",
            value: number(v.visits),
            icon: Wrench,
            caption: v.returns + " pedidos com retorno",
            action: () => open("visits"),
          },
          {
            name: "Pico da fila",
            value: number(peak),
            icon: ChartColumn,
            caption: "Pedidos simultâneos",
            action: () => open("peak_queue"),
          },
        ]}
      />
      <div className="ir-duo">
        <Curve v={v} open={open} at={at} />
        <Panel
          icon={ListChecks}
          title="Resolução"
          action={
            <Explain title="Resolução">
              <p>
                O percentual dos recebidos considera apenas pedidos abertos
                neste período que já estavam concluídos no corte. As conclusões
                gerais também incluem pedidos de períodos anteriores.
              </p>
              <p>
                A solução na primeira visita considera as primeiras visitas
                encerradas no intervalo.
              </p>
            </Explain>
          }
        >
          <Entries
            open={open}
            items={[
              {
                name: "Concluídos entre os recebidos",
                value: ratio(v.cohort_done, v.received),
                caption: v.cohort_done + " de " + v.received,
                section: "cohort_done",
              },
              {
                name: "Solução na primeira visita",
                value: ratio(v.first_resolved, v.first_closed),
                caption:
                  v.first_resolved + " de " + v.first_closed + " encerradas",
                section: "first_resolved",
              },
              {
                name: "Primeiras visitas encerradas",
                value: v.first_closed,
                section: "first_closed",
              },
              {
                name: "Pedidos com retorno",
                value: v.returns,
                section: "returns",
              },
              {
                name: "Contatos consolidados",
                value: v.consolidated,
                section: "consolidated",
              },
            ]}
          />
        </Panel>
      </div>
      <div className="ir-duo">
        <Ring v={v} open={open} />
        <Panel title="Fila e prioridade" icon={TriangleAlert}>
          <Entries
            open={open}
            items={[
              {
                name: "Fila no início",
                value: v.initial_queue,
                section: "initial_queue",
              },
              {
                name: "Fila no corte",
                value: v.queue,
                caption: v.queue
                  ? "Maior espera de " + lengthLabel(v.oldest_wait)
                  : undefined,
                section: "queue",
              },
              ...[2, 1, 0].map((p): Entry => ({
                name: "Prioridade " + priorities[p].toLowerCase(),
                value: distribution(v.distribution, (x) => x.priority === p)
                  .pending,
                section: "pending",
                priority: p,
              })),
            ]}
          />
          <small>A prioridade considera todas as pendências no corte.</small>
        </Panel>
      </div>
      <Heatmap v={v} open={open} at={at} />
      <div className="ir-duo">
        <Timing v={v} open={open} />
        <Panel
          title="Motivos de impedimento"
          icon={Repeat2}
          action={<More onClick={() => open("reasons")}>Ver todos</More>}
        >
          {reasonsList.length ? (
            <Entries
              open={open}
              items={reasonsList.map(([k, n]) => ({
                name: reasons[k],
                section: "reasons",
                cause: k,
                value: n,
                bar: (100 * n) / reasonsList[0][1],
              }))}
            />
          ) : (
            <NoData title="Sem impedimentos encerrados" />
          )}
        </Panel>
      </div>
    </>
  );
}
export function Teams({
  v,
  open,
  plan,
  change,
}: Board & { plan: Plan; change: (p: Plan) => void }) {
  const s = useScope(),
    result = simulate(plan);
  const field = (
    k: keyof Plan,
    label: string,
    max: number,
    min = 0,
    step = "1",
  ) => (
    <label>
      {label}
      <input
        name={k}
        inputMode={step === "1" ? "numeric" : "decimal"}
        type="number"
        value={plan[k]}
        step={step}
        min={min}
        max={max}
        onChange={(e) => change({ ...plan, [k]: e.target.value })}
      />
    </label>
  );
  return (
    <>
      <div className="ir-filter-row">
        <label>
          Serviço
          <select
            value={s.filters.servico ?? ""}
            onChange={(e) => s.update({ servico: e.target.value || undefined })}
          >
            <option value="">Todos os serviços</option>
            {Object.entries(services).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <Link className="if-text" to={s.href("equipes")}>
          Consultar escala
          <ChevronRight size={17} />
        </Link>
      </div>
      <div className="ir-duo">
        <Panel
          title="Dimensionamento de equipe"
          icon={UsersRound}
          action={
            <Explain title="Dimensionamento de equipe">
              <p>
                Divida os minutos disponíveis de cada equipe pela duração de uma
                visita e arredonde para baixo. Depois divida as visitas
                previstas pela capacidade por equipe e arredonde para cima.
              </p>
              <p>
                A simulação admite um atendimento por vez em cada equipe. Ajuste
                as premissas para incluir deslocamentos, pausas e retornos.
              </p>
            </Explain>
          }
        >
          <div className="ir-plan">
            {field("demand", "Visitas previstas", 1000000, 1)}
            {field("minutes", "Minutos por visita", 1440, 0.01, "any")}
            {field("length", "Janela em horas", 24, 0.01, "any")}
            {field("utilization", "Tempo disponível (%)", 100, 0.01, "any")}
            {field("crews", "Equipes previstas (opcional)", 10000)}
            <div className="ir-hint">
              <small>Mediana do serviço</small>
              <strong>{lengthLabel(v.service.median)}</strong>
              <small>{v.service.n} medições</small>
            </div>
          </div>
          <div className="ir-result" role="status">
            {result?.needed ? (
              <>
                <strong>
                  {result.needed} {result.needed > 1 ? "equipes" : "equipe"}
                </strong>
                <span>
                  {result.capacity} visitas por equipe
                  {result.more != null ? " · Reforço de " + result.more : ""}
                </span>
              </>
            ) : (
              <span>
                {result
                  ? "A janela não comporta uma visita completa."
                  : "Informe as visitas e a duração para calcular o reforço."}
              </span>
            )}
          </div>
          <small>
            Simulação editável, sem garantia de capacidade. Começa com a fila no
            corte e a mediana do serviço, quando disponível. Horas e
            disponibilidade são hipóteses.
          </small>
        </Panel>
        {canRead(s, "shifts") ? (
          <Preview
            title="Turnos previstos"
            icon={CalendarRange}
            source={{
              section: "shifts",
              service: s.filters.servico as keyof typeof services,
            }}
            empty="Sem escala para o período"
            action={<More onClick={() => open("shifts")}>Ver turnos</More>}
            render={({ cells: r }) => (
              <>
                <div className="ir-pair">
                  <b>{r[0]}</b>
                  <strong>{number(Number(r[4]))} h</strong>
                </div>
                <small>
                  {String(r[2]).slice(0, 16)} a {String(r[3]).slice(0, 16)}
                </small>
                <small>
                  {r[5]} visitas · {r[6]} com solução
                </small>
              </>
            )}
          >
            <small>
              São horas de escala. O setor filtra apenas as visitas.
            </small>
          </Preview>
        ) : (
          <Panel title="Escala" icon={CalendarRange}>
            <small>Escala indisponível para este perfil.</small>
          </Panel>
        )}
      </div>
      <Panel title="Tempo por equipe e serviço" icon={Timer}>
        {v.teams.length ? (
          <div className="ir-data-table">
            <table>
              <caption>
                Do início do serviço ao encerramento. Sem início registrado,
                considera a chegada.
              </caption>
              <thead>
                <tr>
                  <th>Equipe e serviço</th>
                  <th>Visitas</th>
                  <th>Média</th>
                  <th>Mediana</th>
                  <th>P90</th>
                </tr>
              </thead>
              <tbody>
                {v.teams.map((t) => (
                  <tr key={JSON.stringify([t.name, t.service])}>
                    <th scope="row">
                      <button
                        type="button"
                        onClick={() =>
                          open("service", { service: t.service, team: t.name })
                        }
                      >
                        {t.name} · {serviceText(t.service)}
                        <ChevronRight size={15} />
                      </button>
                    </th>
                    <td>{t.n}</td>
                    <td>{lengthLabel(t.duration.mean)}</td>
                    <td>{lengthLabel(t.duration.median)}</td>
                    <td>{lengthLabel(t.duration.p90)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <NoData title="Sem visitas encerradas">
            Os tempos estarão disponíveis depois da primeira visita encerrada.
          </NoData>
        )}
      </Panel>
    </>
  );
}
export function Works({ v, open }: Board) {
  const w = v.portfolio,
    f = v.finance;
  return (
    <>
      <Tiles
        items={[
          {
            name: "Obras ativas",
            icon: HardHat,
            value: w.active,
            caption: w.total + " na carteira",
            action: () => open("portfolio", { subset: "active" }),
          },
          {
            name: "Críticas",
            icon: TriangleAlert,
            value: w.critical,
            warning: !!w.critical,
            caption: "Uma vez por obra",
            action: () => open("portfolio", { subset: "critical" }),
          },
          {
            name: "Em atraso",
            icon: Timer,
            value: w.overdue,
            caption: "Prazo ou marco vencido",
            action: () => open("portfolio", { subset: "overdue" }),
          },
          {
            name: "Avanço médio",
            icon: ChartColumn,
            value: percentValue(w.progress),
            caption: w.measured + " de " + w.total + " medidas",
            action: () => open("portfolio", { subset: "measured" }),
          },
        ]}
      />
      <div className="ir-duo">
        <WorksPreview open={open} />
        <Panel title="Avanço físico" icon={ListChecks}>
          <small>
            Média simples das obras medidas e não canceladas. Cada obra com
            etapas usa seus próprios pesos aprovados.
          </small>
          <Entries
            open={open}
            items={[
              {
                name: "Com medição",
                value: w.measured,
                section: "portfolio",
                subset: "measured",
              },
              {
                name: "A recolher ou conferir",
                value: w.collection,
                section: "portfolio",
                subset: "collection",
              },
              {
                name: "Marcos, medições e trechos",
                value: "Abrir",
                section: "milestones",
              },
            ]}
          />
        </Panel>
      </div>
      {f && (
        <div className="ir-duo">
          <Budget f={f} open={open} />
          <Panel
            title="Gasto por disciplina"
            icon={Banknote}
            action={<More onClick={() => open("finance")}>Extrato</More>}
          >
            {f.by_discipline.length ? (
              <div className="ir-preview">
                {f.by_discipline.map((x, i) => (
                  <div key={i}>
                    <div className="ir-pair">
                      <b>{x.label}</b>
                      <strong>{money(x.amount)}</strong>
                    </div>
                    <Track
                      value={Math.abs(x.amount)}
                      max={Math.max(
                        1,
                        ...f.by_discipline.map((b) => Math.abs(b.amount)),
                      )}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <NoData title="Sem gasto reconhecido" />
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
export function Materials({ v, open }: Board) {
  const s = useScope(),
    b = v.stock,
    p = v.procurement;
  const [unit, set] = useState("");
  const list = b?.by_unit ?? [],
    u = list.find((x) => x.unit === unit) ?? list[0];
  return (
    <>
      {b && (
        <Tiles
          items={[
            {
              name: "Em falta",
              value: b.pending,
              icon: PackageOpen,
              caption: "Variantes a suprir",
              action: () => open("stock", { subset: "short" }),
            },
            {
              name: "Fora do depósito",
              value: b.field,
              icon: Truck,
              caption: "Em campo ou emprestadas",
              action: () => open("stock", { subset: "field" }),
            },
            {
              name: "Vencidas",
              value: b.overdue,
              icon: Timer,
              caption: "Variantes com devolução vencida",
              action: () => open("stock", { subset: "overdue" }),
            },
            {
              name: "Sem contagem",
              value: b.unreviewed,
              icon: ClipboardList,
              caption: "Cobertura incompleta",
              action: () => open("stock", { subset: "uncounted" }),
            },
          ]}
        />
      )}
      <div className="ir-duo">
        <Panel
          title="Consumo e inventário"
          icon={Boxes}
          action={<More onClick={() => open("stock")}>Ver variantes</More>}
        >
          {u ? (
            <>
              <div className="ir-filter-row">
                <label>
                  Unidade
                  <select value={u.unit} onChange={(e) => set(e.target.value)}>
                    {list.map((k) => (
                      <option key={k.unit}>{k.unit}</option>
                    ))}
                  </select>
                </label>
                <More onClick={() => open("stock", { unit: u.unit })}>
                  Conferir {u.unit}
                </More>
              </div>
              <div className="ir-stock">
                {(Object.keys(unitNames) as (keyof typeof unitNames)[]).map(
                  (k) => (
                    <button
                      type="button"
                      key={k}
                      onClick={() => open("stock", { unit: u.unit })}
                    >
                      <span>{unitNames[k]}</span>
                      <strong>
                        {number(u[k], 3)} {u.unit}
                      </strong>
                    </button>
                  ),
                )}
              </div>
              <small>
                Movimento no período e saldos no corte. O estoque de depósito é
                compartilhado entre setores.
              </small>
            </>
          ) : (
            <NoData title="Sem materiais cadastrados" />
          )}
        </Panel>
        <div className="ir-stack">
          {p && (
            <Panel title="Fornecedores e entregas" icon={Truck}>
              <Entries
                open={open}
                items={[
                  {
                    name: "Pedidos",
                    value: p.orders,
                    caption: p.suppliers + " fornecedores",
                    section: "procurement",
                  },
                  {
                    name: "Por receber",
                    value: p.open,
                    section: "procurement",
                    subset: "open",
                  },
                  {
                    name: "Em atraso",
                    value: p.late,
                    section: "procurement",
                    subset: "late",
                  },
                ]}
              />
            </Panel>
          )}
          {canRead(s, "loans") && (
            <Preview
              title="Empréstimos"
              source={{ section: "loans" }}
              icon={PackageCheck}
              empty="Sem termos no período"
              action={<More onClick={() => open("loans")}>Ver todos</More>}
              limit={3}
              render={({ cells: r }) => (
                <>
                  <div className="ir-pair">
                    <b>
                      {r[0]} · {r[3]}
                    </b>
                    <span>{r[12]}</span>
                  </div>
                  <small>
                    Com o tomador · {r[11]} {r[4]}
                  </small>
                </>
              )}
            />
          )}
        </div>
      </div>
      <Preview
        title="Reposição por variante"
        source={{ section: "stock", subset: "short" }}
        icon={PackageOpen}
        action={
          <More onClick={() => open("stock", { subset: "short" })}>
            Ver faltas
          </More>
        }
        empty="Sem variantes em falta"
        render={({ cells: r }) => (
          <>
            <div className="ir-pair">
              <b>
                {r[0]} · {r[1]}
              </b>
              <strong>
                {number(Number(r[19]), 3)} {r[3]}
              </strong>
            </div>
            <small>
              Falta de {r[4]} · A receber {r[18]} · Livre {r[9]} · Contagem{" "}
              {String(r[17]).toLowerCase()}
            </small>
          </>
        )}
      >
        <small>
          Para conferir com o almoxarifado. A indicação desconta o saldo livre e
          os pedidos por receber de cada variante em falta. Não autoriza compra.
        </small>
      </Preview>
    </>
  );
}
function PowerChart({ k, open }: { k: "entries" | "readings"; open: Open }) {
  const load = k === "entries",
    unit = load ? "W" : "kWh",
    index = load ? 5 : 6;
  const s = useScope(),
    q = useRead<Extract>("report_lines", { ...s.period, section: k, limit: 5 });
  return (
    <Panel
      title={load ? "Potência prevista" : "Consumo medido"}
      icon={load ? Zap : ChartColumn}
      action={<More onClick={() => open(k)}>Ver {unit}</More>}
    >
      <Resource query={q}>
        {(d) => (
          <>
            {d.total ? (
              <div className="ir-preview">
                {d.rows.map(({ cells: r }, i) => (
                  <div key={i}>
                    <div className="ir-pair">
                      <b>
                        {r[0]} · {load ? r[1] : r[4]}
                      </b>
                      <strong>
                        {r[index] == null
                          ? "Sem medição"
                          : number(Number(r[index]), 3) + " " + unit}
                      </strong>
                    </div>
                    {r[index] != null && (
                      <Track
                        value={Number(r[index])}
                        max={Math.max(
                          1,
                          ...d.rows.map((a) => Number(a.cells[index])),
                        )}
                      />
                    )}
                    <small>{load ? r[6] : r[7]}</small>
                  </div>
                ))}
              </div>
            ) : (
              <NoData
                title={
                  load ? "Sem entradas planejadas" : "Sem leituras do parque"
                }
              />
            )}
            <small>
              {load
                ? "Carga informada por entrada."
                : "Diferença entre leituras válidas no mesmo aparelho."}
              {d.total > d.rows.length &&
                " Exibindo " + d.rows.length + " de " + d.total + "."}
            </small>
          </>
        )}
      </Resource>
    </Panel>
  );
}
export function Networks({ v, open }: Board) {
  const p = v.power;
  return (
    <>
      {p && (
        <>
          <Tiles
            items={[
              {
                name: "Pontos elegíveis",
                icon: Zap,
                value: p.eligible,
                caption: "Ocupação vigente",
                action: () => open("power"),
              },
              {
                name: "Declarações completas",
                icon: ClipboardCheck,
                value: ratio(p.complete, p.eligible),
                caption: p.complete + " de " + p.eligible + " pontos",
                action: () => open("power", { subset: "complete" }),
              },
              {
                name: "Entradas aprovadas",
                icon: FileCheck2,
                value: ratio(p.approved, p.entries),
                caption: p.approved + " de " + p.entries + " entradas",
                action: () => open("entries", { subset: "approved" }),
              },
              {
                name: "Déficit de medidores",
                icon: CircleGauge,
                value: p.shortage,
                caption: "Pico por tipo",
                warning: !!p.shortage,
                action: () => open("meters", { subset: "shortage" }),
              },
            ]}
          />
          <div className="ir-duo">
            <Panel title="Cobertura dos pontos" icon={Waypoints}>
              <Entries
                open={open}
                items={[
                  {
                    name: "Declarações pendentes",
                    value: p.undeclared,
                    section: "power",
                    subset: "undeclared",
                  },
                  {
                    name: "Ocupação a conferir",
                    value: p.conflicts,
                    section: "power",
                    subset: "conflict",
                  },
                  {
                    name: "Pontos sem plano",
                    value: p.unplanned,
                    section: "power",
                    subset: "unplanned",
                  },
                  {
                    name: "Instalação pendente",
                    value: p.points_unmetered,
                    section: "power",
                    subset: "unmetered",
                  },
                  {
                    name: "Medidores instalados",
                    value: ratio(p.installed, p.required),
                    caption: p.installed + " de " + p.required + " exigidos",
                    section: "entries",
                    subset: "required",
                  },
                ]}
              />
            </Panel>
            <MeterList open={open} />
          </div>
          <div className="ir-duo">
            <PowerChart k="entries" open={open} />
            <PowerChart k="readings" open={open} />
          </div>
          <Preview
            title="Energia, água e hidrantes"
            icon={Droplets}
            source={{ section: "networks" }}
            empty="Sem ativos cadastrados"
            action={<More onClick={() => open("networks")}>Ver redes</More>}
            render={({ cells: r }) => (
              <>
                <div className="ir-pair">
                  <b>
                    {r[0]} · {r[1]}
                  </b>
                  <span>{r[4]}</span>
                </div>
                <small>
                  {r[3]} · {r[2]}
                </small>
              </>
            )}
          />
        </>
      )}
      {!p && <MeterList open={open} />}
    </>
  );
}
function MeterList({ open }: { open: Open }) {
  return (
    <Preview
      title="Medidores por tipo"
      icon={CircleGauge}
      source={{ section: "meters" }}
      empty="Sem demanda de medidores"
      action={<More onClick={() => open("meters")}>Conferir</More>}
      render={({ cells: r }) => (
        <>
          <div className="ir-pair">
            <b>{r[0]}</b>
            <strong>Faltam {r[7]}</strong>
          </div>
          <small>
            {r[2]} necessários · {r[5]} livres · {r[3]} reservados · {r[4]}{" "}
            instalados
          </small>
          <small>Pico em {r[1]}</small>
        </>
      )}
    >
      <small>Cada tipo considera seu próprio instante de maior falta.</small>
    </Preview>
  );
}
export function Controls({ v, open }: Board) {
  const { prevention: z, office: o } = v;
  return (
    <div className={z && o ? "ir-duo" : "ir-stack"}>
      {z && (
        <Panel
          icon={ShieldCheck}
          title="Segurança do Trabalho"
          action={<More onClick={() => open("prevention")}>Ver frentes</More>}
        >
          <small>
            Por frente e prestador. Vigência de hoje. Os recusados fazem parte
            dos pendentes.
          </small>
          <Entries
            open={open}
            items={Object.entries(subsets.prevention!).map(
              ([subset, name]) => ({
                name,
                section: "prevention",
                value: z[subset as keyof typeof z],
                subset,
              }),
            )}
          />
        </Panel>
      )}
      {o && (
        <Panel
          icon={Mail}
          title="Ofícios e solicitações"
          action={<More onClick={() => open("office")}>Ver {o.all}</More>}
        >
          <small>
            Por data do documento e situação atual. O atraso pode ocorrer em
            mais de uma etapa.
          </small>
          <Entries
            open={open}
            items={Object.entries(subsets.office!).map(([subset, name]) => ({
              name,
              section: "office",
              value: o[subset],
              subset,
            }))}
          />
        </Panel>
      )}
    </div>
  );
}
