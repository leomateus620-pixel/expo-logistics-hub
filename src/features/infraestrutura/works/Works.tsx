import type { ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  Boxes,
  BrickWall,
  CalendarDays,
  ChevronRight,
  Clock3,
  ClipboardCheck,
  HardHat,
  History,
  Images,
  MapPinned,
  PackageSearch,
  Paintbrush,
  Truck,
  TriangleAlert,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import {
  mapPath,
  stamp,
  textLabel,
  type Page,
  type Team,
  number,
} from "../domain";
import { useScope, useRead } from "../scope";
import { Action, Empty, Field, Fold, Pager, Panel, Resource } from "../ui";
import { Lookup } from "../rows";
import { Attach, EvidenceList } from "../Gallery";
import { Edit, NewWork, Next } from "./Editor";
import { Change, Phase, Problems, Schedule } from "./Progress";
import { Briefs } from "./Briefs";
import Costs from "./Costs";
import { Quotes } from "./Quotes";
import {
  events,
  frequencies,
  methods,
  modes,
  mobilization,
  workStates,
  type Work,
  type WorkDetail,
  type WorkList,
} from "./model";
import "./works.css";

interface Need {
  id: string;
  code: string;
  label: string;
  unit: string;
  quantity: number;
  received: number;
  outstanding: number;
  needed_on: string;
}
import { workIdentity } from "./identity";
import Portfolio, { Dial, WorkMeter } from "./Portfolio";
import "./fronts.css";

function Priority({ w }: { w: Work }) {
  const s = useScope();
  const [Icon, tone] = workIdentity(w);
  const pending = w.amounts?.balance;
  const next =
    w.action_needed ??
    (w.issues.includes("unassigned") ? "Definir executor" : w.next_step);
  return (
    <Link
      to={s.href("obras/" + w.id, { origem: "dashboard", foco: "obras" })}
      className="if-front-entry"
      data-tone={tone}
    >
      <span className="if-wk-icon">
        <Icon size={21} />
      </span>
      <div className="if-front-copy">
        <h3>{w.title}</h3>
        <small>
          {w.place} · {w.owner_name}
        </small>
        <div className="if-front-flags">
          <Phase work={w} />
          {w.critical && <Problems work={w} />}
        </div>
        {next && <b>{next}</b>}
        {pending != null && pending > 0 && !next && (
          <b>
            {number(pending, 3)} {w.amounts?.unit} restantes
          </b>
        )}
      </div>
      <div className="if-front-deadline">
        {w.progress == null ? (
          <CalendarDays size={22} />
        ) : (
          <Dial value={w.progress} size={54} />
        )}
        <small data-late={w.issues.includes("overdue")}>
          {w.due ? "Até " + stamp(w.due) : "Sem prazo"}
        </small>
      </div>
      <ChevronRight size={17} />
    </Link>
  );
}
export function WorkOverview({ modes: views }: { modes: ReactNode }) {
  const s = useScope();
  const data = useRead<WorkList>("works", { ...s.period, limit: 3 });
  const f = data.value;
  return (
    <>
      <div className="if-command-mode">
        {views}
        {f && (
          <div className="if-flow if-front-totals">
            {[
              {
                name: "Em execução",
                n: f.running,
                state: "running",
                icon: HardHat,
              },
              {
                name: "Críticas",
                n: f.critical,
                state: "critical",
                icon: TriangleAlert,
              },
              {
                name: "Sem material",
                n: f.materials,
                state: "material",
                icon: Boxes,
              },
              {
                name: "Em carteira",
                n: f.total,
                state: undefined,
                icon: BrickWall,
              },
            ].map((x) => (
              <Link
                key={x.name}
                to={s.href("obras", { estado: x.state })}
                data-state={x.state}
              >
                <x.icon size={16} />
                {x.name}
                <b>{x.n}</b>
              </Link>
            ))}
          </div>
        )}
      </div>
      <Resource query={data}>
        {(d) => (
          <div className="if-front-dashboard">
            <Panel
              title="Frentes prioritárias"
              icon={HardHat}
              aside={
                <Link className="if-text" to={s.href("obras")}>
                  Ver todas ({d.total}) <ArrowRight size={16} />
                </Link>
              }
            >
              {d.total ? (
                <div>
                  {d.rows.map((w) => (
                    <Priority key={w.id} w={w} />
                  ))}
                </div>
              ) : (
                <Empty
                  title="Sem obras cadastradas"
                  action={<NewWork title="Cadastrar primeira obra" />}
                />
              )}
            </Panel>
            <div className="if-stack">
              <Link className="if-progress-focus" to={s.href("avanco-fisico")}>
                <span>
                  <ChartNoAxesCombined size={20} />
                  Avanço físico <ArrowUpRight size={18} />
                </span>
                <div>
                  <Dial value={d.average} size={82} />
                  <p>
                    <strong>
                      {d.measured} de {d.total}
                    </strong>
                    <small>Obras com medição</small>
                  </p>
                </div>
                <small>
                  {d.measured
                    ? "Média simples das obras medidas"
                    : "Sem medição"}
                </small>
                <b>
                  Conferir medições <ArrowRight size={17} />
                </b>
              </Link>
              <div className="if-front-quick">
                <Link
                  className="if-btn"
                  to={s.href(mapPath, { tipo: "obra", foco: "obras" })}
                >
                  <MapPinned size={17} />
                  Mapa de obras
                </Link>
                {d.total > 0 && <NewWork />}
              </div>
            </div>
          </div>
        )}
      </Resource>
      {s.can("cost") && <Costs />}
    </>
  );
}
export function Requisition({
  work,
  request,
}: {
  work?: string;
  request?: string;
}) {
  return (
    <Action
      title="Requisitar material"
      action="requisition"
      icon={Boxes}
      params={{ work_id: work, request_id: request, phase: "request" }}
    >
      <Lookup view="stock" name="item_id" label="Material e variante" />
      <Field
        name="quantity"
        label="Quantidade"
        type="number"
        min={0.001}
        step={0.001}
      />
      <Field name="needed_on" label="Necessário até" type="date" optional />
      <Field name="reason" label="Finalidade" />
    </Action>
  );
}
function Needs({ w }: { w: Work }) {
  const s = useScope(),
    q = useRead<Page<Need>>("requisitions", { work_id: w.id });
  return (
    <Resource query={q}>
      {(p) => (
        <div className="if-stack">
          {!p.total ? (
            <small>Sem requisições vinculadas.</small>
          ) : (
            p.rows.map((x) => (
              <div className="if-row" key={x.id}>
                <div>
                  <strong>
                    {x.label} · {x.code}
                  </strong>
                  <small>
                    {stamp(x.needed_on)} · {x.received} de {x.quantity} {x.unit}{" "}
                    recebidos
                  </small>
                </div>
                {x.outstanding > 0 ? (
                  <span>
                    Faltam {x.outstanding} {x.unit}
                  </span>
                ) : (
                  <span>Conferir aplicação</span>
                )}
              </div>
            ))
          )}
          <div className="if-actions">
            {s.can("coord", "stock") && <Requisition work={w.id} />}
            <Link
              className="if-btn"
              to={s.href("materiais", {
                tipo: "obra",
                id: w.id,
                estado: "requests",
              })}
            >
              Conferir no estoque
            </Link>
          </div>
        </div>
      )}
    </Resource>
  );
}
function Summary({ w }: { w: WorkDetail }) {
  const s = useScope(),
    teams = useRead<Team[]>("teams", {}, !!w.team_id);
  const team = teams.value?.find((x) => x.id === w.team_id);
  return (
    <Panel title={modes[w.mode]} icon={HardHat}>
      <div className="if-stack">
        <span>
          <b>{w.discipline}</b> · {w.owner_name}
        </span>
        {w.scope && <p>{w.scope}</p>}
        {w.executor && <p>Execução · {w.executor}</p>}
        {w.technician && <p>Técnico · {w.technician}</p>}
        {w.requester && <p>Solicitante · {w.requester}</p>}
        {team && (
          <Link className="if-text" to={s.href("equipes")}>
            {team.name} · {team.responsible}
          </Link>
        )}
        {w.periodicity && (
          <p>
            {frequencies[w.periodicity]} · {w.occurrence}{" "}
            {w.lead_days != null
              ? "· Cotar " + w.lead_days + " dias antes"
              : ""}
          </p>
        )}
        {w.area_m2 && (
          <p>Área física · {w.area_m2.toLocaleString("pt-BR")} m²</p>
        )}
        {w.previous_work && (
          <Link
            className="if-text"
            to={s.href("obras/" + w.previous_work, {
              edicao: s.choices
                .find((x) => x.id === w.previous_context)
                ?.edition.toString(),
            })}
          >
            Abrir ocorrência anterior
          </Link>
        )}
        {w.requests.map((t) =>
          s.can("central", "audit", "technical") ? (
            <Link
              key={t.id}
              className="if-text"
              to={s.href("demandas/" + t.id)}
            >
              {t.label}
            </Link>
          ) : (
            <p key={t.id}>{t.label}</p>
          ),
        )}
        {w.suppliers.map((t) => (
          <p key={t.id}>
            {t.role} · <b>{t.label}</b>
          </p>
        ))}
        <div>
          <h3>Mobilização</h3>
          <p>{textLabel(mobilization, w.mobilization)}</p>
          {s.can("safety") && (
            <Link
              className="if-text"
              to={s.href("seguranca-do-trabalho", { id: w.id, tipo: "obra" })}
            >
              Conferir documentação
            </Link>
          )}
        </div>
        {s.can("coord") && !["done", "cancelled"].includes(w.state) && (
          <Edit work={w} />
        )}
      </div>
    </Panel>
  );
}
function readout(w: WorkDetail): Work {
  const first = w.sections[0];
  const amounts =
    first && w.sections.every((a) => a.unit === first.unit)
      ? {
          unit: first.unit,
          sections: w.sections.length,
          complete: w.sections.filter((a) => !a.balance).length,
          applied: w.sections.reduce((n, a) => n + a.applied, 0),
          planned: w.sections.reduce((n, a) => n + a.planned, 0),
          balance: w.sections.reduce((n, a) => n + a.balance, 0),
          deferred: w.sections.reduce((n, a) => n + a.deferred, 0),
        }
      : undefined;
  const plan = w.steps.length
    ? {
        steps: w.steps.length,
        complete: w.steps.filter((t) => t.completed_on).length,
      }
    : undefined;
  return { ...w, amounts, plan };
}
function Detail({ w }: { w: WorkDetail }) {
  const s = useScope(),
    collection = w.collection && w.collection !== "done" && w.state === "done";
  const target = { work_id: w.id };
  return (
    <>
      <div className="if-pagehead">
        <div>
          <div className="if-inline">
            <small>
              {w.sector} · {w.place}
            </small>
            <Phase work={w} />
          </div>
          <h1>{w.title}</h1>
        </div>
        <div className="if-actions">
          <Link
            className="if-btn"
            to={s.href(mapPath, { tipo: "obra", id: w.id })}
          >
            <MapPinned size={17} />
            Localizar no mapa
          </Link>
          {(w.can_check || s.can("coord", "central", "technical")) && (
            <Attach target={target} kind="work" title="Adicionar foto" />
          )}
          {s.can("coord") && w.mode === "recurring" && <Next work={w} />}
        </div>
      </div>
      <div className="if-split">
        <div className="if-stack">
          <Panel
            title={methods[w.method]}
            icon={w.method === "quantity" ? Paintbrush : ClipboardCheck}
            aside={w.due ? <small>Prazo · {stamp(w.due)}</small> : null}
          >
            <div className="if-front-readout" data-tone={workIdentity(w)[1]}>
              <WorkMeter w={readout(w)} />
            </div>
            <Problems work={w} />
            {w.criterion && <small>{w.criterion}</small>}
            {(w.last_step || w.next_step) && (
              <div className="if-section">
                <span>{w.last_step ? "Último · " + w.last_step : ""}</span>
                <b>{w.next_step ? "Próximo · " + w.next_step : ""}</b>
              </div>
            )}
            {(w.reason || w.action_needed) && (
              <p>{[w.reason, w.action_needed].filter(Boolean).join(" · ")}</p>
            )}
            <Change work={w} />
            {collection && (
              <div className="if-actions">
                <Link
                  className="if-btn"
                  to={s.href("materiais", {
                    estado: "collection",
                    tipo: "obra",
                    id: w.id,
                  })}
                >
                  <PackageSearch size={17} />
                  Conferir recolhimento
                </Link>
                {s.can("stock") && (
                  <Action
                    title="Encerrar desmontagem"
                    action="collect"
                    params={{ work_id: w.id, version: w.version }}
                    review="Conferi os destinos finais e o saldo em campo."
                  >
                    <Field
                      label="Conferência de recolhimento"
                      name="reason"
                      wide
                    />
                  </Action>
                )}
              </div>
            )}
          </Panel>
          <Schedule work={w} />
          {s.can("coord", "cost") && (
            <Panel title="Cotações" icon={Truck}>
              <Briefs key={w.state} work={w} />
              {s.can("cost") && (
                <Fold title="Comparar propostas">
                  <Quotes work={w.id} />
                </Fold>
              )}
            </Panel>
          )}
          {s.can("cost") && <Costs target={target} />}
          {(w.can_check || s.can("central", "technical", "audit", "coord")) && (
            <Panel title="Anexos e evidências" icon={Images}>
              <EvidenceList
                compact
                target={target}
                kind="work"
                allow={w.can_check || s.can("central", "technical", "coord")}
              />
            </Panel>
          )}
        </div>
        <div className="if-stack">
          <Summary w={w} />
          {s.can("coord", "cost", "stock") && (
            <Panel title="Materiais" icon={Boxes}>
              <Needs w={w} />
            </Panel>
          )}
          <Panel title="Prazos e execução" icon={Clock3}>
            <dl className="if-ledger">
              {[
                ["Início previsto", w.planned_start],
                ["Prazo", w.due],
                ["Início real", w.started_at],
                ["Encerramento", w.finished_at],
              ].map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{stamp(value)}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Fold
            title={"Histórico (" + w.history.length + ")"}
            icon={History}
            open
          >
            {w.history.map((e) => (
              <div key={e.id}>
                <b>
                  {textLabel(events, e.action)} ·{" "}
                  {textLabel(workStates, e.state)}
                </b>
                <small>
                  {stamp(e.at)} · {e.person}
                </small>
                {(e.reason || e.result) && <p>{e.reason || e.result}</p>}
              </div>
            ))}
          </Fold>
        </div>
      </div>
    </>
  );
}
function Open({ id }: { id: string }) {
  const q = useRead<WorkDetail>("work", { id });
  return <Resource query={q}>{(w) => <Detail key={w.id} w={w} />}</Resource>;
}
export default function Works({
  id,
  progress,
}: {
  id?: string;
  progress?: boolean;
}) {
  return id ? <Open id={id} /> : <Portfolio progress={progress} />;
}
