import { rowData } from "../forms";
import "./checklist.css";
import { useState, useRef } from "react";
import {
  ArrowLeft,
  Users,
  UserPlus,
  ListChecks,
  X,
  MapPin,
  Settings2,
  ChevronDown,
  CalendarDays,
  ChevronRight,
  Construction,
  Building2,
  Plus,
  Repeat2,
} from "lucide-react";
import { useRead, useScope } from "../scope";
import {
  type Params,
  type Option,
  type Team,
  type Ticket,
  type Place,
  type Receipt,
  number,
} from "../domain";
import { Action, Empty, Field, Form, Modal, Resource } from "../ui";
import { Lines, Lookup } from "../rows";
import {
  modeText,
  modes,
  risks,
  methods,
  frequencies,
  revision,
  type Work,
  type WorkDetail,
  type WorkList,
  type Step,
} from "./model";
const icons = {
  temporary: Construction,
  permanent: Building2,
  recurring: Repeat2,
};
function Owner({ value, external }: { value?: string; external?: string }) {
  const people = useRead<Option[]>("crew_people");
  const [manual, setManual] = useState(!!external);
  return (
    <Resource query={people}>
      {(rows) => {
        const custom = manual || !rows.length;
        return (
          <div className="if-owner-select">
            {custom ? (
              <Field
                key="external"
                label="Nome do responsável"
                name="external_owner"
                value={external}
                placeholder="Nome e sobrenome"
                maxLength={140}
              />
            ) : (
              <Field
                key="roster"
                label="Responsável interno"
                name="owner_id"
                options={rows}
                value={value}
              />
            )}
            {rows.length > 0 && (
              <button
                className="if-owner-toggle"
                type="button"
                onClick={() => setManual(!manual)}
              >
                {custom ? <Users size={15} /> : <UserPlus size={15} />}
                {custom ? "Usar comissão" : "Adicionar nome"}
              </button>
            )}
            {custom && (
              <small>
                O nome fica nesta obra, sem criar acesso ao sistema.
              </small>
            )}
          </div>
        );
      }}
    </Resource>
  );
}

