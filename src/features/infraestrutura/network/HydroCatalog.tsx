import { NetworkSelect } from "./HydroControls";
import { useDeferredValue, useId } from "react";
import {
  Archive,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Layers3,
  ListFilter,
  MapPin,
  MapPinned,
  Search,
  UtilityPole,
  Waypoints,
  Waves,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { mapPath, number, stamp, dateKey, type Page } from "../domain";
import { coLocatedHydrant, shortLot, poleName } from "../map/atlas";
import { useRead, useScope } from "../scope";
import { Empty, Pager, Resource } from "../ui";
import {
  electric,
  hydraulic,
  sanitary,
  kinds,
  networks,
  mounts,
  originalModes,
  type Node,
  type Source,
} from "./model";
import { HydroAtlas } from "./HydroAtlas";
import {
  networkPath,
  networkLayer,
  planTarget,
  assetIcon,
  useNetworkReturn,
  waterNetworks,
  type NetworkView,
} from "./HydroView";

type Equipment = Node & {
  due_on?: string;
  license_due?: string;
  drawing?: Source["drawing"];
};
interface Summary {
  all: number;
  tested: number;
  due: number;
  overdue: number;
  review: number;
  readable: number;
}
type EquipmentList = Page<Equipment> & { summary: Summary };
type Metric = {
  title: string;
  note: string;
  state?: string;
  value: number;
  icon: LucideIcon;
  warn?: boolean;
};
const limit = 12;

function Metrics({
  data,
  view: v,
  power,
}: {
  data: Summary;
  view: NetworkView;
  power: boolean;
}) {
  const s = useScope();
  const missing = data.all - data.tested;
  const rows: Metric[] = [
    {
      title: "Equipamentos",
      icon: Wrench,
      value: data.all,
      note:
        s.filters.de || s.filters.ate
          ? "Com atividade no período"
          : s.filters.setor
            ? "No setor selecionado"
            : "Cadastrados na edição",
    },
    power
      ? {
          title: "Montagens a conferir",
          icon: UtilityPole,
          value: data.review,
          note: "Transformadores cadastrados",
          state: "review",
          warn: !!data.review,
        }
      : {
          title: "Com ensaio",
          icon: ClipboardCheck,
          value: data.tested,
          note: !data.all
            ? "Aguardando cadastros"
            : missing
              ? number(missing) + " sem ensaio"
              : "Todos com ensaio",
          state: "tested",
        },
    {
      title: power ? "Manutenções" : "Vencimentos",
      icon: CalendarClock,
      value: data.due,
      note: data.overdue
        ? number(data.overdue) + " em atraso · até 30 dias"
        : "Até os próximos 30 dias",
      state: "due",
      warn: !!data.due,
    },
  ];
  return (
    <section
      className="if-h-stats"
      aria-label={
        power
          ? "Equipamentos da rede elétrica"
          : "Equipamentos da rede hidráulica"
      }
    >
      {rows.map(({ icon: Icon, title, value, note, state, warn }) => {
        const active =
          !v.plan && v.state === state && !v.q && !v.kind && !v.network;
        return (
          <button
            type="button"
            key={title}
            data-alert={warn}
            aria-pressed={active}
            onClick={() =>
              v.reset(false, { state: active ? undefined : state })
            }
          >
            <span className="if-h-symbol">
              <Icon size={21} />
            </span>
            <span>
              <b>{title}</b>
              <small>{note}</small>
            </span>
            <strong>{number(value)}</strong>
            <ChevronRight size={17} />
          </button>
        );
      })}
    </section>
  );
}
export function SourceReference({ source: p }: { source: Source }) {
  const hydrant = p.co_located_hydrant ?? coLocatedHydrant(p.code);
  const legacySource =
    p.historical ??
    (p.drawing === "A3" && p.kind === "transformer" && !hydrant);
  return (
    <div className="if-span if-h-reference">
      <div>
        <b>{legacySource ? "Símbolo de origem · " + p.code : p.label}</b>
        <small>
          {p.drawing} · {p.code} ·{" "}
          {legacySource ? "Camada hidráulica" : networks[p.network]}
        </small>
      </div>
      <dl>
        <div>
          <dt>Planta</dt>
          <dd>{p.source_version}</dd>
        </div>
        <div>
          <dt>Posição XZ</dt>
          <dd>
            {number(p.x, 5)} · {number(p.z, 5)}
          </dd>
        </div>
        {hydrant && (
          <div>
            <dt>Identificação</dt>
            <dd>
              Transformador confirmado pela comissão · hidrante{" "}
              {hydrant.split("-")[1]} no mesmo local
            </dd>
          </div>
        )}
        {p.drawing === "A3" && !hydrant && p.mount_reviewed && (
          <div className="if-span">
            <dt>Identificação</dt>
            <dd>
              Montagem conferida em campo · símbolo de caixa d’água na planta A3
            </dd>
          </div>
        )}
        {p.lot_ref && (
          <div>
            <dt>Local</dt>
            <dd>{shortLot(p.lot_ref)}</dd>
          </div>
        )}
        {!legacySource && !hydrant && p.original_mode && (
          <div>
            <dt>Origem</dt>
            <dd>{originalModes[p.original_mode]}</dd>
          </div>
        )}
        {p.mount_reviewed && p.display_support && (
          <div>
            <dt>Poste conferido</dt>
            <dd>{poleName(p.display_support)}</dd>
          </div>
        )}
        {p.end_x != null && (
          <>
            <div>
              <dt>Destino XZ</dt>
              <dd>
                {number(p.end_x, 5)} · {number(p.end_z, 5)}
              </dd>
            </div>
            <div>
              <dt>Diâmetro</dt>
              <dd>
                {p.diameter_mm == null
                  ? "Sem anotação"
                  : number(p.diameter_mm) + " mm"}
              </dd>
            </div>
            {p.source_node && p.target_node && (
              <div className="if-span">
                <dt>Conexão</dt>
                <dd>
                  {p.source_node} → {p.target_node}
                </dd>
              </div>
            )}
          </>
        )}
        {p.cad_layer && (
          <div className="if-span">
            <dt>Camada de origem</dt>
            <dd>{p.cad_layer}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
function ReferenceInfo({ item: p }: { item: Source }) {
  if (p.co_located_hydrant && !p.registered)
    return <span className="if-h-status">Identificado pela comissão</span>;
  if (p.historical)
    return <span className="if-h-status">Origem cartográfica</span>;
  if (p.kind === "pipe")
    return (
      <span className="if-h-status">
        {p.diameter_mm == null
          ? "Sem diâmetro anotado"
          : "Ø " + number(p.diameter_mm) + " mm"}
      </span>
    );
  if (p.registered)
    return (
      <span className="if-h-status" data-tone="ok">
        <Check size={15} />
        Com ficha
      </span>
    );
  return <span className="if-h-status">Referência · {p.drawing}</span>;
}
function EquipmentInfo({ item: n }: { item: Equipment }) {
  const s = useScope(),
    today = dateKey(new Date(s.serverAt));
  return (
    <div className="if-h-condition">
      <span className="if-h-status">{n.condition}</span>
      {n.due_on && (
        <small data-overdue={n.due_on < today}>
          <CalendarClock size={14} />
          {n.maintenance_on === n.due_on ? "Manutenção" : "Licença"} ·{" "}
          {stamp(n.due_on)}
        </small>
      )}
      {n.kind === "transformer" && (
        <small>{mounts[n.mount ?? "unconfirmed"]}</small>
      )}
      {n.network !== "power" && !n.due_on && (
        <small>
          {n.last_test ? "Ensaio · " + stamp(n.last_test) : "Sem ensaio"}
        </small>
      )}
    </div>
  );
}
function EquipmentRow({
  view: v,
  item,
}: {
  view: NetworkView;
  item: Equipment | Source;
}) {
  const s = useScope(),
    power = item.network === "power",
    path = networkPath(power);
  const src = "source_version" in item ? item : undefined;
  const registered = src ? src.registered : item.id;
  const title =
    src?.kind === "connection" ? src.label + " · " + src.code : item.label;
  const Icon = src?.historical ? Archive : assetIcon(item.kind);
  const active = v.expanded === item.id;
  const id = useId();
  const reference = s.href(path, {
    tipo: "planta",
    estado: "net",
    fonte: src?.code,
  });
  const href = registered
    ? s.href(path, { tipo: "rede", id: registered, estado: "net" })
    : reference;
  const map = s.href(
    mapPath,
    src && (!registered || src.historical)
      ? planTarget(src)
      : {
          tipo: "rede",
          id: registered,
          origem: path,
          camada: networkLayer(item),
        },
  );
  const restore = () => v.returnTo(item.id);
  const toggle = () =>
    v.update({ expanded: active ? undefined : item.id, offset: v.offset });
  return (
    <article
      className="if-h-card"
      data-open={active}
      onKeyDown={(e) => {
        if (e.key === "Escape" && active) {
          e.preventDefault();
          toggle();
          document.getElementById(id + "-toggle")?.focus();
        }
      }}
    >
      <header>
        <span className="if-h-symbol">
          <Icon size={21} />
        </span>
        <div>
          <h3 id={id + "-label"}>{title}</h3>
          <small>
            {"sector" in item ? (
              <>
                <MapPin size={14} />
                {item.sector}
              </>
            ) : src?.lot_ref ? (
              shortLot(src.lot_ref)
            ) : src?.historical ? (
              "A3"
            ) : (
              networks[item.network]
            )}{" "}
            · {src?.historical ? "Camada hidráulica" : kinds[item.kind]}
          </small>
        </div>
      </header>
      {"source_version" in item ? (
        <ReferenceInfo item={item} />
      ) : (
        <EquipmentInfo item={item} />
      )}
      <footer>
        <button
          type="button"
          id={id + "-toggle"}
          aria-expanded={active}
          aria-controls={id}
          aria-describedby={id + "-label"}
          onClick={toggle}
        >
          <FileText size={16} />
          Detalhes
          <ChevronDown size={15} />
        </button>
        <Link
          className="if-btn"
          to={map}
          onClick={restore}
          aria-label={"Mapa · " + title}
        >
          <MapPinned size={17} />
          <span>Mapa</span>
        </Link>
        <Link
          className="if-btn"
          id={"if-h-" + item.id}
          aria-describedby={id + "-label"}
          to={href}
          onClick={restore}
        >
          {registered ? "Abrir ficha" : "Ver origem"}
          <ArrowRight size={16} />
        </Link>
      </footer>
      <div className="if-h-expand" id={id} hidden={!active}>
        {active &&
          ("source_version" in item ? (
            <>
              <SourceReference source={item} />
              {item.registered && (
                <Link className="if-text" to={reference} onClick={restore}>
                  <Layers3 size={16} />
                  Abrir origem
                </Link>
              )}
            </>
          ) : (
            <>
              <dl>
                <div>
                  <dt>Identificação</dt>
                  <dd>{item.code}</dd>
                </div>
                <div>
                  <dt>Rede</dt>
                  <dd>{networks[item.network]}</dd>
                </div>
                <div>
                  <dt>Manutenção</dt>
                  <dd>
                    {item.maintenance_on
                      ? stamp(item.maintenance_on)
                      : "Sem data"}
                  </dd>
                </div>
                {!power && (
                  <>
                    <div>
                      <dt>Último ensaio</dt>
                      <dd>
                        {item.last_test ? stamp(item.last_test) : "Sem ensaio"}
                      </dd>
                    </div>
                    <div>
                      <dt>Licença ou outorga</dt>
                      <dd>
                        {item.license_due
                          ? stamp(item.license_due)
                          : "Sem vigência registrada"}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
              {item.source_id && (
                <Link
                  className="if-text"
                  onClick={restore}
                  to={s.href(path, {
                    tipo: "planta",
                    estado: "net",
                    fonte: item.source_id,
                  })}
                >
                  <Layers3 size={16} />
                  Origem · {item.source_id}
                </Link>
              )}
            </>
          ))}
      </div>
    </article>
  );
}
function Filters({ view: v, power }: { view: NetworkView; power: boolean }) {
  const options: Record<string, string> = power
    ? v.plan
      ? { pole: "Poste", transformer: "Transformador" }
      : electric
    : v.network === "sewage"
      ? sanitary
      : v.plan
        ? { ...hydraulic, pipe: "Trecho" }
        : { ...hydraulic, ...sanitary };
  const states: Record<string, string> = v.plan
    ? { registered: "Com ficha", pending: "Sem ficha" }
    : power
      ? {
          review: "Montagem a conferir",
          readable: "Entrada ou circuito",
          due: "Manutenção em até 30 dias",
        }
      : {
          tested: "Com ensaio",
          untested: "Sem ensaio",
          due: "Vencidos ou em até 30 dias",
        };
  return (
    <div className="if-h-controls">
      <div className="if-h-origin" role="group" aria-label="Origem da lista">
        <button
          type="button"
          aria-pressed={!v.plan}
          onClick={() => v.reset(false)}
        >
          <Wrench size={17} />
          Cadastros
        </button>
        <button
          type="button"
          aria-pressed={v.plan && !v.historical}
          onClick={() => v.reset(true)}
        >
          <Layers3 size={17} />
          Planta original
        </button>
        {power && (
          <button
            type="button"
            aria-pressed={!!v.historical}
            onClick={() => v.reset(true, { historical: true })}
          >
            <Archive size={17} /> Referências antigas
          </button>
        )}
      </div>
      <div className="if-h-selects">
        {!power && (
          <NetworkSelect
            icon={Waves}
            label="Rede"
            value={v.network}
            options={{
              "": "Todas as redes",
              ...(v.plan
                ? { distribution: "Abastecimento", hydrant_supply: "Hidrantes" }
                : waterNetworks),
            }}
            change={(x) =>
              v.update({
                network: (x as Node["network"]) || undefined,
                kind: undefined,
              })
            }
          />
        )}
        <NetworkSelect
          icon={Waypoints}
          label="Tipo de equipamento"
          value={v.kind}
          options={
            v.historical
              ? { "": "Símbolos históricos" }
              : { "": "Todos os tipos", ...options }
          }
          change={(x) => v.update({ kind: x || undefined })}
        />
        <NetworkSelect
          icon={ListFilter}
          label="Situação"
          value={v.state}
          options={{ "": "Todas as situações", ...states }}
          change={(x) => v.update({ state: x || undefined })}
        />
      </div>
    </div>
  );
}
export function Catalog({
  view: v,
  power = false,
}: {
  view: NetworkView;
  power?: boolean;
}) {
  const s = useScope();
  const q = useDeferredValue(v.q.trim()),
    network = power ? "power" : v.network;
  const area = power ? "networks" : "water";
  const all = {
    ...s.period,
    network: power ? "power" : undefined,
    offset: 0,
    limit,
  };
  const summary = useRead<EquipmentList>(area, all);
  const filtered = !!(q || v.kind || v.state || v.network || v.drawing);
  const result = useRead<Page<Equipment | Source>>(area, {
    ...(v.plan
      ? { source: "plan", drawing: v.drawing, historical: v.historical }
      : s.period),
    q: q || undefined,
    network,
    kind: v.kind,
    state: v.state,
    offset: v.offset,
    limit,
  });
  useNetworkReturn(v, result.value?.total, limit);
  const clear = () => v.reset(v.plan, { historical: v.historical });
  return (
    <>
      <div className="if-h-overview">
        <HydroAtlas power={power} view={v} />
        <Resource query={summary}>
          {(d) => <Metrics power={power} data={d.summary} view={v} />}
        </Resource>
      </div>
      <Filters view={v} power={power} />
      <div className="if-h-results if-stack">
        <header className="if-section">
          <h2 id="if-h-results" tabIndex={-1} aria-live="polite">
            {v.historical
              ? "Referências antigas · A3"
              : v.plan
                ? "Referências" + (v.drawing ? " · " + v.drawing : "")
                : "Fichas técnicas"}
            {result.value && <b>{number(result.value.total)}</b>}
          </h2>
          {filtered ? (
            <button className="if-text" type="button" onClick={clear}>
              <X size={15} />
              Limpar filtros
            </button>
          ) : v.historical ? (
            <small>Origem · camada hidráulica</small>
          ) : power ? (
            <button
              className="if-text"
              type="button"
              onClick={() => v.reset(true, { kind: "transformer" })}
            >
              <UtilityPole size={17} />
              Conferir transformadores
            </button>
          ) : v.plan ? (
            <small>Parque inteiro · conferir em campo</small>
          ) : null}
        </header>
        <Resource query={result}>
          {(data) =>
            data.rows.length ? (
              <div className="if-stack">
                <div className="if-h-cards">
                  {data.rows.map((item) => (
                    <EquipmentRow key={item.id} item={item} view={v} />
                  ))}
                </div>
                <Pager
                  limit={limit}
                  total={data.total}
                  offset={v.offset}
                  set={v.page}
                />
              </div>
            ) : (
              <Empty
                title={
                  filtered
                    ? "Nenhum resultado neste filtro"
                    : v.plan
                      ? "Sem referências nesta versão"
                      : "Sem equipamentos cadastrados"
                }
                action={
                  !v.plan ? (
                    <button
                      type="button"
                      onClick={() => v.reset(true, { q: v.q })}
                    >
                      <Search size={17} />
                      Consultar planta
                    </button>
                  ) : !filtered ? (
                    <button type="button" onClick={() => v.reset()}>
                      <Wrench size={17} />
                      Ver cadastros
                    </button>
                  ) : undefined
                }
              />
            )
          }
        </Resource>
      </div>
    </>
  );
}
