import { rowData } from "../forms";
import { useState } from "react";
import {
  ChevronDown,
  ClipboardCheck,
  FileText,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  PencilLine,
  RotateCcw,
  Unlink,
  CalendarDays,
  ShieldAlert,
  Users,
} from "lucide-react";
import { type Option, type Params, stamp } from "../domain";
import { Action, Empty, Field, Form, Modal, Panel, Resource } from "../ui";
import { Lines, Lookup } from "../rows";
import { useRead } from "../scope";
import type { WorkList } from "../works/model";
import {
  effects,
  type Matrix as MatrixData,
  type SafetyPage,
  type Requirement,
} from "./safetyModel";

const columns = [
  "label",
  "mandatory",
  "effect",
  "lead_days",
  "reviewer",
  "supplier_id",
  "work_id",
  "person_ref",
  "sector",
];
// A link outside the first lookup page must never silently become a global requirement.
function ScopePicker({
  label,
  name,
  view,
  id,
  current,
}: {
  label: string;
  name: string;
  view: "suppliers" | "works";
  id?: string;
  current?: string;
}) {
  const [choice, setChoice] = useState<"keep" | "replace" | "clear">("keep");
  if (!id) return <Lookup view={view} label={label} name={name} optional />;
  return (
    <div className="if-safe-picker">
      {choice === "keep" && (
        <>
          <input type="hidden" name={name} value={id} />
          <small>{label}</small>
          <strong>{current || "Vínculo da versão anterior"}</strong>
        </>
      )}
      {choice === "replace" && <Lookup view={view} label={label} name={name} />}
      {choice === "clear" && (
        <strong>
          {view === "suppliers" ? "Todos os prestadores" : "Todas as obras"}
        </strong>
      )}
      <div className="if-inline">
        {choice === "keep" ? (
          <>
            <button
              type="button"
              className="if-link"
              onClick={() => setChoice("replace")}
            >
              <PencilLine size={16} />
              Alterar
            </button>
            <button
              type="button"
              className="if-link"
              onClick={() => setChoice("clear")}
            >
              <Unlink size={16} />
              Remover vínculo
            </button>
          </>
        ) : (
          <button
            type="button"
            className="if-link"
            onClick={() => setChoice("keep")}
          >
            <RotateCcw size={16} />
            Manter anterior
          </button>
        )}
      </div>
    </div>
  );
}

