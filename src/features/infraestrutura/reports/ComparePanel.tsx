import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarRange,
  Download,
  GitCompareArrows,
  ArrowRight,
} from "lucide-react";
import { read } from "../api";
import { identity, useRead, useScope, volatile } from "../scope";
import { Empty, Resource } from "../ui";
import { type Scope, stamp } from "../domain";
import { type HistoryList } from "./historyFile";
import { Panel, Track } from "./Parts";
import { periodLabel, type Report } from "./model";
import {
  contrast,
  format,
  windows,
  type Reference,
  type Choice,
  type Windows,
} from "./compare";

export type CompareRequest = { source: Reference; periods: Windows };
type Props = { onExport: (data: CompareRequest) => void };
function Body({ source, periods, onExport }: CompareRequest & Props) {
  const s = useScope();
  const active = useRead<Report>("report", { ...periods.a, comparison: true });
  const archive = source.type === "history";
  const key = [
    ...identity(s),
    "comparison",
    source.scope.id,
    source.edition,
    source.type,
  ];
  const ref = useQuery({
    ...volatile,
    queryKey: [...key, periods.b],
    queryFn: async ({ signal }) =>
      archive
        ? await read<HistoryList>(
            s.id,
            "history",
            { ...periods.b, edition: source.edition, limit: 1 },
            signal,
          )
        : await read<Report>(
            source.scope.id,
            "report",
            { ...periods.b, comparison: true },
            signal,
          ),
  });
  const pulse = useQuery({
    ...volatile,
    queryKey: [...key, "revision"],
    enabled: !archive,
    queryFn: ({ signal }) =>
      read<string[]>(source.scope.id, "revision", {}, signal),
    refetchInterval: s.online ? 3000 : false,
  });
  const changed = !!pulse.data && pulse.data.revision !== ref.data?.revision;
  if (
    !archive &&
    pulse.data &&
    source.scope.rights.some((r) => !pulse.data.data.includes(r))
  )
    return (
      <Empty
        title="O acesso à edição de referência mudou"
        action={
          <button type="button" onClick={s.refresh}>
            Conferir permissões
          </button>
        }
      />
    );
  const blocked = !!ref.error || !!pulse.error || changed;
  if (changed && !ref.isPending)
    return (
      <Empty
        title="A edição de referência mudou"
        action={
          <button type="button" onClick={() => ref.refetch()}>
            Atualizar comparação
          </button>
        }
      />
    );
  return (
    <Resource query={active}>
      {(a) => (
        <Resource
          query={{
            error: ref.error || pulse.error,
            value: blocked ? undefined : ref.data?.data,
            isPending: ref.isPending,
            refetch: () => {
              void ref.refetch();
              if (!archive) void pulse.refetch();
            },
          }}
        >
          {(b) => {
            const c = contrast(a, b, periods, s.edition, source.edition);
            return (
              <Panel
                title="Comparação por indicador"
                icon={GitCompareArrows}
                action={
                  !!c.rows.length && (
                    <button
                      type="button"
                      className="if-primary"
                      onClick={() => onExport({ source, periods })}
                      disabled={s.stale || !!active.error}
                    >
                      <Download size={16} />
                      Exportar comparação
                    </button>
                  )
                }
              >
                <div className="ir-compare-head">
                  <div>
                    <b>Edição {s.edition}</b>
                    <span>{periodLabel(periods.a)}</span>
                  </div>
                  <div>
                    <b>
                      {c.reference} · {source.edition}
                    </b>
                    <span>{periodLabel(periods.b)}</span>
                  </div>
                </div>
                {c.notes.slice(3).map((message, i) => (
                  <small key={i}>{message}</small>
                ))}
                {c.rows.length ? (
                  <div className="ir-comparison">
                    <div aria-hidden>
                      <span>Indicador</span>
                      <span>{s.edition}</span>
                      <span>{source.edition}</span>
                      <span>Diferença</span>
                    </div>
                    {c.rows.map((r) => {
                      const max = Math.max(0, r.a ?? 0, r.b ?? 0);
                      const bar = (v: number | null, muted = false) =>
                        v != null && v >= 0 && max > 0 ? (
                          <Track value={v} max={max} muted={muted} />
                        ) : null;
                      return (
                        <div key={r.key}>
                          <strong>
                            {r.name}
                            {r.hint && <small>{r.hint}</small>}
                          </strong>
                          <span>
                            <small>{s.edition}</small>
                            {format(r.a, r.unit)}
                            {bar(r.a)}
                          </span>
                          <span>
                            <small>{source.edition}</small>
                            {format(r.b, r.unit)}
                            {bar(r.b, true)}
                          </span>
                          <span>
                            <small>Diferença</small>
                            {format(r.diff, r.unit === "%" ? "p.p." : r.unit)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <Empty title="Sem cobertura para o período">
                    Revise as datas da referência ou escolha outra edição.
                  </Empty>
                )}
                <small>
                  Diferença entre {s.edition} e {source.edition} na mesma
                  unidade. Variações de avanço são em pontos percentuais.
                </small>
              </Panel>
            );
          }}
        </Resource>
      )}
    </Resource>
  );
}
function Setup({ source, onExport }: { source: Reference } & Props) {
  const s = useScope(),
    archive = source.type === "history";
  const left = s.opens_on ?? "",
    right = archive ? "" : (source.scope.opens_on ?? "");
  const [choice, change] = useState<Choice>({
    mode: "civil",
    left,
    right,
    start: "-2",
    end: "0",
    from: "",
    to: "",
  });
  const update = (k: keyof Choice, value: string) =>
    change({ ...choice, [k]: value });
  const [applied, apply] = useState(choice);
  const window = windows(choice, s.period),
    active = windows(applied, s.period);
  const dirty = JSON.stringify(choice) !== JSON.stringify(applied);
  const day = (
    k: "left" | "right" | "from" | "to",
    caption: string,
    locked = false,
  ) => (
    <label>
      {caption}
      <input
        name={k}
        type="date"
        value={choice[k]}
        readOnly={locked}
        min="2000-01-01"
        max="2200-12-31"
        onChange={(e) => update(k, e.target.value)}
      />
    </label>
  );
  if (archive && s.filters.setor)
    return (
      <Empty
        title="Histórico sem vínculo de setor"
        action={
          <button type="button" onClick={() => s.update({ setor: undefined })}>
            Remover setor
          </button>
        }
      >
        Os lotes importados podem cobrir vários setores. Escolha uma comparação
        sem esse filtro.
      </Empty>
    );
  return (
    <>
      <form
        className="ir-compare-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (window) apply(choice);
        }}
      >
        <div className="ir-choice">
          <div
            role="group"
            className="ir-modes"
            aria-label="Referência de tempo"
          >
            <button
              type="button"
              aria-pressed={choice.mode === "civil"}
              onClick={() => update("mode", "civil")}
            >
              Datas civis
            </button>
            <button
              type="button"
              aria-pressed={choice.mode === "relative"}
              onClick={() => update("mode", "relative")}
            >
              Dias da abertura
            </button>
          </div>
          {choice.mode === "civil" ? (
            <small>
              O período de {s.edition} segue os filtros da página. Escolha as
              datas de {source.edition} ou deixe ambas vazias para consultar a
              edição inteira.
            </small>
          ) : (
            <small>
              D0 é a abertura. D−2 a D0 inclui os dois dias anteriores e o dia
              de abertura, nas duas edições. Este recorte substitui as datas dos
              filtros só na comparação.
            </small>
          )}
        </div>
        {choice.mode === "civil" ? (
          <div className="ir-plan">
            {day("from", "De · " + source.edition)}
            {day("to", "Até · " + source.edition)}
          </div>
        ) : (
          <>
            <div className="ir-plan ir-relative">
              {day("left", "Abertura · " + s.edition, !!left)}
              {day("right", "Abertura · " + source.edition, !!right)}
              <label>
                Primeiro dia relativo
                <input
                  type="number"
                  value={choice.start}
                  min={-730}
                  max={730}
                  name="start"
                  onChange={(e) => update("start", e.target.value)}
                />
              </label>
              <label>
                Último dia relativo
                <input
                  type="number"
                  value={choice.end}
                  min={-730}
                  max={730}
                  name="end"
                  onChange={(e) => update("end", e.target.value)}
                />
              </label>
            </div>
            {(!left || !right) && (
              <small>
                Datas de abertura digitadas aqui valem apenas para esta
                consulta.
              </small>
            )}
          </>
        )}
        {dirty && (
          <div className="ir-pair">
            <small>
              {window ? window.label : "Confira as datas e a ordem dos dias."}
            </small>
            <button type="submit" disabled={!window}>
              Aplicar comparação
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </form>
      {!dirty && active && (
        <Body source={source} periods={active} onExport={onExport} />
      )}
    </>
  );
}
export default function Compare({ onExport }: Props) {
  const s = useScope();
  const historical = useRead<HistoryList>(
    "history",
    { limit: 1 },
    s.can("cost"),
  );
  const [key, change] = useState("");
  const contexts = s.choices.filter(
    (x) => x.id !== s.id && x.project_id === s.project_id,
  );
  const options: Reference[] = [
    ...contexts.map((scope: Scope) => ({
      type: "records" as const,
      edition: scope.edition,
      scope,
    })),
    ...[...new Set(historical.value?.totals.map((x) => x.edition))]
      .filter((x) => x !== s.edition)
      .map((edition) => ({ type: "history" as const, edition, scope: s })),
  ];
  const index = (x: Reference) => x.type + x.edition;
  const selected = options.find((x) => index(x) === key) ?? options[0];

  return (
    <>
      <Panel
        icon={CalendarRange}
        title="Comparar edições"
        action={
          selected && (
            <div className="ir-filter-row">
              <label>
                Edição de referência
                <select
                  value={index(selected)}
                  onChange={(e) => change(e.target.value)}
                >
                  {options.map((x) => (
                    <option key={index(x)} value={index(x)}>
                      {x.edition} ·{" "}
                      {x.type === "history"
                        ? "Histórico importado"
                        : "Registros da edição"}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )
        }
      >
        {historical.error && (
          <div role="alert" className="if-alert">
            Histórico indisponível.
            <button type="button" onClick={() => historical.refetch()}>
              Tentar novamente
            </button>
          </div>
        )}
        {selected ? (
          <Setup key={index(selected)} source={selected} onExport={onExport} />
        ) : historical.isFetching ? (
          <small>Consultando edições…</small>
        ) : (
          <Empty title="Sem outra edição disponível">
            {s.can("cost")
              ? "Importe o histórico de 2026 ou escolha outra edição cadastrada para comparar."
              : "A comparação exige acesso a uma segunda edição."}
          </Empty>
        )}
      </Panel>
    </>
  );
}
