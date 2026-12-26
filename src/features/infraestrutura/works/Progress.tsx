import { Checklist, StepEvidence } from "./Checklist";
import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Flag,
  HardHat,
  Milestone,
  Paintbrush,
  PauseCircle,
  Play,
  RotateCcw,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { dateKey, mapPath, number, stamp, type Page } from "../domain";
import { useRead, useScope } from "../scope";
import { Action, Field, Fold, Panel, Resource } from "../ui";
import {
  issues,
  mobilization,
  pct,
  revision,
  workStates,
  type Area,
  type Step,
  type Work,
  type WorkDetail,
} from "./model";

export function Progress({ value }: { value?: number }) {
  return (
    <div className="if-measure">
      <div className="if-meter">
        <span style={{ width: (value ?? 0) + "%" }} />
      </div>
      <strong>{pct(value)}</strong>
    </div>
  );
}
export function Phase({ work: w }: { work: Work }) {
  const Icon =
    w.state === "done"
      ? CheckCircle2
      : w.critical
        ? AlertTriangle
        : w.state === "running"
          ? HardHat
          : Milestone;
  return (
    <span className="if-phase" data-phase={w.critical ? "critical" : w.state}>
      <Icon size={15} />
      {workStates[w.state]}
    </span>
  );
}
export function Problems({ work: w }: { work: Work }) {
  return w.issues.length || w.collection === "pending" ? (
    <div className="if-problems">
      {w.issues.map((x) => (
        <span key={x}>{issues[x]}</span>
      ))}
      {w.collection && w.collection !== "done" && w.state === "done" && (
        <span>Recolhimento pendente</span>
      )}
    </div>
  ) : null;
}
function Evidence({ id }: { id: string }) {
  const query = useRead<Page<{ id: string; caption: string }>>("files", {
    work_id: id,
    kind: "work",
    limit: 100,
  });
  return (
    <Resource query={query}>
      {(page) =>
        page.rows.length ? (
          <Field
            label="Evidência da obra"
            name="file_id"
            options={page.rows.map((x) => ({ id: x.id, label: x.caption }))}
            optional
            wide
          />
        ) : (
          <small className="if-span">
            Para vincular uma foto à medição, anexe a evidência na ficha da
            obra.
          </small>
        )
      }
    </Resource>
  );
}
export function Measure({
  work: w,
  step,
  area,
}: {
  work: WorkDetail;
  step?: Step;
  area?: Area;
}) {
  const s = useScope();
  const [less, setLess] = useState(false),
    [later, setLater] = useState(!!area?.deferred);
  if (!s.can("coord") || w.state !== "running") return null;
  return (
    <Action
      title={area ? "Medir trecho" : step ? "Medir etapa" : "Registrar avanço"}
      icon={area ? Paintbrush : Flag}
      action={area ? "paint" : "progress"}
      params={{ ...revision(w), section_id: area?.id, milestone_id: step?.id }}
      button="Salvar medição"
      primary={!area && !step}
    >
      <div className="if-span">
        <b>{area?.place ?? step?.title ?? w.title}</b>
        <p>
          {area
            ? "Previsto · " + number(area.planned, 3) + " " + area.unit
            : step
              ? "Peso · " + pct(step.weight)
              : w.criterion}
        </p>
        <small>Avanço atual da obra · {pct(w.progress)}</small>
      </div>
      {area ? (
        <>
          <Field
            label={"Executado até agora (" + area.unit + ")"}
            type="number"
            step={0.001}
            max={area.planned}
            name="applied"
            value={area.applied}
            onChange={(v) => setLess(+v < area.applied)}
          />
          <Field
            label={"Adiado (" + area.unit + ")"}
            name="deferred"
            type="number"
            step={0.001}
            max={area.planned}
            value={area.deferred}
            onChange={(v) => setLater(+v > 0)}
          />
        </>
      ) : (
        <Field
          label={step ? "Avanço da etapa (%)" : "Avanço da obra (%)"}
          name="percent"
          type="number"
          max={100}
          step={0.001}
          value={step?.progress ?? w.progress}
          onChange={(v) => setLess(+v < (step?.progress ?? w.progress ?? 0))}
        />
      )}
      <Field
        label="Data de referência"
        name="date"
        type="date"
        max={dateKey(new Date(s.serverAt))}
        value={dateKey(new Date(s.serverAt))}
      />
      <Field
        label="Motivo da correção ou adiamento"
        name="reason"
        value={area?.reason}
        optional={!less && !later}
      />
      <Field label="Observação" name="observation" type="textarea" optional />
      <Evidence id={w.id} />
    </Action>
  );
}
export function Change({ work: w }: { work: WorkDetail }) {
  const s = useScope(),
    closed = ["done", "cancelled"].includes(w.state),
    [pause, set] = useState("paused");
  if (!s.can("coord")) return null;
  if (closed)
    return (
      <Action
        title="Reabrir obra"
        icon={RotateCcw}
        action="work_state"
        params={{ ...revision(w), state: "planned" }}
        review="Conferi o motivo e o registro anterior."
      >
        <Field label="Motivo" name="reason" wide />
      </Action>
    );
  const options = Object.fromEntries(
    Object.entries(workStates).filter(
      ([k]) =>
        ["material", "supplier", "paused", "cancelled"].includes(k) &&
        k !== w.state,
    ),
  );
  return (
    <div className="if-actions">
      {w.state !== "running" ? (
        <Action
          title={
            w.state === "planned" ? "Iniciar execução" : "Retomar execução"
          }
          icon={Play}
          primary
          action="work_state"
          disabled={w.mobilization === "blocked"}
          params={{ ...revision(w), state: "running" }}
          review="Conferi a autorização de serviço com o responsável pela execução."
        >
          <b className="if-span">
            {w.title} · {w.place}
          </b>
          <p className="if-span">
            {mobilization[w.mobilization as keyof typeof mobilization]}. A
            análise documental é separada da liberação técnica.
          </p>
        </Action>
      ) : (
        <>
          {w.method === "direct" && <Measure work={w} />}
          {(w.method !== "checklist" || w.progress === 100) && (
            <Action
              title="Concluir execução"
              icon={Check}
              action="work_state"
              params={{ ...revision(w), state: "done" }}
              review="Conferi marcos, aceite, materiais, evidências e pendências da execução."
            >
              <div className="if-span">
                <b>
                  {w.title} · {pct(w.progress)}
                </b>
                {w.mode === "temporary" && (
                  <p>O recolhimento continua aberto depois desta etapa.</p>
                )}
                {w.sections
                  .filter((a) => a.balance > 0)
                  .map((x) => (
                    <p key={x.id}>
                      {x.place} · Saldo de {number(x.balance, 3)} {x.unit}
                    </p>
                  ))}
              </div>
              <Field
                name="result"
                label="Resultado e referência do aceite"
                type="textarea"
                maxLength={1500}
              />
            </Action>
          )}
        </>
      )}
      <Action
        title="Registrar impedimento"
        icon={PauseCircle}
        action="work_state"
        params={revision(w)}
        button="Salvar situação"
      >
        <Field
          label="Situação"
          name="state"
          options={options}
          value={pause}
          onChange={set}
        />
        <Field
          label="Próxima ação"
          name="action_needed"
          optional={pause === "cancelled"}
        />
        <Field
          label="Justificativa"
          name="reason"
          type="textarea"
          maxLength={500}
        />
        {pause === "cancelled" && (
          <Field
            name="confirm_cancel"
            type="checkbox"
            label="Conferi o cancelamento e os itens em campo."
          />
        )}
      </Action>
    </div>
  );
}
export function Schedule({ work: w }: { work: WorkDetail }) {
  const s = useScope(),
    edit = s.can("coord") && !["done", "cancelled"].includes(w.state),
    weighted = w.method === "weighted";
  return (
    <>
      {w.method === "quantity" && (
        <Panel title="Avanço por trecho" icon={Paintbrush}>
          {w.sections.map((a) => (
            <div key={a.id} className="if-stretch">
              <div className="if-section">
                <h3>{a.place}</h3>
                <Measure work={w} area={a} />
              </div>
              <Progress value={(a.applied / a.planned) * 100} />
              <dl className="if-ledger">
                {Object.entries({
                  Previsto: a.planned,
                  Executado: a.applied,
                  Saldo: a.balance,
                  Adiado: a.deferred,
                }).map(([k, val]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>
                      {number(val, 3)} {a.unit}
                    </dd>
                  </div>
                ))}
              </dl>
              {a.reason && <p>{a.reason}</p>}
              {a.carry_over > 0 && (
                <small>
                  O total previsto já inclui {number(a.carry_over, 3)} {a.unit}{" "}
                  da ocorrência anterior.
                </small>
              )}
              {a.balance > 0 && (
                <Link
                  className="if-text"
                  to={s.href(mapPath, { tipo: "obra", id: w.id })}
                >
                  Localizar frente no parque
                </Link>
              )}
            </div>
          ))}
        </Panel>
      )}
      {w.method === "checklist" ? (
        <Checklist work={w} />
      ) : (
        (w.steps.length > 0 || edit) && (
          <Panel
            title={weighted ? "Etapas ponderadas" : "Marcos da obra"}
            icon={Milestone}
            aside={
              edit &&
              !weighted && (
                <Action
                  title="Novo marco"
                  action="milestone"
                  params={revision(w)}
                >
                  <Field name="title" label="Marco" wide />
                  <Field name="due" label="Prazo" type="date" />
                  <Field
                    name="mandatory"
                    label="Obrigatório para concluir"
                    type="checkbox"
                    value
                    optional
                  />
                </Action>
              )
            }
          >
            {w.steps.length > 0 ? (
              <ol className="if-milestones">
                {w.steps.map((step) => (
                  <li key={step.id} data-complete={!!step.completed_on}>
                    <div>
                      <strong>{step.title}</strong>
                      <small>
                        {step.completed_on
                          ? "Concluído em " + stamp(step.completed_on)
                          : "Entrega · " + stamp(step.due)}{" "}
                        {step.mandatory ? " · obrigatório" : ""}
                      </small>
                      <StepEvidence work={w} step={step} />
                      {weighted && (
                        <>
                          <p>Peso · {pct(step.weight)}</p>
                          <Progress value={step.progress} />
                        </>
                      )}
                    </div>
                    {weighted ? (
                      <Measure work={w} step={step} />
                    ) : (
                      !step.completed_on &&
                      edit && (
                        <Action
                          title="Concluir marco"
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
                  </li>
                ))}
              </ol>
            ) : (
              <small>Sem marcos previstos.</small>
            )}
          </Panel>
        )
      )}
      {w.measurements.length > 0 && (
        <Fold title={"Medições (" + w.measurements.length + ")"} icon={Flag}>
          {w.measurements.map((x) => (
            <div className="if-row" key={x.id}>
              <div>
                <b>{x.place ?? x.step ?? w.title}</b>
                <small>
                  {stamp(x.reference_date)} · {x.person}
                </small>
                {x.observation && <p>{x.observation}</p>}
                {x.correction && <p>{x.correction}</p>}
              </div>
              <span>
                {pct(x.previous)} → {pct(x.current_value)}
              </span>
            </div>
          ))}
        </Fold>
      )}
    </>
  );
}