function Editor({
  reviewers,
  items,
  previous,
  disciplineId,
}: {
  reviewers: Option[];
  items: Option[];
  previous?: MatrixData;
  disciplineId?: string;
}) {
  const [open, show] = useState(false);
  const title = previous ? "Criar revisão" : "Nova matriz";
  const initial = previous?.lines.map((line) => ({ ...line }));
  const prepare = (d: Params, form: HTMLFormElement) => {
    if (
      form.querySelector(
        ".if-safe-restrictions [aria-busy=true],.if-safe-restrictions [role=alert]",
      )
    )
      throw Error(
        "Confira as opções de obra e prestador antes de salvar a matriz.",
      );
    const lines = rowData(d, "requirement", columns);
    if (lines.some((line) => !line.mandatory && line.effect === "block"))
      throw Error(
        "Somente requisitos obrigatórios podem impedir a mobilização.",
      );
    if (d.valid_until && String(d.valid_until) < String(d.valid_from))
      throw Error("Revise a vigência da matriz.");
    return { ...d, lines };
  };
  return (
    <Modal
      title={title}
      trigger={
        <button type="button" className={previous ? "" : "if-primary"}>
          <Plus size={18} />
          {title}
        </button>
      }
      wide
      open={open}
      onOpenChange={show}
    >
      <Form
        action="matrix"
        className="if-safe-form if-safe-matrix-editor"
        params={
          previous ? { discipline_id: previous.discipline_id } : undefined
        }
        submit="Salvar matriz"
        prepare={prepare}
        after={() => show(false)}
      >
        {previous && (
          <div className="if-safe-scope if-span">
            <strong>
              {items.find((x) => x.id === previous.discipline_id)?.label}
            </strong>
            <small>
              Revisão da versão {previous.version}. A nova matriz fica em
              rascunho até a publicação.
            </small>
          </div>
        )}
        <Field
          name="title"
          label="Nome da matriz"
          value={previous?.title}
          wide={!!previous}
        />
        {!previous && (
          <Field
            name="discipline_id"
            label="Disciplina"
            options={items}
            value={disciplineId}
          />
        )}
        <Field name="valid_from" label="Vigência inicial" type="date" />
        <Field name="valid_until" label="Vigência final" type="date" optional />
        <Lines
          legend="Requisito"
          prefix="requirement"
          add="Adicionar requisito"
          max={200}
          initial={initial}
        >
          {(name, v) => {
            const original = previous?.lines.find((x) => x.id === v.id);
            return (
              <>
                <Field
                  name={name("label")}
                  label="Documento ou exigência"
                  value={String(v.label ?? "")}
                />
                <Field
                  name={name("reviewer")}
                  label="Revisor habilitado"
                  options={reviewers}
                  value={String(v.reviewer ?? "")}
                />
                <Field
                  name={name("lead_days")}
                  label="Antecedência (dias)"
                  type="number"
                  min={0}
                  max={36500}
                  value={String(v.lead_days ?? "")}
                />
                <Field
                  name={name("effect")}
                  label="Efeito da pendência"
                  options={effects}
                  value={String(v.effect ?? "")}
                />
                <Field
                  name={name("mandatory")}
                  label="Obrigatório para esta atividade"
                  type="checkbox"
                  optional
                  value={!!v.mandatory}
                />
                <details
                  className="if-fold if-span if-safe-restrictions"
                  open={
                    !!(
                      original?.work_id ||
                      original?.supplier_id ||
                      original?.sector ||
                      original?.person_ref
                    )
                  }
                >
                  <summary>
                    <SlidersHorizontal size={17} />
                    Restringir aplicação
                    <ChevronDown className="if-drop" size={17} />
                  </summary>
                  <div className="if-form">
                    <Field
                      name={name("sector")}
                      label="Setor"
                      optional
                      value={String(v.sector ?? "")}
                    />
                    <Field
                      name={name("person_ref")}
                      label="Referência de pessoa"
                      optional
                      value={String(v.person_ref ?? "")}
                    />
                    <ScopePicker
                      view="suppliers"
                      name={name("supplier_id")}
                      label="Prestador"
                      id={original?.supplier_id}
                      current={original?.supplier}
                    />
                    <ScopePicker
                      view="works"
                      name={name("work_id")}
                      label="Obra"
                      id={original?.work_id}
                      current={original?.work}
                    />
                  </div>
                </details>
              </>
            );
          }}
        </Lines>
      </Form>
    </Modal>
  );
}
function RequirementList({
  lines,
  reviewers,
}: {
  lines: Requirement[];
  reviewers: Option[];
}) {
  return (
    <div className="if-safe-lines">
      {lines.map((x) => {
        const reviewer = reviewers.find((p) => p.id === x.reviewer)?.label;
        const restrictions = [
          x.work_id && (x.work ?? "Obra específica"),
          x.supplier_id && (x.supplier ?? "Prestador específico"),
          x.sector,
          x.person_ref,
        ].filter(Boolean);
        const Icon = x.effect === "block" ? ShieldAlert : ClipboardCheck;
        return (
          <div key={x.id} className="if-safe-line">
            <div>
              <strong>{x.label}</strong>
              <small>
                {x.mandatory ? "Obrigatório" : "Opcional"} · Antecedência de{" "}
                {x.lead_days} {x.lead_days === 1 ? "dia" : "dias"}
              </small>
              {!!restrictions.length && (
                <small>{restrictions.join(" · ")}</small>
              )}
            </div>
            <div>
              <span className="if-safe-meta">
                <Users size={16} />
                {reviewer ?? "Revisor a conferir"}
              </span>
              <span className="if-safe-meta">
                <Icon size={16} />
                {effects[x.effect]}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function Matrix({
  page,
  disciplineId,
}: {
  page: SafetyPage;
  disciplineId?: string;
}) {
  const catalog = useRead<WorkList>("works", { limit: 1 });
  return (
    <Resource query={catalog}>
      {(c) => (
        <Panel
          title="Matrizes por disciplina"
          className="if-safe-panel"
          icon={ClipboardCheck}
          aside={
            <div className="if-actions">
              <Action
                title="Nova disciplina"
                icon={Plus}
                action="discipline"
                className="if-safe-form"
                primary={!c.disciplines.length}
              >
                <Field label="Disciplina" name="label" wide />
              </Action>
              {!!c.disciplines.length && !!page.reviewers.length && (
                <Editor
                  reviewers={page.reviewers}
                  items={c.disciplines}
                  disciplineId={disciplineId}
                />
              )}
            </div>
          }
        >
          {!page.reviewers.length && (
            <p className="if-alert">
              Sem revisores habilitados. Confira as permissões da edição.
            </p>
          )}
          {!page.sets.length && (
            <Empty title="Critérios a definir">
              {!c.disciplines.length
                ? "Cadastre uma disciplina para definir a primeira matriz."
                : "Nenhuma matriz cadastrada para esta seleção."}
            </Empty>
          )}
          {page.sets.map((m) => {
            const discipline = c.disciplines.find(
              (d) => d.id === m.discipline_id,
            )?.label;
            const newer = page.sets.some(
              (x) =>
                x.discipline_id === m.discipline_id &&
                x.version > m.version &&
                x.published_at,
            );
            const replaced = page.sets.some(
              (x) =>
                x.discipline_id === m.discipline_id &&
                x.version > m.version &&
                x.published_at &&
                x.valid_from <= page.date,
            );
            const state = !m.published_at
              ? "Rascunho"
              : replaced || m.retired_at
                ? "Substituída"
                : m.valid_from > page.date
                  ? "Vigência futura"
                  : m.valid_until && m.valid_until < page.date
                    ? "Vencida"
                    : "Publicada";
            const Icon = m.published_at ? ShieldCheck : FileText;
            const count =
              m.lines.length +
              (m.lines.length === 1 ? " requisito" : " requisitos");
            const period =
              "De " +
              stamp(m.valid_from) +
              (m.valid_until ? " até " + stamp(m.valid_until) : "");
            const unavailable = m.lines.some(
              (x) => !page.reviewers.some((p) => p.id === x.reviewer),
            );
            return (
              <details className="if-fold if-safe-matrix" key={m.id}>
                <summary>
                  <span className="if-service">
                    <Icon size={21} />
                  </span>
                  <span>
                    <strong>
                      {m.title} · v{m.version}
                    </strong>
                    <small>
                      {discipline} · {count}
                    </small>
                  </span>
                  <span className="if-safe-meta">
                    <CalendarDays size={16} />
                    {period}
                  </span>
                  <span
                    className="if-chip"
                    data-tone={
                      state === "Publicada"
                        ? "green"
                        : state === "Vencida"
                          ? "red"
                          : "blue"
                    }
                  >
                    {state}
                  </span>
                  <ChevronDown className="if-drop" size={18} />
                </summary>
                <div className="if-stack">
                  <RequirementList lines={m.lines} reviewers={page.reviewers} />
                  {m.published_at && (
                    <small>
                      Publicada em {stamp(m.published_at)} ·{" "}
                      {m.publication_reason}
                    </small>
                  )}
                  {unavailable && (
                    <p className="if-alert">
                      Crie uma revisão para indicar revisores habilitados.
                    </p>
                  )}
                  <div className="if-actions">
                    {!!page.reviewers.length && (
                      <Editor
                        reviewers={page.reviewers}
                        items={c.disciplines}
                        previous={m}
                      />
                    )}
                    {!m.published_at && !newer && !unavailable && (
                      <Action
                        title="Publicar matriz"
                        icon={ShieldCheck}
                        primary
                        action="publish_matrix"
                        className="if-safe-form"
                        params={{ id: m.id, version: m.version }}
                        review="Conferi o escopo, a vigência e os efeitos com a equipe habilitada."
                      >
                        <div className="if-safe-scope if-span">
                          <strong>
                            {m.title} · v{m.version}
                          </strong>
                          <small>
                            {discipline} · {count} · {period}
                          </small>
                          <RequirementList
                            lines={m.lines}
                            reviewers={page.reviewers}
                          />
                        </div>
                        <Field
                          label="Fundamento da publicação"
                          name="reason"
                          type="textarea"
                          maxLength={600}
                        />
                      </Action>
                    )}
                  </div>
                </div>
              </details>
            );
          })}
        </Panel>
      )}
    </Resource>
  );
}
