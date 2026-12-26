import { useId } from "react";
import {
  Box,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  CirclePause,
  Droplets,
  HardHat,
  Layers3,
  MapPinned,
  MapPinOff,
  Route,
  TriangleAlert,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { useScope } from "../scope";
import {
  type Layer,
  type Located,
  type Stage,
  layers,
  profiles,
  stages,
  stage,
  inLayer,
  networkState,
  type NetworkHighlight,
} from "./model";
import { pct, modes } from "../works/model";
import { icons } from "./icons";
import { Pager } from "../ui";
const profileIcons: Record<string, LucideIcon> = {
  Montagem: Layers3,
  Elétrica: Zap,
  Hidráulica: Droplets,
  Obras: HardHat,
  "Somente base": Box,
};
const stateIcons: Record<Stage, LucideIcon> = {
  running: HardHat,
  waiting: CircleDashed,
  done: CheckCircle2,
  blocked: TriangleAlert,
  cancelled: CirclePause,
};
export function NetworkSwitches({
  enabled,
  toggle,
}: {
  enabled: Layer[];
  toggle: (network: NetworkHighlight) => void;
}) {
  return (
    <div
      className="if-network-switches"
      role="group"
      aria-label="Redes no parque"
    >
      <button
        type="button"
        data-network="electric"
        aria-label="Rede elétrica"
        aria-pressed={networkState(enabled, "electric")}
        title="Rede elétrica"
        onClick={() => toggle("electric")}
      >
        <Zap size={17} aria-hidden="true" /> Elétrica
      </button>
      <button
        type="button"
        data-network="hydraulic"
        aria-label="Rede hidráulica"
        aria-pressed={networkState(enabled, "hydraulic")}
        title="Rede hidráulica"
        onClick={() => toggle("hydraulic")}
      >
        <Droplets size={17} aria-hidden="true" /> Hidráulica
      </button>
    </div>
  );
}
export function LayerChoice({
  profile,
  enabled,
  items,
  change,
  save,
}: {
  profile?: string;
  enabled: Layer[];
  items: Located[];
  change: (name: string) => void;
  save: (layers: Layer[]) => void;
}) {
  const sections: [string, Layer[]][] = [
    ["Operação", ["works", "requests", "teams", "alerts", "resources", "food"]],
    ["Rede elétrica", ["transformers", "poles", "power", "wires", "legacy"]],
    [
      "Rede hidráulica",
      ["water", "hydrants", "wells", "irrigation", "secondary"],
    ],
  ];
  const priority =
    profile === "Hidráulica" ? 2 : profile === "Elétrica" ? 1 : 0;
  if (priority) sections.unshift(...sections.splice(priority, 1));
  return (
    <>
      <div className="if-view-modes">
        {Object.keys(profiles).map((k) => {
          const Icon = profileIcons[k];
          return (
            <button
              key={k}
              aria-pressed={profile === k}
              onClick={() => change(k)}
            >
              <Icon size={16} />
              {k}
            </button>
          );
        })}
      </div>
      {sections.map(([group, options]) => (
        <section key={group} className="if-layer-section">
          <h3>{group}</h3>
          <div className="if-park-choices">
            {options.map((k) => {
              const count = new Set(
                items
                  .filter((m) => inLayer(m, k) && m.technical?.kind !== "route")
                  .map((m) => m.work_id ?? m.request_id ?? m.id),
              ).size;
              const Icon = icons[k],
                active = enabled.includes(k);
              return (
                <button
                  type="button"
                  key={k}
                  aria-pressed={active}
                  onClick={() =>
                    save(
                      active ? enabled.filter((x) => x !== k) : [...enabled, k],
                    )
                  }
                >
                  <Icon size={18} color={layers[k][1]} />
                  <span>
                    {layers[k][0]}
                    {count > 0 && <small> {count}</small>}
                  </span>
                  <i>{active && <Check size={13} strokeWidth={3} />}</i>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
export function Legend({
  enabled,
  items,
  open,
}: {
  enabled: Layer[];
  items: Located[];
  open: () => void;
}) {
  const list = enabled.filter((k) =>
    items.some((m) => inLayer(m, k) && m.anchor),
  );
  if (!list.length) return null;
  return (
    <div className="if-park-foot">
      <button
        aria-label="Editar camadas visíveis"
        className="if-legend"
        onClick={open}
      >
        {list.slice(0, 5).map((k) => {
          const Icon = icons[k];
          return (
            <span key={k}>
              <Icon size={16} color={layers[k][1]} />
              {layers[k][0]}
            </span>
          );
        })}
        {list.length > 5 && <strong>+{list.length - 5}</strong>}
        <ChevronRight size={14} />
      </button>
    </div>
  );
}
type Choice = Stage | "all";
export function WorkList({
  items,
  filter,
  apply,
  select,
  create,
  offset,
  set,
}: {
  offset: number;
  set: (page: number) => void;
  items: Located[];
  filter?: Stage;
  apply: (v?: Stage) => void;
  select: (m: Located) => void;
  create?: () => void;
}) {
  const s = useScope();
  const id = useId(),
    rows = items.filter((x) => !filter || stage(x) === filter);
  const choices: Choice[] = ["all", "running", "waiting", "blocked", "done"];
  if (items.some((m) => stage(m) === "cancelled")) choices.push("cancelled");
  return (
    <>
      <div className="if-view-modes">
        {choices.map((key) => {
          const all = key === "all",
            count = all
              ? items.length
              : items.filter((m) => stage(m) === key).length;
          const Icon = all ? Layers3 : stateIcons[key];
          return (
            (count > 0 || filter === key || all) && (
              <button
                aria-controls={id}
                aria-pressed={key === (filter ?? "all")}
                key={key}
                onClick={() => {
                  apply(all || key === filter ? undefined : key);
                  set(0);
                }}
              >
                <Icon size={16} />
                {all ? "Todas" : stages[key].label} {count}
              </button>
            )
          );
        })}
      </div>
      <div className="if-park-list" id={id}>
        {rows.slice(offset, offset + 12).map((m) => {
          const area = stages[stage(m)],
            Icon = stateIcons[stage(m)];
          return (
            <button
              className="if-row"
              data-park-row={m.id}
              key={m.work_id ?? m.id}
              onClick={() => select(m)}
            >
              <Icon color={area.color} size={19} />
              <div>
                <strong>{m.work_title ?? m.label}</strong>
                <small>{m.place ?? m.sector}</small>
                {m.anchor ? (
                  <small>
                    {area.label}
                    {m.mode && " · " + modes[m.mode]}
                  </small>
                ) : (
                  <small className="if-inline">
                    <MapPinOff size={15} />
                    Sem posição
                  </small>
                )}
              </div>
              <span className="if-list-percent">
                {m.progress == null ? "—" : pct(m.progress)}
              </span>
              <ChevronRight size={16} />
            </button>
          );
        })}
        {rows.length === 0 && <p>Sem obras neste filtro.</p>}
      </div>
      <Pager offset={offset} set={set} limit={12} total={rows.length} />
      <div className="if-actions">
        <Link className="if-btn" to={s.href("obras")}>
          <Route size={17} />
          Carteira de obras
        </Link>
        {create && (
          <button type="button" className="if-primary" onClick={create}>
            <MapPinned size={17} />
            Nova obra
          </button>
        )}
      </div>
    </>
  );
}
