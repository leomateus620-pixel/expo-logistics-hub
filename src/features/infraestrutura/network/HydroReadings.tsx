import { NetworkSelect } from "./HydroControls";
import { useDeferredValue, useState } from "react";
import {
  Activity,
  ArrowRight,
  Cable,
  ChevronRight,
  Clock,
  GitBranch,
  History,
  MapPin,
  PlugZap,
  Plus,
  Unplug,
  X,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { number, stamp, textLabel, type Page } from "../domain";
import { useRead, useScope } from "../scope";
import { Empty, Field, Form, Modal, Pager, Panel, Resource } from "../ui";
import { Lookup } from "../rows";
import { localTime, reasons, type Node, type Reading } from "./model";
import { useNetworkReturn, type NetworkView } from "./HydroView";

type Interval = Reading & {
  sector: string;
  label: string;
  kind: "main" | "circuit";
  previous_at?: string;
};
interface HistoryData extends Page<Interval> {
  summary: { all: number; valid: number; break: number; first: number };
}
const limit = 20;
export function NewReading({ node }: { node?: Node }) {
  const s = useScope(),
    [open, set] = useState(false),
    [selected, select] = useState<Node>();
  const params = {
    network: "power",
    state: "readable",
    sector: s.filters.setor,
  };
  const possible = useRead<Page<Node>>(
    "networks",
    { ...params, limit: 1 },
    open && !node,
  );
  const current = node ?? selected;
  return (
    <Modal
      title="Nova leitura"
      open={open}
      onOpenChange={(v) => {
        set(v);
        if (!v) select(undefined);
      }}
      trigger={
        <button className="if-primary" type="button">
          <Plus size={17} />
          Nova leitura
        </button>
      }
    >
      {open &&
        (!node && !possible.value?.total ? (
          <Resource query={possible}>
            {() => (
              <Empty
                title="Nenhuma entrada ou circuito neste setor"
                action={
                  <Link
                    className="if-btn"
                    to={s.href("energia", { estado: "net" })}
                  >
                    Rede elétrica
                    <ArrowRight size={16} />
                  </Link>
                }
              />
            )}
          </Resource>
        ) : (
          <Form
            action="reading"
            className="if-h-editor"
            submit="Salvar leitura"
            disabled={!current}
            params={{ node_id: current?.id, version: node?.version }}
            prepare={(data) =>
              node ? data : { ...data, version: selected?.version }
            }
            after={() => {
              select(undefined);
              set(false);
            }}
            review="Conferi o aparelho e o registro cumulativo."
          >
            {node ? (
              <div className="if-h-reference if-span">
                <b>{node.label}</b>
                <small>
                  {node.code} · {node.sector}
                </small>
              </div>
            ) : (
              <Lookup<Node>
                label="Entrada ou circuito"
                name="node_id"
                view="networks"
                params={params}
                choose={select}
              />
            )}
            <Field name="device" label="Identificação do aparelho" />
            <Field
              name="at"
              label="Data e hora da leitura"
              type="datetime-local"
              max={localTime(s.serverAt)}
            />
            <Field
              name="kwh"
              label="Leitura (kWh)"
              inputMode="decimal"
              type="number"
              step={0.001}
            />
            <Field
              name="discontinuity"
              label="Interrupção"
              placeholder="Sem interrupção"
              options={{
                replacement: "Troca de aparelho",
                reset: "Reinício",
                gap: "Lacuna",
              }}
              optional
              wide
            />
            <Field name="notes" label="Observações" type="textarea" optional />
          </Form>
        ))}
    </Modal>
  );
}
function IntervalRow({
  item: x,
  view: v,
}: {
  item: Interval;
  view?: NetworkView;
}) {
  const s = useScope(),
    Icon = x.kind === "main" ? PlugZap : Cable;
  const body = (
    <>
      <span className="if-h-symbol">
        <Icon size={19} />
      </span>
      <div>
        <b>
          {x.code} · {x.device}
        </b>
        <small>
          {stamp(x.at)} · {x.sector}
        </small>
      </div>
      <div>
        <small>Cumulativa</small>
        <b>{number(x.kwh, 3)} kWh</b>
      </div>
      <div
        className="if-h-delta"
        data-gap={x.delta == null && x.issue !== "first"}
      >
        <small>
          {x.previous_at ? "Desde " + stamp(x.previous_at) : "Intervalo"}
        </small>
        <b>
          {x.delta == null
            ? textLabel(reasons, x.issue)
            : number(x.delta, 3) + " kWh"}
        </b>
      </div>
      {v && <ChevronRight size={17} />}
      {x.notes && <p>{x.notes}</p>}
    </>
  );
  return v ? (
    <Link
      className="if-h-interval"
      id={"if-h-" + x.id}
      to={s.href("energia", {
        tipo: "rede",
        id: x.node_id,
        estado: "readings",
      })}
      onClick={() => v.returnTo(x.id)}
    >
      {body}
    </Link>
  ) : (
    <article className="if-h-interval">{body}</article>
  );
}
function ReadingSummary({
  summary: d,
  view: v,
}: {
  summary: HistoryData["summary"];
  view: NetworkView;
}) {
  const metrics = [
    { icon: Activity, title: "Leituras", value: d.all, state: undefined },
    {
      icon: History,
      title: "Intervalos válidos",
      value: d.valid,
      state: "valid",
    },
    {
      icon: GitBranch,
      title: "Primeiras leituras",
      value: d.first,
      state: "first",
    },
    { icon: Unplug, title: "Interrupções", value: d.break, state: "break" },
  ];
  return (
    <section className="if-h-read-metrics" aria-label="Histórico do período">
      {metrics.map(({ icon: Icon, title, value, state }) => (
        <button
          key={title}
          type="button"
          aria-pressed={v.state === state}
          onClick={() =>
            v.update({ state: v.state === state ? undefined : state })
          }
        >
          <span>
            <Icon size={18} />
            {title}
          </span>
          <strong>{number(value)}</strong>
          <ArrowRight size={16} />
        </button>
      ))}
    </section>
  );
}
export function Readings({
  node: n,
  view: v,
}: {
  node?: Node;
  view?: NetworkView;
}) {
  const s = useScope(),
    [local, move] = useState(0);
  const offset = v?.offset ?? local;
  const q = useDeferredValue(v?.q.trim());
  const data = useRead<HistoryData>("load_history", {
    ...s.period,
    id: n?.id,
    q: q || undefined,
    kind: v?.kind,
    state: v?.state,
    offset,
    limit,
  });
  useNetworkReturn(v, data.value?.total, limit);
  const filtered = !!(q || v?.kind || v?.state);
  return (
    <>
      {v && data.value && (
        <ReadingSummary summary={data.value.summary} view={v} />
      )}
      <div tabIndex={-1} id={v ? "if-h-results" : undefined}>
        <Panel
          title={n ? "Leituras cumulativas" : "Histórico do parque"}
          icon={Clock}
          className="if-h-history"
          aside={
            n
              ? s.can("technical") && <NewReading node={n} />
              : v && (
                  <div className="if-inline">
                    {filtered && (
                      <button
                        type="button"
                        className="if-text"
                        onClick={() => v.reset()}
                      >
                        <X size={16} />
                        Limpar filtros
                      </button>
                    )}
                    <NetworkSelect
                      icon={MapPin}
                      label="Origem da leitura"
                      value={v.kind}
                      change={(x) => v.update({ kind: x || undefined })}
                      options={{
                        "": "Todas as origens",
                        main: "Entrada principal",
                        circuit: "Circuito do parque",
                      }}
                    />
                  </div>
                )
          }
        >
          <Resource query={data}>
            {(d) => (
              <>
                {!d.rows.length && (
                  <Empty
                    title={
                      filtered
                        ? "Nenhum resultado neste filtro"
                        : "Nenhuma leitura no período"
                    }
                    action={
                      v && !filtered ? (
                        <Link
                          className="if-btn"
                          to={s.href("energia", { estado: "net" })}
                        >
                          <PlugZap size={17} />
                          Rede elétrica
                        </Link>
                      ) : null
                    }
                  />
                )}
                {d.rows.length > 0 && (
                  <div>
                    {d.rows.map((x) => (
                      <IntervalRow key={x.id} item={x} view={v} />
                    ))}
                  </div>
                )}
                <Pager
                  total={d.total}
                  limit={limit}
                  offset={offset}
                  set={v?.page ?? move}
                />
              </>
            )}
          </Resource>
        </Panel>
      </div>
    </>
  );
}
