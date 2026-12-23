import { useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  HardHat,
  UserRound,
  ClipboardCheck,
  Clock,
  Plus,
  ShieldAlert,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { dateKey, type Option, stamp, type Ticket } from "../domain";
import { useRead, useScope } from "../scope";
import { Action, Empty, Field, Form, Modal, Panel, Resource } from "../ui";
import { Lookup } from "../rows";
import { FilePicker, FileButton } from "../Gallery";
import { useFilePipeline } from "./pipeline";
import type { Inspection } from "./safetyModel";

function Create({ previous }: { previous?: Inspection }) {
  const [open, show] = useState(false),
    [photo, choose] = useState<File>();
  const people = useRead<Option[]>("people", {}, open);
  const stage = useFilePipeline();
  const s = useScope(),
    work =
      previous?.work_id ??
      (s.filters.tipo === "obra" ? s.filters.id : undefined);
  return (
    <Modal
      title="Nova inspeção"
      open={open}
      onOpenChange={(value) => {
        show(value);
        choose(undefined);
      }}
      wide
      trigger={
        <button type="button" className={previous ? "" : "if-primary"}>
          <Plus size={17} />
          {previous ? "Nova inspeção nesta obra" : "Nova inspeção"}
        </button>
      }
    >
      <Resource query={people}>
        {(list) => (
          <Form
            action="inspection"
            className="if-safe-form"
            draftKey={"inspection." + (work ?? "new")}
            submit="Registrar inspeção"
            prepare={async (d) =>
              photo
                ? {
                    ...d,
                    file_id: await stage.upload(
                      photo,
                      "safety",
                      "Foto da inspeção",
                    ),
                  }
                : d
            }
            after={() => {
              show(false);
              choose(undefined);
            }}
          >
            {previous ? (
              <div className="if-safe-scope if-span">
                <strong>{previous.work}</strong>
                <small>O registro encerrado permanece no histórico.</small>
                <input type="hidden" name="work_id" value={previous.work_id} />
              </div>
            ) : (
              <Lookup name="work_id" label="Obra" view="works" value={work} />
            )}
            <Lookup<Ticket>
              name="request_id"
              label="Demanda relacionada"
              view="requests"
              params={{ state: "all" }}
              format={(t) => t.protocol + " · " + t.place}
              optional
            />
            <h3 className="if-form-section">
              <ClipboardList size={18} />
              Registro de campo
            </h3>
            <Field
              label="Achado"
              rows={2}
              placeholder="O que foi observado no local?"
              name="finding"
              type="textarea"
              maxLength={2000}
            />
            <Field
              label="Providência"
              rows={2}
              placeholder="Qual medida será conferida?"
              name="action"
              type="textarea"
              maxLength={2000}
            />
            <Field label="Responsável" name="owner_id" options={list} />
            <Field label="Prazo de conferência" name="due" type="date" />
            <h3 className="if-form-section">
              <Camera size={18} />
              Evidência restrita
            </h3>
            <FilePicker
              label="Foto da inspeção"
              onFile={choose}
              required={false}
              photo
            />
            {stage.progress > 0 && stage.progress < 100 && (
              <progress
                className="if-span"
                value={stage.progress}
                max={100}
                aria-label="Preparação da foto"
              />
            )}
            {stage.error && <p role="alert">{stage.error}</p>}
          </Form>
        )}
      </Resource>
    </Modal>
  );
}

function InspectionCard({
  item: x,
  today,
  active,
  onLeave,
}: {
  item: Inspection;
  active: boolean;
  onLeave: () => void;
  today: string;
}) {
  const s = useScope();
  const late = x.due < today && !x.closed_at;
  const [expanded, show] = useState(active || !x.closed_at);
  const heading = useRef<HTMLButtonElement>(null);
  const Icon = x.closed_at ? CheckCircle2 : late ? ShieldAlert : Clock;
  const state = { infraOrigin: "seguranca-do-trabalho" };
  return (
    <article className="if-safe-inspection">
      <h3>
        <button
          type="button"
          ref={heading}
          aria-expanded={expanded}
          onClick={() => show(!expanded)}
        >
          <span className="if-safe-doc-title">
            <HardHat size={20} />
            {x.work}
          </span>
          <span
            className="if-chip"
            data-tone={x.closed_at ? "green" : late ? "red" : "amber"}
          >
            <Icon size={16} />
            {x.closed_at
              ? "Verificada em " + stamp(x.closed_at)
              : late
                ? "Vencida em " + stamp(x.due)
                : "Até " + stamp(x.due)}
          </span>
          <ChevronDown size={18} className="if-drop" />
        </button>
      </h3>
      <div className="if-safe-inspection-summary">
        <strong>{x.finding}</strong>
        <span className="if-safe-meta">
          <UserRound size={16} />
          {x.owner}
        </span>
      </div>
      {expanded && (
        <div className="if-safe-inspection-detail">
          <div className="if-safe-scope">
            <small>
              <ClipboardList size={16} /> Providência
            </small>
            <p>{x.action}</p>
            {x.closed_at && (
              <small>
                <CalendarDays size={16} /> Prazo de conferência · {stamp(x.due)}
              </small>
            )}
          </div>
          {x.closed_at && (
            <div className="if-safe-opinion" data-state="approved">
              <strong>Resultado da verificação</strong>
              <p>{x.result}</p>
            </div>
          )}
          <div className="if-section">
            <div className="if-inline">
              <Link
                className="if-text"
                state={state}
                onClick={onLeave}
                to={s.href("obras/" + x.work_id)}
              >
                Abrir obra
                <ArrowRight size={16} />
              </Link>
              {x.request_id && (
                <Link
                  className="if-text"
                  state={state}
                  onClick={onLeave}
                  to={s.href("demandas/" + x.request_id)}
                >
                  Abrir demanda
                  <ArrowRight size={16} />
                </Link>
              )}
              {x.file_id && <FileButton id={x.file_id} label="Ver foto" />}
            </div>
            {!x.closed_at ? (
              <Action
                action="close_inspection"
                icon={ClipboardCheck}
                primary
                className="if-safe-form"
                title="Verificar encerramento"
                button="Encerrar inspeção"
                params={{ id: x.id }}
                review="Verifiquei a providência e confirmo o encerramento da inspeção."
                after={() =>
                  requestAnimationFrame(() => heading.current?.focus())
                }
              >
                <div className="if-safe-scope if-span">
                  <strong>{x.work}</strong>
                  <p>{x.finding}</p>
                  <small>Providência</small>
                  <p>{x.action}</p>
                  <small>
                    {x.owner} · Até {stamp(x.due)}
                  </small>
                </div>
                <Field
                  name="result"
                  label="Resultado da verificação"
                  type="textarea"
                  maxLength={2000}
                />
              </Action>
            ) : (
              <Create previous={x} />
            )}
          </div>
        </div>
      )}
    </article>
  );
}
export function Inspections({
  items,
  active,
  onLeave,
}: {
  items: Inspection[];
  active?: string;
  onLeave: (id: string) => void;
}) {
  const s = useScope(),
    today = dateKey(new Date(s.serverAt));
  const work = s.filters.tipo === "obra" ? s.filters.id : undefined;
  return (
    <Panel
      title="Inspeções de campo"
      icon={ClipboardCheck}
      className="if-safe-panel"
      aside={<Create />}
    >
      {!items.length && (
        <Empty
          title={
            work || s.filters.setor
              ? "Nenhuma inspeção neste filtro"
              : "Sem inspeções registradas"
          }
          action={
            work || s.filters.setor ? (
              <button
                type="button"
                onClick={() =>
                  s.update({ tipo: undefined, id: undefined, setor: undefined })
                }
              >
                Limpar filtros
              </button>
            ) : undefined
          }
        >
          Registre o achado, a providência e quem fará a conferência.
        </Empty>
      )}
      {items.map((x) => (
        <InspectionCard
          active={x.id === active}
          onLeave={() => onLeave(x.id)}
          key={x.id}
          item={x}
          today={today}
        />
      ))}
    </Panel>
  );
}
