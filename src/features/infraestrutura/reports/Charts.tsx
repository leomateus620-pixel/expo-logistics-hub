import {
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type CSSProperties,
} from "react";
import {
  ArrowRight,
  ChartNoAxesCombined,
  ChartPie,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  Layers,
  Rows3,
} from "lucide-react";
import { number, services, stamp } from "../domain";
import { useScope } from "../scope";
import {
  activeStates,
  distribution,
  labels,
  times,
  series,
  shortStamp,
  stateText,
  type Board,
  type Kind,
  type Series,
  type Report,
  type Open,
} from "./model";
import { daysBetween, shiftDay, timeline, type Level } from "./series";
import { More, NoData, Panel, Track } from "./Parts";

const channels: Record<Series, Kind> = {
  arrivals: "received",
  visits: "visits",
  completions: "completed",
  peak: "peak_queue",
};
const keys = Object.keys(series) as Series[];
const byService = Object.keys(services) as (keyof typeof services)[];
export function Volumes({ v, go, open }: Board) {
  const [group, set] = useState<"received" | "pending" | "completed">(
    "received",
  );
  const rows = byService
    .map((service) => ({
      service,
      ...distribution(v.distribution, (x) => x.service === service),
    }))
    .filter((t) => t.received || t.completed || t.pending)
    .sort((a, b) => b[group] - a[group]);
  const max = Math.max(1, ...rows.map((x) => x[group]));
  return (
    <Panel
      title="Volume por serviço"
      icon={Layers}
      className="ir-volume"
      action={
        <select
          value={group}
          onChange={(e) => set(e.target.value as typeof group)}
          aria-label="Contar por serviço"
        >
          <option value="received">Recebidos</option>
          <option value="pending">Pendentes</option>
          <option value="completed">Concluídos</option>
        </select>
      }
    >
      {rows.length ? (
        <div className="ir-bars">
          {rows.map((row) => (
            <button
              type="button"
              key={row.service}
              onClick={() => open(group, { service: row.service })}
            >
              <span>{services[row.service]}</span>
              <Track value={row[group]} max={max} />
              <strong>{number(row[group])}</strong>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      ) : (
        <NoData title="Sem pedidos nestes serviços">
          As entradas, conclusões e pendências aparecem aqui quando houver
          registros.
        </NoData>
      )}
      <footer>
        <small>
          {group === "pending"
            ? "Posição no corte"
            : group === "completed"
              ? "Por data de conclusão"
              : "Por data de abertura"}
        </small>
        <More onClick={() => go("atendimento")}>Ver atendimento</More>
      </footer>
    </Panel>
  );
}
const colors = [
  "#889ebd",
  "#253fa2",
  "#4a7cc0",
  "#137f79",
  "#e6a31b",
  "#a85b23",
];
export function Ring({ v, open }: Pick<Board, "v" | "open">) {
  const rows = activeStates
    .map((key, i) => ({ key, n: v.states[key] ?? 0, color: colors[i] }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n);
  let offset = 0;
  const pieces = rows.map((x) => {
    const fraction = (100 * x.n) / v.pending;
    const result = { ...x, fraction, offset };
    offset += fraction;
    return result;
  });
  return (
    <Panel
      title="Pendências"
      icon={ChartPie}
      className="ir-situations"
      action={<More onClick={() => open("pending")}>Ver todas</More>}
    >
      {v.pending ? (
        <div className="ir-ring-row">
          <button
            className="ir-ring"
            type="button"
            onClick={() => open("pending")}
            aria-label={
              "Abrir " +
              number(v.pending) +
              (v.pending === 1 ? " pedido pendente" : " pedidos pendentes")
            }
          >
            <svg viewBox="0 0 120 120" aria-hidden>
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="#e8edf4"
                strokeWidth="11"
              />
              {pieces.map((x) => (
                <circle
                  key={x.key}
                  cx="60"
                  cy="60"
                  r="52"
                  pathLength="100"
                  stroke={x.color}
                  strokeWidth="11"
                  fill="none"
                  strokeDasharray={
                    Math.max(
                      x.fraction * 0.7,
                      x.fraction - (pieces.length > 1 ? 0.7 : 0),
                    ) + " 100"
                  }
                  strokeDashoffset={-x.offset}
                  transform="rotate(-90 60 60)"
                />
              ))}
            </svg>
            <strong>{number(v.pending)}</strong>{" "}
            <small>{v.pending === 1 ? "pedido" : "pedidos"}</small>
          </button>
          <div className="ir-legend">
            {pieces.map((x) => (
              <button
                type="button"
                key={x.key}
                onClick={() => open("pending", { state: x.key })}
              >
                <i style={{ background: x.color }} />
                {stateText(x.key)}
                <strong>{number(x.n)}</strong>
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <NoData title="Sem pedidos pendentes">
          Não há atendimento aberto na data de corte.
        </NoData>
      )}
    </Panel>
  );
}
type Segment = { v: Report; open: Open; at: string };
function DateControl({
  value,
  min,
  max,
  onChange,
  step = 1,
}: {
  value: string;
  min: string;
  max: string;
  step?: number;
  onChange: (d: string) => void;
}) {
  return (
    <div className="ir-day">
      <button
        type="button"
        aria-label="Período anterior"
        disabled={value <= min}
        onClick={() => {
          const next = shiftDay(value, -step);
          onChange(next < min ? min : next);
        }}
      >
        <ChevronLeft size={17} />
      </button>
      <input
        aria-label="Dia de referência"
        type="date"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const d = e.target.value;
          if (d && d >= min && d <= max) onChange(d);
        }}
      />
      <button
        type="button"
        aria-label="Próximo período"
        disabled={value >= max}
        onClick={() => {
          const next = shiftDay(value, step);
          onChange(next > max ? max : next);
        }}
      >
        <ChevronRight size={17} />
      </button>
    </div>
  );
}
function Reading({ x, k, open }: { x: Level; k: Series; open: Open }) {
  return (
    <div className="ir-reading">
      <div>
        <strong>{shortStamp(x.hour)}</strong>
        <small>
          Fila de {x.start} para {x.end}
        </small>
      </div>
      <div>
        {keys.map((key) => (
          <button
            type="button"
            onClick={() => open(channels[key], { hour: x.hour })}
            key={key}
            data-emphasis={k === key}
          >
            <strong>{number(x[key])}</strong>
            <span>{series[key]}</span>
            <ArrowRight size={13} />
          </button>
        ))}
      </div>
    </div>
  );
}
function Picker({
  active,
  change,
}: {
  active: Series;
  change: (s: Series) => void;
}) {
  return (
    <div className="ir-modes" role="group" aria-label="Série do gráfico">
      {keys.map((k) => (
        <button
          type="button"
          aria-pressed={k === active}
          key={k}
          onClick={() => change(k)}
        >
          {series[k]}
        </button>
      ))}
    </div>
  );
}
const narrow = () => window.matchMedia("(max-width: 540px)");
function watchWidth(listener: () => void) {
  const media = narrow();
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
function useNarrow() {
  return useSyncExternalStore(
    watchWidth,
    () => narrow().matches,
    () => false,
  );
}
function HourRange({
  level,
  rows,
  choose,
  label,
}: {
  level: Level;
  rows: (Level | null)[];
  choose: (hour: string) => void;
  label: string;
}) {
  const hour = (n: number) => String(n).padStart(2, "0") + "h";
  const options = [0, 6, 12, 18].map((start) => ({
    start,
    first: rows.find(
      (x) => x && +x.hour.slice(-2) >= start && +x.hour.slice(-2) < start + 6,
    ),
  }));
  return (
    <select
      aria-label={label}
      className="ir-hours"
      value={Math.floor(Number(level.hour.slice(-2)) / 6) * 6}
      onChange={(e) => {
        const choice = options.find((x) => x.start === Number(e.target.value));
        if (choice?.first) choose(choice.first.hour);
      }}
    >
      {options.map((x) => (
        <option value={x.start} key={x.start} disabled={!x.first}>
          {hour(x.start)} a {hour(x.start + 5)}
        </option>
      ))}
    </select>
  );
}
// Keep a single tab stop across the grid. The arrow keys change the reading.
function move(event: KeyboardEvent<HTMLDivElement>) {
  const hour =
    event.target instanceof HTMLElement ? event.target.dataset.hour : undefined;
  if (!hour) return;
  const dx =
    event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
  const dy = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
  if (!dx && !dy) return;
  event.preventDefault();
  const to =
    shiftDay(hour.slice(0, 10), dy) +
    "T" +
    String(Number(hour.slice(-2)) + dx).padStart(2, "0");
  const button = event.currentTarget.querySelector<HTMLButtonElement>(
    'button[data-hour="' + to + '"]',
  );
  if (button) {
    button.focus();
    button.click();
  }
}
function Vertical({
  rows,
  selected,
  select,
  kind,
}: {
  rows: (Level | null)[];
  selected?: string;
  select: (v: string) => void;
  kind: Series;
}) {
  const max = Math.max(1, ...rows.map((x) => x?.[kind] ?? 0));
  return (
    <div
      className="ir-plot"
      role="group"
      onKeyDown={move}
      aria-label={series[kind] + " por hora. Navegue com as setas."}
    >
      {rows.map((x, i) =>
        x ? (
          <button
            type="button"
            key={x.hour}
            tabIndex={x.hour === selected ? 0 : -1}
            data-hour={x.hour}
            title={
              shortStamp(x.hour) +
              " · " +
              x[kind] +
              " " +
              series[kind].toLowerCase()
            }
            aria-label={
              shortStamp(x.hour) + " · " + series[kind] + " " + x[kind]
            }
            aria-pressed={x.hour === selected}
            onClick={() => select(x.hour)}
            style={{ "--ir-ratio": x[kind] / max } as CSSProperties}
          >
            <i>
              <b>{x[kind] > 0 ? number(x[kind]) : null}</b>
            </i>
            <span>{x.hour.slice(-2)}h</span>
          </button>
        ) : (
          <span key={i} aria-hidden />
        ),
      )}
    </div>
  );
}
export function Curve({ v, open, at }: Segment) {
  const s = useScope(),
    t = timeline(v, s.period, at);
  const [state, change] = useState<{ d: string; h?: string }>();
  const [kind, setKind] = useState<Series>("arrivals");
  const busiest = v.hours.reduce<Report["hours"][number] | undefined>(
    (m, x) => (!m || x[kind] > m[kind] ? x : m),
    undefined,
  );
  const ref = state?.d || busiest?.hour.slice(0, 10) || t.latest;
  const rows = t.window(ref, 1)[0];
  const selected =
    rows.find((x) => x?.hour === state?.h) ||
    rows.reduce<Level | null>(
      (best, x) => (x && (!best || x[kind] > best[kind]) ? x : best),
      null,
    );
  const first = Number(selected?.hour.slice(-2) ?? 0) < 12;
  const narrow = useNarrow(),
    size = narrow ? 6 : 12;
  const start = Math.floor(Number(selected?.hour.slice(-2) ?? 0) / size) * size;
  const visible = rows.slice(start, start + size);
  const alternate = rows.slice(first ? 12 : 0, first ? 24 : 12).find((x) => x);
  return (
    <Panel
      icon={ChartNoAxesCombined}
      title="Curva de atendimento"
      className="ir-curve"
      action={
        <DateControl
          min={t.earliest}
          max={t.latest}
          value={ref}
          onChange={(d) => change({ d })}
        />
      }
    >
      {!selected || (!v.hours.length && !v.initial_queue) ? (
        <NoData title="Sem movimento no período">
          A curva considera os horários de abertura, de chegada e de conclusão.
        </NoData>
      ) : (
        <>
          <div className="ir-chart-tools">
            <Picker
              active={kind}
              change={(k) => {
                setKind(k);
                change(undefined);
              }}
            />
            {narrow ? (
              <HourRange
                level={selected}
                rows={rows}
                label="Horas da curva"
                choose={(h) => change({ d: ref, h })}
              />
            ) : (
              <button
                className="ir-alternate"
                type="button"
                disabled={!alternate}
                onClick={() =>
                  alternate && change({ d: ref, h: alternate.hour })
                }
              >
                {!first && <ChevronLeft size={15} />}
                {first ? "12h a 23h" : "00h a 11h"}
                {first && <ChevronRight size={15} />}
              </button>
            )}
          </div>
          <Vertical
            rows={visible}
            selected={selected?.hour}
            select={(h) => change({ d: ref, h })}
            kind={kind}
          />
          <Reading x={selected} k={kind} open={open} />
        </>
      )}
    </Panel>
  );
}
export function Heatmap({ v, open, at }: Segment) {
  const s = useScope(),
    t = timeline(v, s.period, at);
  const [end, update] = useState<string>(),
    [kind, set] = useState<Series>("arrivals"),
    [hour, inspect] = useState<string>();
  const until = end ?? t.latest;
  const count = Math.max(1, Math.min(7, 1 + daysBetween(t.earliest, until)));
  const start = shiftDay(until, 1 - count),
    cells = t.window(start, count);
  const top = cells
    .flat()
    .reduce<Level | null>(
      (m, x) => (x && (!m || x[kind] > m[kind]) ? x : m),
      null,
    );
  const chosen = cells.flat().find((x) => x?.hour === hour) ?? top;
  const max = top?.[kind] ?? 0;
  const narrow = useNarrow(),
    size = narrow ? 6 : 12;
  const palette = [
    "#edf1f7",
    "#cfdbf9",
    "#92abe8",
    "#4c70c3",
    "#233fa4",
    "#14296e",
  ];
  const id = (x: Level) =>
    shortStamp(x.hour) + " · " + series[kind] + " " + x[kind];
  return (
    <Panel
      title="Mapa de calor"
      icon={Grid2x2}
      action={
        <DateControl
          min={t.earliest}
          max={t.latest}
          step={7}
          value={until}
          onChange={update}
        />
      }
    >
      <div className="ir-chart-tools">
        <Picker
          active={kind}
          change={(k) => {
            set(k);
            inspect(undefined);
          }}
        />
        <small className="ir-scale">
          0
          {palette.map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
          {max}
        </small>
      </div>
      {chosen && (v.hours.length > 0 || v.initial_queue) ? (
        <>
          {narrow && (
            <HourRange
              level={chosen}
              rows={cells.flat()}
              label="Horas do mapa de calor"
              choose={inspect}
            />
          )}
          <div
            className="ir-heat"
            role="group"
            onKeyDown={move}
            aria-label={series[kind] + " por dia e hora. Navegue com as setas."}
          >
            {(narrow
              ? [Math.floor(+chosen.hour.slice(-2) / 6) * 6]
              : [0, 12]
            ).map((startHour) => (
              <div key={startHour}>
                <div className="ir-heat-row">
                  <span />
                  {Array.from({ length: size }, (_, i) => (
                    <small key={i}>
                      {String(i + startHour).padStart(2, "0")}
                    </small>
                  ))}
                </div>
                {cells.map((day, j) => (
                  <div key={j} className="ir-heat-row">
                    <span>{stamp(shiftDay(start, j)).slice(0, 5)}</span>
                    {day.slice(startHour, startHour + size).map((x, i) => {
                      if (!x) return <i key={i} aria-hidden />;
                      const index =
                        x[kind] && max ? Math.ceil((x[kind] / max) * 5) : 0;
                      return (
                        <button
                          type="button"
                          key={x.hour}
                          tabIndex={x.hour === chosen.hour ? 0 : -1}
                          data-hour={x.hour}
                          aria-pressed={x.hour === chosen.hour}
                          aria-label={id(x)}
                          title={id(x)}
                          onClick={() => inspect(x.hour)}
                          style={{
                            background: palette[index],
                            color: index > 2 ? "white" : "#122750",
                          }}
                        >
                          {x[kind] || "·"}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <Reading x={chosen} k={kind} open={open} />
        </>
      ) : (
        <NoData title="Sem movimento por hora" />
      )}
      <small>
        O ponto indica zero. Horas fora do intervalo ficam vazias. O pico é a
        maior fila simultânea.
      </small>
    </Panel>
  );
}
export function Timing({ v, open }: Pick<Board, "v" | "open">) {
  return (
    <Panel title="Tempos de atendimento" icon={Rows3}>
      <div className="ir-data-table">
        <table>
          <caption>
            Distribuição em minutos. P90 é o tempo que abrange 90% dos
            registros.
          </caption>
          <thead>
            <tr>
              <th>Etapa</th>
              <th>Amostra</th>
              <th>Média</th>
              <th>Mediana</th>
              <th>P90</th>
            </tr>
          </thead>
          <tbody>
            {times.map((key) => {
              const m = v[key];
              return (
                <tr key={key}>
                  <th scope="row">
                    <button type="button" onClick={() => open(key)}>
                      {labels[key]}
                      <ChevronRight size={15} />
                    </button>
                  </th>
                  <td>{m.n}</td>
                  {m.n ? (
                    [m.mean, m.median, m.p90].map((x, i) => (
                      <td key={i}>
                        {x === null
                          ? "—"
                          : x > 0 && x < 0.6
                            ? "< 0,01"
                            : number(x / 60)}
                      </td>
                    ))
                  ) : (
                    <td colSpan={3}>Sem medição</td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
