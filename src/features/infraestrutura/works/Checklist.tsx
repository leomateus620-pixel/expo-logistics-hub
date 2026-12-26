import { useState } from "react";
import {
  BadgeCheck,
  Check,
  Circle,
  ListChecks,
  Paperclip,
  Plus,
  CircleCheck,
  MapPin,
} from "lucide-react";
import { dateKey, stamp } from "../domain";
import { useScope } from "../scope";
import { EvidenceList } from "../Gallery";
import { Action, Field, Form, Modal } from "../ui";
import { pct, revision, type WorkDetail, type Step } from "./model";
import "./checklist.css";

export function StepEvidence({ work, step }: { work: WorkDetail; step: Step }) {
  const s = useScope();
  const allow = !!work.can_check || s.can("central", "technical", "coord");
  if (!allow && !s.can("audit")) return null;
  const count = step.files || 0;
  return (
    <Modal
      title="Anexos da etapa"
      wide
      trigger={
        <button
          type="button"
          className="if-step-attach"
          aria-label={"Anexos de " + step.title + " · " + count}
          title="Ver ou adicionar arquivos"
        >
          <Paperclip size={16} />
          {count || <Plus size={12} />}
        </button>
      }
    >
      <div className="if-stack">
        <div className="if-step-context">
          <small>
            {work.title} · {work.place}
          </small>
          <strong>{step.title}</strong>
        </div>
        <EvidenceList
          compact
          target={{ work_id: work.id, milestone_id: step.id }}
          kind="work"
          allow={allow}
        />
      </div>
    </Modal>
  );
}

export function Checklist({ work: w }: { work: WorkDetail }) {
  const s = useScope();
  const [selected, select] = useState<string>();
  const step = w.steps.find((row) => row.id === selected);
  const today = dateKey(new Date(s.serverAt));
  const canEdit = w.can_check && !["done", "cancelled"].includes(w.state);
  const canFinish =
    canEdit &&
    (w.state === "running" || w.state === "planned") &&
    !(w.state === "planned" && w.mobilization === "blocked");
  const total = w.steps.length,
    done = w.steps.filter((row) => row.completed_on).length;
  const last = done === total - 1;
  const next = w.steps.find((row) => !row.completed_on);
  return (
    <section className="if-checklist" aria-label="Etapas da obra">
      <header>
        <h3>
          <ListChecks size={18} />
          Checklist da obra
        </h3>
        <b aria-live="polite">
          {done} de {total}
        </b>
      </header>
      {canEdit && !canFinish && (
        <p className="if-alert" role="status">
          {w.state === "planned"
            ? "Regularize a documentação de segurança antes de iniciar as etapas."
            : "Retome a execução para concluir as etapas."}
        </p>
      )}
      <ol>
        {w.steps.map((row, i) => {
          const completed = !!row.completed_on;
          const info = (
            <>
              <span className="if-step-dot">
                {completed ? <CircleCheck size={21} /> : <Circle size={21} />}
              </span>
              <span>
                <small>
                  Etapa {i + 1}
                  {row === next ? " · Próxima" : ""}
                </small>
                <strong>{row.title}</strong>
                {completed && (
                  <small>
                    {stamp(row.completed_on)}
                    {row.completed_name ? " · " + row.completed_name : ""}
                  </small>
                )}
              </span>
            </>
          );
          return (
            <li
              key={row.id}
              data-complete={completed}
              aria-current={row === next ? "step" : undefined}
            >
              {canFinish && !completed ? (
                <button
                  className="if-step-main"
                  aria-label={"Concluir etapa " + (i + 1) + " · " + row.title}
                  onClick={() => select(row.id)}
                >
                  {info}
                  <Check className="if-step-tick" size={17} />
                </button>
              ) : (
                <div className="if-step-main">{info}</div>
              )}
              <StepEvidence work={w} step={row} />
            </li>
          );
        })}
      </ol>
      {canEdit && (
        <Action
          title="Adicionar etapa"
          icon={Plus}
          action="milestone"
          params={revision(w)}
          disabled={total >= 100}
        >
          <Field
            name="title"
            label="Descrição da etapa"
            placeholder="Ex. Testar as luminárias"
            maxLength={180}
            wide
          />
          {done > 0 && (
            <small className="if-span">
              Com a nova etapa, o avanço passa de {pct(w.progress)} para{" "}
              {pct((done * 100) / (total + 1))}.
            </small>
          )}
        </Action>
      )}
      {w.state === "done" && (
        <div className="if-step-end">
          <BadgeCheck size={18} />
          Obra concluída · 100%
        </div>
      )}
      <Modal
        title={last ? "Aceite final" : "Concluir etapa"}
        open={!!step}
        onOpenChange={(open) => {
          if (!open) select(undefined);
        }}
      >
        {step && (
          <Form
            action="milestone"
            params={{
              ...revision(w),
              milestone_id: step.id,
              ...(w.state === "planned" ? {} : { confirmed: true }),
            }}
            after={() => select(undefined)}
            disabled={!canFinish || !!step.completed_on}
            submit={last ? "Concluir etapa e obra" : "Confirmar conclusão"}
            review={
              w.state === "planned"
                ? "Conferi a autorização de serviço para iniciar a execução."
                : undefined
            }
          >
            <div className="if-step-confirm if-span">
              <small>
                <MapPin size={15} />
                {w.place} · {w.title}
              </small>
              <strong>{step.title}</strong>
              <span>
                {done + 1} de {total} etapas · {pct(w.progress)} →{" "}
                {pct(((done + 1) * 100) / total)}
              </span>
            </div>
            <Field
              name="date"
              label="Data da conclusão"
              type="date"
              value={today}
              max={today}
              wide
            />
            {last && (
              <p>
                Este aceite finaliza a obra.
                {w.mode === "permanent"
                  ? " É necessário ter uma foto anexada à obra."
                  : w.mode === "temporary"
                    ? " O recolhimento continua disponível."
                    : ""}
              </p>
            )}
            {last && w.mode === "permanent" && (
              <StepEvidence work={w} step={step} />
            )}
          </Form>
        )}
      </Modal>
    </section>
  );
}
