import { useId, useState } from "react";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Cable,
  ClipboardCheck,
  FileCheck2,
  Gauge,
  History,
  Layers3,
  MapPinned,
  MapPin,
  Pencil,
  Plus,
  UserRound,
  UtilityPole,
  Wrench,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { useRead, useScope } from "../scope";
import {
  Action,
  Empty,
  Field,
  Fold,
  Form,
  Modal,
  PageHeader,
  Panel,
  Resource,
} from "../ui";
import { Lookup } from "../rows";
import {
  dateKey,
  mapPath,
  number,
  stamp,
  textLabel,
  type Page,
  type Option,
} from "../domain";
import { EvidenceList, FileButton } from "../Gallery";
import {
  electric,
  hydraulic,
  kinds,
  mounts,
  networks,
  sanitary,
  type Node,
  type NodeDetail,
  type Source,
} from "./model";
import { SourceReference } from "./HydroCatalog";
import { HydroAtlas } from "./HydroAtlas";
import { Readings } from "./HydroReadings";
import {
  waterNetworks as water,
  networkPath as path,
  networkLayer,
  assetIcon,
  planTarget,
} from "./HydroView";

type Net = keyof typeof networks;
const assetEvents = {
  node: "Ficha técnica",
  mount: "Montagem",
  edge: "Conexão",
  reading: "Leitura",
  test: "Ensaio",
  license: "Licença",
};
function Suggest({
  name,
  label,
  value,
  choices,
  optional = false,
  required = false,
  onChange,
}: {
  name: string;
  label: string;
  value?: string;
  choices: string[];
  optional?: boolean;
  required?: boolean;
  onChange?: (v: string) => void;
}) {
  const id = useId();
  return (
    <label className="if-field">
      <span>
        {label}
        {optional && !required && <small> · opcional</small>}
      </span>
      <input
        name={name}
        list={id}
        required={!optional || required}
        defaultValue={value ?? ""}
        maxLength={200}
        placeholder={
          optional ? choices.slice(0, 3).join(" · ") : "Escolha ou digite"
        }
        autoComplete="off"
        onChange={(e) => onChange?.(e.target.value)}
      />
      <datalist id={id}>
        {choices.map((k) => (
          <option key={k} value={k} />
        ))}
      </datalist>
    </label>
  );
}
function Measure({
  name,
  label,
  units,
  node: n,
}: {
  name: "capacity" | "flow" | "pressure";
  label: string;
  units: string[];
  node?: Node;
}) {
  const unit = (name + "_unit") as
    "flow_unit" | "pressure_unit" | "capacity_unit";
  const [hasValue, setValue] = useState(n?.[name] != null),
    [hasUnit, setUnit] = useState(!!n?.[unit]);
  return (
    <>
      <Field
        name={name}
        label={label}
        type="number"
        step={name === "pressure" ? 0.001 : 0.0001}
        min={name === "capacity" ? 0.0001 : 0}
        inputMode="decimal"
        value={n?.[name]}
        optional={!hasUnit}
        onChange={(x) => setValue(!!x)}
      />
      <Suggest
        name={unit}
        label={
          name === "capacity" ? "Unidade" : "Unidade de " + label.toLowerCase()
        }
        choices={units}
        value={n?.[unit]}
        optional
        required={hasValue}
        onChange={(x) => setUnit(!!x.trim())}
      />
    </>
  );
}
function HydroFields({ node: n }: { node?: Node }) {
  return (
    <>
      <Measure
        name="flow"
        label="Vazão"
        units={["m³/h", "L/min", "L/s", "m³/s"]}
        node={n}
      />
      <Measure
        name="pressure"
        label="Pressão"
        units={["bar", "mca", "kPa", "psi", "kgf/cm²"]}
        node={n}
      />
    </>
  );
}
function LinkedPicker({ current }: { current?: string }) {
  const [change, toggle] = useState(false);
  const item = useRead<Node>("networks", { id: current }, !!current);
  // Preserve the saved link even when the lookup opens on a different page.
  return current && !change ? (
    <div className="if-h-preserve">
      <input type="hidden" name="linked_id" value={current} />
      <small>Equipamento vinculado</small>
      <b>{item.value?.label ?? "Vínculo atual"}</b>
      <button className="if-text" type="button" onClick={() => toggle(true)}>
        <Pencil size={15} />
        Alterar vínculo
      </button>
    </div>
  ) : (
    <Lookup
      view="networks"
      name="linked_id"
      label="Equipamento vinculado"
      optional
    />
  );
}
export function Editor({
  power = false,
  source,
  node,
  initial,
}: {
  power?: boolean;
  source?: Source;
  node?: Node;
  initial?: Net;
}) {
  const s = useScope(),
    [open, show] = useState(false);
  const [net, set] = useState<Net>(
    node?.network ??
      source?.network ??
      initial ??
      (power ? "power" : "distribution"),
  );
  const group =
    net === "power" ? electric : net === "sewage" ? sanitary : hydraulic;
  const title = node
    ? "Editar equipamento"
    : source
      ? source.historical
        ? "Identificar equipamento"
        : "Cadastrar na rede"
      : "Novo equipamento";
  const origin = source ?? node;
  return (
    <Modal
      title={title}
      open={open}
      onOpenChange={show}
      wide
      trigger={
        <button
          className="if-primary"
          type="button"
          aria-label={node ? "Editar" : title}
        >
          {node ? <Pencil size={17} /> : <Plus size={17} />}
          {node ? (
            "Editar"
          ) : source ? (
            title
          ) : (
            <span>
              Novo<span className="if-h-new"> equipamento</span>
            </span>
          )}
        </button>
      }
    >
      <Form
        action="node"
        className="if-h-editor"
        submit="Salvar equipamento"
        draftKey={"node." + (node?.id ?? source?.code ?? net)}
        params={{
          id: node?.id,
          version: node?.version,
          source_id: source?.code,
          source_version: source?.source_version,
          network: net,
          ...(origin ? { kind: origin.kind } : {}),
        }}
        after={(r) => {
          show(false);
          if (!node)
            s.navigate(
              s.href(path(power), {
                tipo: "rede",
                id: r.id,
                estado: "net",
                origem: s.filters.origem === "mapa" ? "mapa" : undefined,
              }),
            );
        }}
      >
        {source && <SourceReference source={source} />}
        <h3>
          <MapPin size={17} />
          Identificação e local
        </h3>
        {!origin && (
          <>
            {!power && (
              <Field
                name="network"
                label="Rede"
                options={water}
                value={net}
                onChange={(v) => {
                  if (v) set(v as Net);
                }}
              />
            )}
            <Field
              key={net}
              name="kind"
              label="Tipo"
              options={group}
              wide={power}
            />
          </>
        )}
        <Field
          name="code"
          label="Identificação"
          value={origin?.code}
          readOnly={!!node}
        />
        <Field name="label" label="Nome" value={origin?.label} />
        <Field
          name="sector"
          label="Setor"
          value={node?.sector ?? s.filters.setor}
        />
        <Field
          name="responsible"
          label="Responsável"
          value={node?.responsible}
        />
        <Suggest
          name="condition"
          label="Condição"
          value={node?.condition}
          choices={[
            "Em conferência",
            "Em operação",
            "Em manutenção",
            "Fora de operação",
          ]}
        />
        <Field
          name="maintenance_on"
          label="Próxima manutenção"
          type="date"
          optional
          value={node?.maintenance_on}
        />
        <h3>
          <Gauge size={17} />
          Dados técnicos
        </h3>
        <Measure
          name="capacity"
          label={power ? "Potência documentada" : "Capacidade"}
          units={
            power ? ["W", "kW", "kVA", "VA", "MW"] : ["L", "m³", "L/h", "m³/h"]
          }
          node={node}
        />
        {!power && (
          <>
            <Suggest
              name="pump_type"
              label="Tipo de bomba"
              choices={["Submersa", "Centrífuga", "Periférica"]}
              value={node?.pump_type}
              optional
            />
            <Field
              name="depth_m"
              label="Profundidade (m)"
              value={node?.depth_m}
              type="number"
              step={0.001}
              optional
            />
            <HydroFields node={node} />
          </>
        )}
        <LinkedPicker current={node?.linked_id} />
        <Field
          name="specification"
          label="Características e referência técnica"
          type="textarea"
          value={node?.specification}
          optional
        />
        {node && (
          <Field name="reason" label="Motivo da revisão" wide maxLength={600} />
        )}
      </Form>
    </Modal>
  );
}
function MountEditor({ node: n }: { node: NodeDetail }) {
  const [mode, change] = useState("unconfirmed"),
    s = useScope();
  return (
    <Panel title="Revisão de montagem" icon={UtilityPole}>
      {n.source ? (
        <>
          <SourceReference source={n.source} />
          {n.mounts[0]?.mode === "pole" &&
            !n.mounts[0].stale &&
            n.mounts[0].pole_source && (
              <Link
                className="if-text"
                to={s.href("energia", {
                  estado: "net",
                  tipo: "planta",
                  fonte: n.mounts[0].pole_source,
                })}
              >
                <UtilityPole size={16} />
                Consultar poste de referência
                <ArrowRight size={15} />
              </Link>
            )}
        </>
      ) : (
        <Empty title="Sem marcador vigente na planta" />
      )}
      {s.can("technical") && n.source && (
        <Action
          title="Revisar montagem"
          primary
          icon={Wrench}
          action="mount"
          params={{
            node_id: n.id,
            version: n.version,
            base_revision: n.base_revision,
          }}
          button="Salvar revisão"
          review="Conferi o equipamento, a posição e os parâmetros com o responsável técnico."
        >
          <SourceReference source={n.source} />
          <Field
            name="mode"
            label="Instalação"
            options={mounts}
            value={mode}
            onChange={change}
            wide
          />
          {mode === "pole" && (
            <>
              <Lookup
                view="networks"
                name="pole_id"
                label="Poste conferido"
                params={{ network: "power", kind: "pole" }}
              />
              <Field
                name="height_m"
                label="Altura da base (m)"
                type="number"
                min={0.001}
                step={0.001}
              />
              <Field
                name="orientation_deg"
                label="Giro local (graus)"
                type="number"
                min={-360}
                max={360}
                step={0.0001}
              />
              <Field
                name="offset_m"
                label="Afastamento no suporte (m)"
                type="number"
                min={0.001}
                step={0.001}
              />
              <Field name="support" label="Especificação do suporte" />
            </>
          )}
          <Field
            name="field_x"
            label="X conferido"
            type="number"
            min={-200}
            max={200}
            step="any"
            optional
          />
          <Field
            name="field_z"
            label="Z conferido"
            type="number"
            min={-200}
            max={200}
            step="any"
            optional
          />
          <Field name="precision_note" label="Fonte e precisão" wide />
          <Field name="reason" label="Motivo da revisão" maxLength={600} wide />
        </Action>
      )}
      {n.mounts.map((m) => (
        <div className="if-net-row" key={m.id}>
          <h3>
            {mounts[m.mode]} {m.pole ? "· " + m.pole : ""}
          </h3>
          {m.stale && (
            <div className="if-alert">A planta mudou. Confira novamente.</div>
          )}
          {m.pole && (
            <p>
              {m.height_m} m · {m.orientation_deg}° · Afastamento{" "}
              {number(m.offset_m, 3)} m · {m.support}
            </p>
          )}
          {m.field_x != null && (
            <p>
              Campo · X {number(m.field_x, 5)} · Z {number(m.field_z, 5)}
            </p>
          )}
          <small>
            Planta · X {number(m.plan_x, 5)} · Z {number(m.plan_z, 5)}
          </small>
          <p>{m.reason}</p>
          <small>
            {stamp(m.at)} · {m.precision_note}
          </small>
        </div>
      ))}
    </Panel>
  );
}
function HydroDetail({ node: n }: { node: NodeDetail }) {
  const s = useScope(),
    can = s.can("technical");
  const params = { node_id: n.id, version: n.version },
    filter = { node_id: n.id };
  const docs = useRead<Page<{ id: string; caption: string }>>(
    "files",
    { ...filter, limit: 100 },
    can,
  );
  const options = (docs.value?.rows ?? []).map((f) => ({
    id: f.id,
    label: f.caption,
  }));
  return (
    <>
      <Panel
        title="Ensaios"
        icon={ClipboardCheck}
        aside={
          can ? (
            <Action
              title="Registrar ensaio"
              primary
              icon={Plus}
              action="test"
              params={params}
              draftKey={"hydro." + n.id}
            >
              <Field
                name="tested_on"
                label="Data do ensaio"
                type="date"
                max={dateKey(new Date(s.serverAt))}
              />
              <Field name="technician" label="Responsável" />
              <HydroFields />
              <Field name="description" label="Resultado" type="textarea" />
              <Field
                name="file_id"
                label="Arquivo de ensaio"
                options={options}
                wide
                hint={
                  options.length
                    ? undefined
                    : "Vincule antes o arquivo na ficha do equipamento."
                }
              />
            </Action>
          ) : null
        }
      >
        {n.tests.map((v) => (
          <article key={v.id} className="if-net-row">
            <b>
              {stamp(v.tested_on)} · {v.technician}
            </b>
            <p>{v.description}</p>
            <div className="if-h-readouts if-grid-3">
              {v.flow != null && (
                <div>
                  <small>Vazão</small>
                  <b>
                    {number(v.flow, 4)} {v.flow_unit}
                  </b>
                </div>
              )}
              {v.pressure != null && (
                <div>
                  <small>Pressão</small>
                  <b>
                    {number(v.pressure, 3)} {v.pressure_unit}
                  </b>
                </div>
              )}
            </div>
            {can && <FileButton id={v.file_id} />}
          </article>
        ))}
        {!n.tests.length && <small>Nenhum ensaio vinculado.</small>}
      </Panel>
      <Panel
        title="Outorgas e licenças"
        icon={FileCheck2}
        aside={
          can ? (
            <Action
              title="Nova licença"
              primary
              action="license"
              params={params}
              icon={Plus}
            >
              <Field
                name="kind"
                label="Tipo"
                options={{
                  Outorga: "Outorga",
                  Licença: "Licença",
                  Outro: "Outro documento",
                }}
              />
              <Field name="document" label="Número" />
              <Field name="starts_on" label="Início de vigência" type="date" />
              <Field name="ends_on" label="Fim de vigência" type="date" />
              <Field
                name="file_id"
                label="Arquivo vinculado"
                options={options}
                optional
                wide
              />
            </Action>
          ) : null
        }
      >
        {!n.licenses.length && <small>Nenhuma licença vinculada.</small>}
        {n.licenses.map((v) => (
          <div key={v.id} className="if-net-row">
            <b>
              {v.kind} · {v.document}
            </b>
            <p>
              {stamp(v.starts_on)} a {stamp(v.ends_on)}
            </p>
            {v.ends_on < dateKey(new Date(s.serverAt)) && (
              <span className="if-chip" data-tone="red">
                Vencida
              </span>
            )}
            {can && v.file_id && <FileButton id={v.file_id} />}
          </div>
        ))}
      </Panel>
    </>
  );
}
function Connect({ node: n }: { node: NodeDetail }) {
  const s = useScope(),
    [selected, set] = useState<Option & { version: number }>();
  return (
    <Panel title="Conexões" icon={Cable}>
      {s.can("technical") && (
        <Action
          title="Vincular trajeto"
          icon={Cable}
          action="edge"
          params={{
            node_id: n.id,
            version: n.version,
            geometry_version: selected?.version,
          }}
        >
          <Lookup
            view="networks"
            name="target_id"
            label="Equipamento de destino"
            params={{ network: n.network }}
          />
          <Lookup<Option & { version: number }>
            name="feature_id"
            view="routes"
            params={{ network: n.network }}
            label="Trajeto revisado na planta"
            choose={set}
          />
          {n.network !== "power" && (
            <Field
              name="diameter_mm"
              label="Diâmetro conhecido (mm)"
              type="number"
              min={0.001}
              step={0.001}
              optional
            />
          )}
          <Field name="reason" label="Origem da conferência" wide />
        </Action>
      )}
      {!n.edges.length && (
        <small>Use um trajeto marcado na mesma rede do mapa.</small>
      )}
      {n.edges.map((e) => (
        <Link
          key={e.id}
          className="if-row"
          to={s.href(mapPath, {
            id: e.feature_id,
            origem: path(n.network === "power"),
            camada: networkLayer({ kind: "pipe", network: n.network }),
          })}
        >
          <b>
            {e.from} → {e.to}
          </b>
          {e.diameter_mm != null && <small>{e.diameter_mm} mm</small>}
        </Link>
      ))}
    </Panel>
  );
}
function Back({ power }: { power: boolean }) {
  const s = useScope(),
    readings = power && s.filters.estado === "readings";
  const review =
    !power &&
    s.filters.estado === "notices" &&
    s.filters.tipo === "planta" &&
    s.filters.id &&
    s.can("technical");
  return (
    <Link
      className="if-text"
      to={s.href(
        path(power),
        review
          ? {
              estado: "notices",
              tipo: "alerta",
              id: s.filters.id,
              origem: s.filters.origem,
            }
          : { estado: readings ? "readings" : "net" },
      )}
    >
      <ArrowLeft size={16} />
      {review
        ? "Revisão do lote"
        : readings
          ? "Leituras do parque"
          : power
            ? "Rede elétrica"
            : "Água e hidrantes"}
    </Link>
  );
}
export function SourcePage({
  code,
  power = false,
}: {
  code: string;
  power?: boolean;
}) {
  const s = useScope();
  const q = useRead<Page<Source>>(power ? "networks" : "water", {
    source: "plan",
    source_id: code,
    network: power ? "power" : undefined,
    limit: 1,
  });
  return (
    <Resource query={q}>
      {({ rows: [p] }) => {
        if (!p)
          return (
            <>
              <PageHeader title="Planta original" />
              <Empty
                title="Referência indisponível nesta planta"
                action={<Back power={power} />}
              />
            </>
          );
        const Icon = p.historical ? Archive : assetIcon(p.kind);
        return (
          <>
            <PageHeader title={p.label} styleName="if-h-head if-h-detail-head">
              {p.registered ? (
                <Link
                  className="if-btn if-primary"
                  to={s.href(path(power), {
                    estado: "net",
                    tipo: "rede",
                    id: p.registered,
                    origem: s.filters.origem === "mapa" ? "mapa" : undefined,
                  })}
                >
                  Abrir ficha
                  <ArrowRight size={17} />
                </Link>
              ) : p.kind !== "pipe" && s.can("technical") ? (
                <Editor power={power} source={p} />
              ) : null}
            </PageHeader>
            <div className="if-h-crumbs">
              <Back power={power} />
              <span>
                <Icon size={16} />
                {p.historical ? "Símbolo histórico" : kinds[p.kind]}
              </span>
              <small>
                Planta {p.drawing} ·{" "}
                {p.co_located_hydrant
                  ? "Identificado pela comissão"
                  : p.historical
                    ? "Camada hidráulica"
                    : "Conferir em campo"}
              </small>
              <Link className="if-text" to={s.href(mapPath, planTarget(p))}>
                <MapPinned size={16} />
                {s.filters.origem === "mapa" && s.filters.estado !== "notices"
                  ? "Voltar ao mapa"
                  : "Localizar no mapa"}
              </Link>
            </div>
            <div className="if-split if-h-detail">
              <Panel title="Referência da planta" icon={Layers3}>
                <SourceReference source={p} />
                {p.display_support && !p.historical && (
                  <Link
                    className="if-text"
                    to={s.href("energia", {
                      estado: "net",
                      tipo: "planta",
                      fonte: p.display_support,
                    })}
                  >
                    <UtilityPole size={17} />
                    Consultar poste de referência
                    <ArrowRight size={16} />
                  </Link>
                )}
              </Panel>
              <HydroAtlas power={power} source={p} />
            </div>
          </>
        );
      }}
    </Resource>
  );
}
export function NetworkPage({ id }: { id: string }) {
  const s = useScope(),
    query = useRead<NodeDetail & { drawing?: Source["drawing"] }>("networks", {
      id,
    });
  return (
    <Resource query={query}>
      {(n) => {
        const power = n.network === "power",
          can = s.can("technical"),
          Icon = assetIcon(n.kind);
        return (
          <>
            <PageHeader title={n.label} styleName="if-h-head if-h-detail-head">
              {can ? <Editor power={power} node={n} /> : null}
            </PageHeader>
            <div className="if-h-crumbs">
              <Back power={power} />
              <span>
                <Icon size={16} />
                {n.code}
              </span>
              <small>
                <MapPin size={15} />
                {n.sector} · {kinds[n.kind]}
              </small>
              <Link
                className="if-text"
                to={s.href(mapPath, {
                  tipo: "rede",
                  id: n.id,
                  origem: path(power),
                  camada: networkLayer(n.source ?? n),
                })}
              >
                <MapPinned size={17} />
                {s.filters.origem === "mapa"
                  ? "Voltar ao mapa"
                  : "Localizar no mapa"}
              </Link>
            </div>
            <div className="if-split if-h-detail">
              <div className="if-stack">
                <Panel
                  title={networks[n.network]}
                  icon={Icon}
                  aside={<span className="if-h-status">{n.condition}</span>}
                >
                  {n.limited ? (
                    <small>Consulta operacional</small>
                  ) : (
                    <>
                      <div className="if-h-maintenance">
                        <span>
                          <UserRound size={17} />
                          {n.responsible}
                        </span>
                        {n.maintenance_on && (
                          <span>
                            <CalendarClock size={17} />
                            Manutenção · {stamp(n.maintenance_on)}
                          </span>
                        )}
                      </div>
                      {n.specification && <p>{n.specification}</p>}
                      <div className="if-grid-3 if-h-readouts">
                        {n.pump_type && (
                          <div>
                            <small>Bomba</small>
                            <b>{n.pump_type}</b>
                          </div>
                        )}
                        {n.capacity != null && (
                          <div>
                            <small>{power ? "Potência" : "Capacidade"}</small>
                            <b>
                              {number(n.capacity, 4)} {n.capacity_unit}
                            </b>
                          </div>
                        )}
                        {n.flow != null && (
                          <div>
                            <small>Vazão</small>
                            <b>
                              {number(n.flow, 4)} {n.flow_unit}
                            </b>
                          </div>
                        )}
                        {n.pressure != null && (
                          <div>
                            <small>Pressão</small>
                            <b>
                              {number(n.pressure, 3)} {n.pressure_unit}
                            </b>
                          </div>
                        )}
                        {n.depth_m != null && (
                          <div>
                            <small>Profundidade</small>
                            <b>{number(n.depth_m, 3)} m</b>
                          </div>
                        )}
                      </div>
                      {n.source && (
                        <Link
                          className="if-text"
                          to={s.href(path(power), {
                            tipo: "planta",
                            estado: "net",
                            fonte: n.source.code,
                          })}
                        >
                          <Layers3 size={16} />
                          Planta {n.source.drawing} · {n.source.label}
                          <ArrowRight size={15} />
                        </Link>
                      )}
                      {n.source_id && !n.source && (
                        <small className="if-alert">
                          A origem mudou. Confira a planta em campo.
                        </small>
                      )}
                      {n.linked_id && (
                        <Link
                          className="if-text"
                          to={s.href(path(power), {
                            estado: "net",
                            tipo: "rede",
                            id: n.linked_id,
                          })}
                        >
                          Abrir equipamento vinculado
                        </Link>
                      )}
                    </>
                  )}
                </Panel>
                {!n.limited && n.kind === "transformer" && (
                  <MountEditor node={n} />
                )}
                {!n.limited && !power && <HydroDetail node={n} />}
                {["main", "circuit"].includes(n.kind) &&
                  s.can("technical", "coord", "audit") && <Readings node={n} />}
                {!n.limited && <Connect node={n} />}
              </div>
              <div className="if-stack">
                {n.source && <HydroAtlas power={power} source={n.source} />}
                {can && (
                  <Panel title="Fotos e arquivos" icon={FileCheck2}>
                    <EvidenceList
                      compact
                      target={{ node_id: id }}
                      kind={power ? "network" : "hydraulic"}
                    />
                  </Panel>
                )}
                {!n.limited && (
                  <Fold title="Histórico" icon={History} open>
                    {n.events.map((t) => (
                      <div className="if-net-row" key={t.id}>
                        <b>{textLabel(assetEvents, t.kind)}</b>
                        {t.reason !== t.kind && <p>{t.reason}</p>}
                        <small>
                          {stamp(t.at)} · {t.condition}
                        </small>
                      </div>
                    ))}
                  </Fold>
                )}
              </div>
            </div>
          </>
        );
      }}
    </Resource>
  );
}