const suggestions = {
  temporary: ["Preparar o local", "Montar a estrutura", "Conferir a montagem"],
  permanent: ["Preparar a frente", "Executar o projeto", "Vistoriar a entrega"],
  recurring: [
    "Conferir o local",
    "Executar o serviço",
    "Verificar o resultado",
  ],
};
function Plan({ mode }: { mode: Work["mode"] }) {
  const [steps, setSteps] = useState(() =>
    suggestions[mode].map((title, id) => ({ id, title })),
  );
  const next = useRef(steps.length);
  const inputs = useRef(new Map<number, HTMLInputElement>());
  function focus(id: number) {
    requestAnimationFrame(() => inputs.current.get(id)?.focus());
  }
  function append() {
    const id = next.current++;
    setSteps((rows) => [...rows, { id, title: "" }]);
    focus(id);
  }
  return (
    <fieldset className="if-plan">
      <legend>
        <ListChecks size={18} />
        Etapas da obra
      </legend>
      <div className="if-plan-list">
        {steps.map(({ id, title }, i) => (
          <div key={id}>
            <label>
              <span>{(i + 1).toString().padStart(2, "0")}</span>
              <input
                aria-label={"Etapa " + (i + 1)}
                name={"step." + id + ".title"}
                required
                maxLength={180}
                ref={(el) => {
                  if (el) inputs.current.set(id, el);
                  else inputs.current.delete(id);
                }}
                defaultValue={title}
                placeholder="Descreva a etapa"
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  if (!e.currentTarget.value.trim()) return;
                  if (i < steps.length - 1) focus(steps[i + 1].id);
                  else if (steps.length < 100) append();
                }}
              />
            </label>
            {steps.length > 1 && (
              <button
                type="button"
                aria-label={"Remover etapa " + (i + 1)}
                title="Remover etapa"
                onClick={() => {
                  setSteps((rows) => rows.filter((row) => row.id !== id));
                  focus((steps[i + 1] ?? steps[i - 1]).id);
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="if-section">
        {steps.length < 100 && (
          <button type="button" onClick={append}>
            <Plus size={16} />
            Adicionar etapa
          </button>
        )}
        <small aria-live="polite">
          {steps.length} {steps.length === 1 ? "etapa" : "etapas"} ·{" "}
          {number(100 / steps.length, 2)}% cada
        </small>
      </div>
    </fieldset>
  );
}
export function TeamField({ value }: { value?: string }) {
  const teams = useRead<Team[]>("teams");
  return (
    <Resource query={teams}>
      {(rows) => (
        <Field
          label="Equipe de campo"
          name="team_id"
          options={rows.map((t) => ({ id: t.id, label: t.name }))}
          optional
          value={value}
        />
      )}
    </Resource>
  );
}
export function Center() {
  return (
    <Action icon={Plus} action="cost_center" title="Cadastrar centro de custo">
      <Field name="code" label="Código" />
      <Field name="label" label="Centro de custo" />
    </Action>
  );
}
function Steps({ weighted, steps }: { weighted: boolean; steps?: Step[] }) {
  const [sum, total] = useState(
    steps?.reduce((acc, x) => acc + (x.weight ?? 0), 0) ?? 0,
  );
  return (
    <>
      <Lines
        legend="Etapa"
        prefix="step"
        add="Adicionar etapa"
        initial={steps?.map((x) => ({
          title: x.title,
          weight: x.weight,
          mandatory: x.mandatory,
        }))}
        onChange={(rows) =>
          total(rows.reduce((acc, x) => acc + Number(x.weight || 0), 0))
        }
      >
        {(name, v) => (
          <>
            <Field
              label="Marco"
              name={name("title")}
              value={String(v.title ?? "")}
            />
            {weighted && (
              <Field
                name={name("weight")}
                label="Peso (%)"
                type="number"
                min={0.001}
                max={100}
                step={0.001}
                value={Number(v.weight) || undefined}
              />
            )}
            <Field label="Entrega prevista" name={name("due")} type="date" />
            <Field
              type="checkbox"
              name={name("mandatory")}
              label="Obrigatória para concluir"
              value={v.mandatory !== false}
              optional
            />
          </>
        )}
      </Lines>
      {weighted && (
        <p aria-live="polite" className="if-span">
          Soma dos pesos · <b>{number(sum, 3)} de 100%</b>
        </p>
      )}
    </>
  );
}
function Sections() {
  const [total, set] = useState(0),
    [unit, select] = useState("m²");
  return (
    <>
      <Field
        label="Unidade da medição"
        name="unit"
        value={unit}
        onChange={select}
      />
      <Lines
        prefix="area"
        legend="Trecho"
        add="Adicionar trecho"
        max={200}
        onChange={(rows) =>
          set(rows.reduce((a, x) => a + Number(x.planned || 0), 0))
        }
      >
        {(name) => (
          <>
            <Field label="Pavilhão, fachada ou trecho" name={name("place")} />
            <Field
              type="number"
              label="Quantidade prevista"
              name={name("planned")}
              min={0.001}
              step={0.001}
            />
          </>
        )}
      </Lines>
      <p className="if-span">
        Total previsto ·{" "}
        <b>
          {number(total, 3)} {unit}
        </b>
      </p>
    </>
  );
}
function plan(d: Params) {
  const steps = rowData(d, "step", ["title", "due", "mandatory", "weight"]),
    sections = rowData(d, "area", ["place", "planned", "id", "carry"]);
  if (d.method === "checklist") {
    const titles = steps.map((step) =>
      String(step.title ?? "")
        .trim()
        .toLocaleLowerCase("pt-BR"),
    );
    if (!titles.length || titles.some((t) => !t))
      throw Error("Preencha a descrição das etapas.");
    if (new Set(titles).size !== titles.length)
      throw Error("Use uma descrição diferente em cada etapa.");
  }
  if (steps.length) d.steps = steps;
  if (sections.length) d.sections = sections;
  return d;
}
function Create({
  mode,
  ticket,
  origin,
  after,
}: {
  mode: Work["mode"];
  ticket?: Ticket;
  origin?: Place;
  after: (r: Receipt) => void;
}) {
  const s = useScope(),
    permanent = mode === "permanent",
    temp = mode === "temporary";
  const [method, select] = useState<keyof typeof methods>("checklist");
  const options = useRead<WorkList>("works", { limit: 1 }),
    places = useRead<Place[]>("locations", {}, !origin && !ticket);
  const [place, choose] = useState<Place>();
  return (
    <Form
      className="if-work-editor"
      action={ticket ? "convert" : "work"}
      submit={ticket ? "Converter em obra" : "Salvar obra ou serviço"}
      after={after}
      prepare={plan}
      params={{ mode, request_id: ticket?.id, entity_id: origin?.id }}
    >
      {ticket && (
        <strong className="if-span">
          {ticket.protocol} · {ticket.place}
        </strong>
      )}
      {origin && (
        <div className="if-execution-site if-span">
          <MapPin size={21} />
          <div>
            <small>Local da execução</small>
            <strong>{origin.label}</strong>
          </div>
          {origin.code && origin.code !== origin.label && (
            <span>{origin.code}</span>
          )}
          <input name="place" type="hidden" value={origin.label} />
        </div>
      )}
      <Field
        name="title"
        label="Nome da frente"
        placeholder="Ex. Pintura das fachadas"
        wide
      />
      <Field
        name="discipline"
        label="Disciplina"
        hint={options.value?.disciplines
          .slice(0, 4)
          .map((d) => d.label)
          .join(" · ")}
      />
      <Owner />
      {!origin && !ticket && (
        <Resource query={places}>
          {(rows) =>
            rows.length ? (
              <Field
                name="location_id"
                label="Local já cadastrado"
                options={rows.map((p) => ({
                  ...p,
                  label: p.code + " · " + p.label,
                }))}
                optional
                wide
                onChange={(id) => choose(rows.find((r) => r.id === id))}
              />
            ) : null
          }
        </Resource>
      )}
      <Field
        key={"sec" + place?.id}
        name="sector"
        label="Setor"
        value={
          origin
            ? undefined
            : (ticket?.sector ?? place?.sector ?? s.filters.setor)
        }
      />
      {!origin && (
        <Field
          key={"site" + place?.id}
          name="place"
          label="Local da execução"
          value={ticket?.place ?? place?.label}
        />
      )}
      <Field
        label="Como medir o avanço"
        name="method"
        options={methods}
        value={method}
        onChange={(v) => {
          if (v) select(v as keyof typeof methods);
        }}
        wide={!origin}
      />
      {method === "direct" && (
        <Field label="Critério da medição" name="criterion" wide />
      )}
      {method === "quantity" && <Sections />}
      {method === "checklist" ? (
        <Plan mode={mode} />
      ) : (
        (permanent || method === "weighted") && (
          <Steps weighted={method === "weighted"} />
        )
      )}
      {!temp && (
        <>
          {" "}
          <Field
            name="scope"
            label="Escopo do serviço"
            type="textarea"
            optional={temp}
            maxLength={3000}
          />
        </>
      )}
      {mode === "recurring" && (
        <>
          <Field
            label="Periodicidade"
            name="periodicity"
            options={frequencies}
            value="edition"
          />
          <Field
            label="Identificação desta ocorrência"
            name="occurrence"
            value={s.edition}
          />
          <Field
            name="lead_days"
            label="Antecedência para cotar (dias)"
            type="number"
            optional
          />
        </>
      )}

      <details
        className="if-work-options if-span"
        open={permanent || undefined}
      >
        <summary>
          <Settings2 size={17} />
          {permanent ? "Execução e prazos" : "Equipe, prazos e outros dados"}
          <ChevronDown size={16} className="if-drop" />
        </summary>
        <div className="if-form">
          {temp && (
            <>
              {" "}
              <Field
                name="scope"
                label="Escopo do serviço"
                type="textarea"
                optional={temp}
                maxLength={3000}
              />
            </>
          )}
          <Field name="executor" label="Executor" optional={!permanent} />
          <Lookup
            view="suppliers"
            name="supplier_id"
            label="Fornecedor ou prestador"
            optional
          />
          {!temp && (
            <>
              <Field
                name="technician"
                label="Responsável técnico"
                optional={!permanent}
              />
              <Field
                name="area_m2"
                label="Área física (m²)"
                type="number"
                min={0.001}
                step={0.001}
                optional
              />
              <Field
                name="requester"
                label="Organização solicitante"
                optional
              />
            </>
          )}
          <Resource query={options}>
            {(v) => (
              <>
                <Field
                  name="center_id"
                  label="Centro de custo"
                  options={v.centers ?? []}
                  optional={!permanent}
                />
                <Center />
              </>
            )}
          </Resource>
          <TeamField />
          <Field
            name="planned_start"
            label="Início previsto"
            type="date"
            optional={!permanent}
          />
          <Field
            name="due"
            label="Entrega prevista"
            type="date"
            optional={!permanent}
          />
          <Field
            name="impact"
            label="Impacto crítico"
            options={risks}
            optional
          />
          <Field name="action_needed" label="Próxima ação" optional />
        </div>
      </details>
    </Form>
  );
}
export function NewWork({
  ticket,
  title = "Nova obra ou serviço",
  openInitially = false,
  mapEntity,
  onCreated,
}: {
  ticket?: Ticket;
  title?: string;
  openInitially?: boolean;
  mapEntity?: string;
  onCreated?: (id: string) => void;
}) {
  const s = useScope(),
    [open, show] = useState(openInitially),
    [mode, select] = useState<Work["mode"]>();
  const entity =
    mapEntity ??
    (s.filters.tipo === "ponto" && openInitially ? s.filters.id : undefined);
  const place = useRead<Place>("work_origin", { id: entity }, !!entity && open);
  const finish = (r: Receipt) => {
    show(false);
    select(undefined);
    if (onCreated) onCreated(r.id);
    else s.navigate(s.href("obras/" + r.id));
  };
  if (!s.can("coord")) return null;
  return (
    <Modal
      title={
        ticket
          ? "Converter em obra"
          : mapEntity
            ? "Nova obra ou serviço"
            : title
      }
      wide
      open={open}
      onOpenChange={(v) => {
        show(v);
        select(undefined);
        if (!v && openInitially && !mapEntity)
          s.update({ estado: undefined, tipo: undefined, id: undefined });
      }}
      trigger={
        <button className={ticket ? "" : "if-primary"}>
          <Plus size={18} />
          {ticket ? "Converter em obra" : title}
        </button>
      }
    >
      {!mode ? (
        <div className="if-mode-list">
          {mapEntity && place.value && (
            <div className="if-site-caption">
              <MapPin size={17} />
              {place.value.label}
            </div>
          )}
          {(Object.keys(modes) as Work["mode"][]).map((type) => {
            const Icon = icons[type];
            return (
              <button
                type="button"
                key={type}
                className="if-row"
                data-modality={type}
                onClick={() => select(type)}
              >
                <Icon size={21} />
                <div>
                  <b>{modes[type]}</b>
                  <small>{modeText[type]}</small>
                </div>
                <ChevronRight size={18} />
              </button>
            );
          })}
          {ticket && <LinkExisting ticket={ticket} after={finish} />}
        </div>
      ) : (
        <div className="if-stack">
          <div className="if-section">
            <button type="button" onClick={() => select(undefined)}>
              <ArrowLeft size={16} />
              Modalidade
            </button>
            <b>{modes[mode]}</b>
          </div>
          {entity ? (
            <Resource query={place}>
              {(p) =>
                p ? (
                  <Create mode={mode} origin={p} after={finish} />
                ) : (
                  <Empty title="Ponto indisponível na planta atual" />
                )
              }
            </Resource>
          ) : (
            <Create mode={mode} ticket={ticket} after={finish} />
          )}
        </div>
      )}
    </Modal>
  );
}
function LinkExisting({
  ticket,
  after,
}: {
  ticket: Ticket;
  after: (r: Receipt) => void;
}) {
  const [selected, choose] = useState<Work>();
  return (
    <Form
      action="convert"
      submit="Vincular à obra"
      after={after}
      params={{ request_id: ticket.id, version: selected?.version }}
    >
      <Lookup<Work>
        view="works"
        name="id"
        label="Ou selecionar obra existente"
        choose={choose}
      />
    </Form>
  );
}
export function Next({ work: w }: { work: WorkDetail }) {
  const s = useScope();
  const choices = s.choices.filter(
    (c) =>
      c.project_id === s.project_id &&
      c.rights.includes("coord") &&
      (c.edition > s.edition || (c.id === s.id && w.periodicity !== "edition")),
  );
  const [dest, select] = useState(choices.at(-1));
  const [open, show] = useState(false);
  return (
    <Modal
      title="Preparar próxima edição"
      wide
      open={open}
      onOpenChange={show}
      trigger={
        <button>
          <Repeat2 size={17} />
          Preparar próxima edição
        </button>
      }
    >
      {!dest ? (
        <Empty title="Cadastre uma edição de destino">
          A coordenação pode abrir o próximo ciclo no painel.
        </Empty>
      ) : (
        <Form
          action="next_work"
          submit="Criar ocorrência"
          params={revision(w)}
          prepare={plan}
          review="Conferi o saldo incluído no novo escopo e o responsável."
          after={(r) => {
            show(false);
            s.navigate(
              s.href("obras/" + r.id, { edicao: String(dest.edition) }),
            );
          }}
        >
          <p className="if-span">
            Só o escopo revisado segue para o próximo ciclo. Custos, medições,
            documentos e aceites continuam na ocorrência original.
          </p>
          <Field
            label="Edição de destino"
            name="destination"
            value={dest.id}
            onChange={(id) => select(choices.find((c) => c.id === id) ?? dest)}
            options={choices.map((x) => ({
              id: x.id,
              label: String(x.edition),
            }))}
          />
          <Field
            key={dest.id}
            label="Identificação da ocorrência"
            name="occurrence"
            value={dest.edition}
          />
          <Owner value={w.owner_id} external={w.external_owner} />
          <Field
            label="Escopo revisado"
            name="scope"
            type="textarea"
            value={w.scope}
          />
          <Field
            name="planned_start"
            label="Início previsto"
            type="date"
            optional
          />
          <Field name="due" label="Entrega prevista" type="date" optional />
          {w.sections.map((part, i) => (
            <fieldset className="if-lines if-span" key={part.id}>
              <legend>{part.place}</legend>
              <input type="hidden" name={"area." + i + ".id"} value={part.id} />
              <p>
                Restam {number(part.balance, 3)} {part.unit} de{" "}
                {number(part.planned, 3)} {part.unit}. {part.reason}
              </p>
              <div className="if-form">
                <Field
                  label={"Total revisado (" + part.unit + ")"}
                  name={"area." + i + ".planned"}
                  value={part.planned}
                  type="number"
                  min={0.001}
                  step={0.001}
                />
                <Field
                  label={"Do total, saldo incluído (" + part.unit + ")"}
                  name={"area." + i + ".carry"}
                  value={part.balance}
                  type="number"
                  max={part.balance}
                  step={0.001}
                />
              </div>
            </fieldset>
          ))}
          {w.method === "weighted" && <Steps weighted steps={w.steps} />}
        </Form>
      )}
    </Modal>
  );
}
export function Edit({ work: w }: { work: WorkDetail }) {
  const canAssign = ["planned", "paused"].includes(w.state);
  const [impact, setImpact] = useState<string>();
  return (
    <Action
      title="Revisar frente"
      icon={CalendarDays}
      action="work"
      params={{ ...revision(w), impact }}
    >
      <Owner value={w.owner_id} external={w.external_owner} />
      <TeamField value={w.team_id} />
      <Field label="Prazo" name="due" value={w.due} type="date" optional />
      <Field label="Técnico" name="technician" value={w.technician} optional />
      {canAssign && (
        <>
          <Field label="Executor" name="executor" value={w.executor} optional />
          <Lookup
            view="suppliers"
            label="Vincular fornecedor"
            name="supplier_id"
            optional
          />
          <Field name="role" label="Papel do prestador" optional />
        </>
      )}
      <Field
        label="Impacto crítico"
        options={risks}
        value={w.impact}
        name="impact"
        optional
        onChange={setImpact}
      />
      <Field
        label="Próxima ação"
        name="action_needed"
        value={w.action_needed}
        optional
      />
      <Field label="Justificativa" name="reason" wide />
    </Action>
  );
}
