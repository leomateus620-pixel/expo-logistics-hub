import { Checklist, StepEvidence } from "../works/Checklist";
import {
  ArrowUpRight,
  CalendarCheck,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  ExternalLink,
  Flag,
  HardHat,
  Images,
  MapPin,
  Route,
  Users,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { useRead, useScope } from "../scope";
import { dateKey, number, stamp, type Team } from "../domain";
import { Action, Field, Fold, Resource } from "../ui";
import { EvidenceList } from "../Gallery";
import {
  modes,
  pct,
  revision,
  workStates,
  type WorkDetail,
} from "../works/model";
import { Measure, Change } from "../works/Progress";
import "../works/works.css";
import { color, shapes, type Mark } from "./model";

function MeasuredPlan({
  w,
  m,
  add,
}: {
  w: WorkDetail;
  m: Mark;
  add: (area?: string) => void;
}) {
  const s = useScope(),
    weighted = w.method === "weighted";
  const edit = s.can("coord") && !["done", "cancelled"].includes(w.state);
  const count = w.sections.length + w.steps.length,
    complete =
      w.sections.filter((x) => !x.balance).length +
      w.steps.filter((x) => !!x.completed_on).length;
  return (
    <section className="if-work-list">
      <header>
        <h3>Checklist da obra</h3>
        {count > 0 && (
          <b>
            {complete} de {count}
          </b>
        )}
      </header>
      {count === 0 && <small>{w.criterion || "Sem etapas cadastradas."}</small>}
      <ul>
        {w.sections.map((area) => {
          const active = area.id === m.section_id;
          return (
            <li key={area.id} aria-current={active ? "step" : undefined}>
              {area.balance === 0 ? (
                <CheckCircle2 size={19} aria-label="Trecho concluído" />
              ) : (
                <Circle size={19} aria-label="Trecho pendente" />
              )}
              <div>
                <strong>{area.place}</strong>
                <p>
                  {number(area.applied, 3)} de {number(area.planned, 3)}{" "}
                  {area.unit}
                </p>
                {area.balance > 0 && (
                  <small>
                    {area.balance === area.deferred ? "Adiado" : "Saldo"} ·{" "}
                    {number(area.balance, 3)} {area.unit}
                    {area.deferred > 0 && area.deferred < area.balance
                      ? " (" +
                        number(area.deferred, 3) +
                        " " +
                        area.unit +
                        " adiados)"
                      : ""}
                  </small>
                )}
                {area.reason && <small>{area.reason}</small>}
                {edit && (
                  <div className="if-actions">
                    <Measure work={w} area={area} />
                    {!active && (
                      <button onClick={() => add(area.id)}>
                        <Route size={16} />
                        Traçar trecho
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
        {w.steps.map((step) => (
          <li key={step.id}>
            {step.completed_on ? (
              <CheckCircle2 size={19} aria-label="Etapa concluída" />
            ) : (
              <Circle size={19} aria-label="Etapa pendente" />
            )}
            <div>
              <strong>{step.title}</strong>
              <small>
                {step.completed_on
                  ? "Concluída em " + stamp(step.completed_on)
                  : step.due
                    ? "Entrega em " + stamp(step.due)
                    : "Sem prazo"}
                {step.mandatory ? " · obrigatória" : ""}
              </small>
              <StepEvidence work={w} step={step} />
              {weighted && (
                <div className="if-measure">
                  <div className="if-meter">
                    <span style={{ width: step.progress + "%" }} />
                  </div>
                  <strong>{pct(step.progress)}</strong>
                </div>
              )}
              {weighted ? (
                <Measure work={w} step={step} />
              ) : (
                !step.completed_on &&
                edit && (
                  <Action
                    title="Concluir marco"
                    icon={Check}
                    action="milestone"
                    params={{ ...revision(w), milestone_id: step.id }}
                    review={"Conferi a conclusão de " + step.title + "."}
                  >
                    <Field
                      label="Data"
                      type="date"
                      max={dateKey(new Date(s.serverAt))}
                      name="date"
                    />
                  </Action>
                )
              )}
            </div>
          </li>
        ))}
      </ul>
      {edit && !weighted && (
        <Action
          title="Adicionar etapa"
          action="milestone"
          icon={Flag}
          params={revision(w)}
        >
          <Field name="title" label="Etapa" wide />
          <Field name="due" label="Prazo" type="date" />
          <Field
            name="mandatory"
            type="checkbox"
            value
            label="Obrigatória para concluir"
            optional
          />
        </Action>
      )}
    </section>
  );
}
function WorkInfo({
  w,
  m,
  add,
}: {
  w: WorkDetail;
  m: Mark;
  add: (area?: string) => void;
}) {
  const s = useScope(),
    teams = useRead<Team[]>("teams", {}, !!w.team_id);
  const team = teams.value?.find((t) => t.id === w.team_id);
  const tint = color({ ...m, state: w.state }),
    measured = w.progress != null;
  return (
    <>
      <div className="if-work-poster">
        <div className="if-work-ring" style={{ color: tint }}>
          <svg viewBox="0 0 80 80" aria-hidden>
            <circle cx={40} cy={40} r={35} stroke="#E1E9F4" />
            {measured && (
              <circle
                cx={40}
                cy={40}
                r={35}
                stroke="currentColor"
                strokeDasharray={w.progress + " 100"}
                pathLength={100}
                transform="rotate(-90 40 40)"
              />
            )}
          </svg>
          <b>
            <span className="sr-only">Avanço físico </span>
            {measured ? pct(w.progress) : "—"}
          </b>
        </div>
        <div>
          <span className="if-work-phase" style={{ color: tint }}>
            {w.state === "done" ? (
              <CheckCircle2 size={16} />
            ) : w.state === "running" ? (
              <HardHat size={17} />
            ) : (
              <Clock3 size={16} />
            )}
            {workStates[w.state]} · {modes[w.mode]}
          </span>
          <h2>{w.title}</h2>
          <small>
            {w.sector} · {w.place}
          </small>
        </div>
      </div>
      {m.version && m.label !== w.title && (
        <strong className="if-inline">
          <Route size={16} />
          {m.shape && shapes[m.shape]} · {m.label}
        </strong>
      )}
      {!measured && <small>Sem medição</small>}
      {w.action_needed && <p className="if-alert">{w.action_needed}</p>}
      <div className="if-work-people">
        <Users size={18} />
        <div>
          <small>Responsável</small>
          <b>{w.owner_name}</b>
          {w.technician && <p>Técnico · {w.technician}</p>}
          {w.executor && <p>Execução · {w.executor}</p>}
          {team && (
            <Link to={s.href("equipes")} className="if-text">
              {team.name} · {team.responsible}
              <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
        {(w.due || w.finished_at) && (
          <>
            <CalendarCheck size={18} />
            <div>
              <small>{w.finished_at ? "Conclusão" : "Entrega prevista"}</small>
              <b>{stamp(w.finished_at ?? w.due)}</b>
            </div>
          </>
        )}
      </div>
      {w.method === "checklist" ? (
        <Checklist work={w} />
      ) : (
        <MeasuredPlan w={w} m={m} add={add} />
      )}
      {s.can("coord") && (
        <Fold icon={HardHat} title="Gerenciar execução">
          <Change work={w} />
        </Fold>
      )}
      {(w.can_check || s.can("central", "technical", "audit", "coord")) && (
        <Fold icon={Images} title="Fotos e anexos">
          <EvidenceList
            target={{ work_id: w.id }}
            compact
            kind="work"
            allow={w.can_check || s.can("central", "technical", "coord")}
          />
        </Fold>
      )}
      <div className="if-actions">
        <Link
          className="if-btn if-primary"
          to={s.href("obras/" + w.id, { origem: "mapa" })}
        >
          Ver em Obras e serviços <ExternalLink size={16} />
        </Link>
        {s.can("coord") && (
          <button onClick={() => add()}>
            <MapPin size={16} />
            Novo traçado
          </button>
        )}
      </div>
    </>
  );
}
export function WorkPin({ m, add }: { m: Mark; add: (area?: string) => void }) {
  const query = useRead<WorkDetail>("work", { id: m.work_id });
  return (
    <Resource query={query}>
      {(work) => <WorkInfo w={work} m={m} add={add} />}
    </Resource>
  );
}
