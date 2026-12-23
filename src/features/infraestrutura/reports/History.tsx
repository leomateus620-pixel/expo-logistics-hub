import { useDeferredValue, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FolderClock,
  History as HistoryIcon,
  Search,
  Undo2,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { stamp } from "../domain";
import { useRead, useScope } from "../scope";
import { Action, Empty, Fold, Field, Pager, Panel, Resource } from "../ui";
import { FileButton } from "../Gallery";
import { saveCSV } from "../documents/output";
import { Importer, Rows, Totals } from "./ReviewImport";
import {
  labels,
  levels,
  metricLabel,
  printValue,
  type Dictionary,
  type HistoryBatch,
  type HistoryEntry,
  type HistoryList,
} from "./historyFile";
import "./history.css";

function Model({ data }: { data: Dictionary }) {
  return (
    <Fold title="Modelo CSV e dicionário" icon={BookOpen}>
      <div className="if-section">
        <small>
          UTF-8 · Separador ponto e vírgula · Até {data.max_rows} linhas
        </small>
        <button
          type="button"
          onClick={() =>
            saveCSV([data.columns.map((x) => x.key)], "modelo-historico")
          }
        >
          <Download size={17} />
          Baixar modelo
        </button>
      </div>
      <div className="if-rows">
        {data.columns.map((x) => (
          <div className="if-row" key={x.key}>
            <div>
              <strong>
                {x.key} · {x.label}
              </strong>
              <p>{x.description}</p>
            </div>
            <small>{x.required ? "Obrigatório" : "Conforme o lote"}</small>
          </div>
        ))}
      </div>
    </Fold>
  );
}
function Status({ x }: { x: HistoryEntry }) {
  return (
    <span
      className="if-chip"
      data-tone={
        x.state === "active"
          ? "green"
          : x.state === "reversed"
            ? "red"
            : undefined
      }
    >
      v{x.version} · {labels[x.state]}
    </span>
  );
}
function Export({ batch: x }: { batch: HistoryBatch }) {
  const save = () =>
    saveCSV(
      [
        [
          "Edição",
          "Métrica",
          "Unidade",
          "Cobertura",
          "Início",
          "Fim exclusivo",
          "Chave",
          "Versão",
          "Estado",
          "Importação",
          "Origem",
          "Referência",
          "Data",
          "Descrição",
          "Disciplina",
          "Fornecedor",
          "Valor",
          "Parcela agregada",
          "Parcial",
        ],
        ...x.effective.map((r) => [
          x.edition,
          x.metric,
          x.unit,
          x.coverage,
          x.start_on,
          x.end_on,
          x.source_key,
          x.version,
          labels[x.state],
          stamp(x.at),
          x.source,
          r.reference,
          r.date,
          r.label,
          r.discipline,
          r.supplier,
          r.value,
          r.aggregate ? "Sim" : "Não",
          x.remaining > 0 || x.granularity === "aggregate" ? "Sim" : "Não",
        ]),
      ],
      "historico-" + x.edition + "-v" + x.version,
    );
  return (
    <button type="button" onClick={save}>
      <Download size={17} />
      Exportar consolidado
    </button>
  );
}
function Detail({
  id,
  model,
  go,
}: {
  id: string;
  model: Dictionary;
  go: (id: string) => void;
}) {
  const q = useRead<HistoryBatch>("history", { mode: "batch", id });
  return (
    <>
      <button
        type="button"
        className="if-link if-history-back"
        onClick={() => go("")}
      >
        <ChevronLeft size={17} />
        Voltar aos lotes
      </button>
      <Resource query={q}>
        {(x) => (
          <>
            <Panel
              title={x.coverage}
              icon={FolderClock}
              aside={<Status x={x} />}
            >
              <div className="if-section">
                <div>
                  <strong>
                    {x.edition} · {metricLabel(model, x.metric)} ·{" "}
                    {levels[x.granularity]}
                  </strong>
                  <p>
                    De {stamp(x.start_on)} até antes de {stamp(x.end_on)}
                  </p>
                </div>
                <small>
                  {x.author} · {stamp(x.at)}
                </small>
              </div>
              <Totals x={x} unit={x.unit} />
              <div>
                <p>
                  {x.source} · {x.source_key}
                </p>
                {x.reason && <small>{x.reason}</small>}
              </div>
              {x.reversed_at && (
                <p className="if-alert">
                  Revertido em {stamp(x.reversed_at)} · {x.reversal_reason}
                </p>
              )}
              <div className="if-inline">
                <FileButton id={x.file_id} label="Arquivo de origem" />
                <Export batch={x} />
                {x.state === "active" && (
                  <Importer model={model} original={x} done={go} />
                )}
              </div>
            </Panel>
            <Fold title="Composição do total" icon={FileSpreadsheet} open>
              <Rows items={x.effective} unit={x.unit} />
            </Fold>
            <Fold title="Linhas recebidas nesta versão" icon={FileSpreadsheet}>
              <Rows items={x.rows} unit={x.unit} />
            </Fold>
            <Panel title="Histórico da cobertura" icon={HistoryIcon}>
              <div className="if-rows">
                {x.history.map((h) => (
                  <div className="if-row" key={h.id}>
                    <div>
                      <strong>
                        {h.source_key} · {levels[h.granularity]}
                      </strong>
                      <small>
                        {h.author} · {stamp(h.at)}
                      </small>
                    </div>
                    <Status x={h} />
                    {h.id !== id && (
                      <button type="button" onClick={() => go(h.id)}>
                        Abrir v{h.version}
                        <ChevronRight size={17} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {x.state === "active" && (
                <div className="if-actions">
                  <Action
                    action="reverse_import"
                    params={{ id, version: x.version }}
                    title="Reverter lote"
                    button="Confirmar reversão"
                    icon={Undo2}
                    review="Conferi o efeito da reversão no histórico e nos totais."
                  >
                    <p>
                      {x.source_key} · v{x.version} ·{" "}
                      {printValue(x.total, x.unit)}
                    </p>
                    <p>
                      {x.previous_id
                        ? "A versão anterior voltará a valer."
                        : "A cobertura ficará sem saldo vigente."}{" "}
                      O histórico será preservado.
                    </p>
                    <Field
                      name="reason"
                      label="Motivo da reversão"
                      type="textarea"
                      maxLength={1000}
                    />
                  </Action>
                </div>
              )}
            </Panel>
          </>
        )}
      </Resource>
    </>
  );
}
function Index({ model, go }: { model: Dictionary; go: (id: string) => void }) {
  const s = useScope();
  const [offset, move] = useState(0),
    [q, search] = useState(""),
    [edition, period] = useState(""),
    [metric, pick] = useState(""),
    [state, set] = useState("active");
  const deferred = useDeferredValue(q.trim()),
    limit = 30;
  const data = useRead<HistoryList>("history", {
    mode: "list",
    from: s.period.from,
    to: s.period.to,
    q: deferred || undefined,
    state,
    metric: metric || undefined,
    edition: /^2\d{3}$/.test(edition) ? Number(edition) : undefined,
    offset,
    limit,
  });
  function clear() {
    move(0);
    search("");
    period("");
    pick("");
    set("active");
    if (s.filters.de || s.filters.ate)
      s.update({ de: undefined, ate: undefined });
  }
  const filtered = !!(
    s.filters.de ||
    s.filters.ate ||
    q ||
    metric ||
    edition ||
    state !== "active" ||
    offset
  );
  return (
    <>
      <Panel
        title="Lotes importados"
        icon={FolderClock}
        aside={<Importer model={model} done={go} />}
      >
        <div className="if-history-controls">
          <label className="if-search">
            <Search size={18} />
            <input
              aria-label="Buscar lote"
              placeholder="Fonte, chave ou escopo"
              type="search"
              maxLength={180}
              value={q}
              onChange={(e) => {
                search(e.target.value);
                move(0);
              }}
            />
          </label>
          <input
            aria-label="Edição de origem"
            type="text"
            inputMode="numeric"
            placeholder="Edição"
            value={edition}
            maxLength={4}
            onChange={(e) => {
              period(e.target.value.replace(/\D/g, ""));
              move(0);
            }}
          />
          <select
            aria-label="Métrica"
            value={metric}
            onChange={(e) => {
              pick(e.target.value);
              move(0);
            }}
          >
            <option value="">Todas as métricas</option>
            {model.metrics.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Situação do lote"
            value={state}
            onChange={(e) => {
              set(e.target.value);
              move(0);
            }}
          >
            <option value="all">Todos os lotes</option>
            {Object.entries(labels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {edition && !/^2\d{3}$/.test(edition) && (
          <p className="if-hint">
            Digite os quatro algarismos da edição para filtrar.
          </p>
        )}
        <Resource query={data}>
          {(result) => (
            <>
              {result.excluded > 0 && (
                <p className="if-alert">
                  {result.excluded} coberturas sem detalhe suficiente para o
                  período. Os totais abaixo excluem essas coberturas.
                </p>
              )}
              {result.totals.length > 0 && (
                <>
                  <div className="if-section">
                    <h3>Totais vigentes por edição</h3>
                    <button
                      type="button"
                      onClick={() =>
                        saveCSV(
                          [
                            [
                              "Edição",
                              "Métrica",
                              "Unidade",
                              "Coberturas",
                              "Total",
                              "Sem detalhe",
                              "Parcial",
                              "Início",
                              "Fim exclusivo",
                              "Atualização",
                              "Coberturas excluídas",
                            ],
                            ...result.totals.map((t) => [
                              t.edition,
                              metricLabel(model, t.metric),
                              t.unit,
                              t.groups,
                              t.total,
                              t.remaining,
                              t.partial ? "Sim" : "Não",
                              s.period.from,
                              s.period.to,
                              s.serverAt,
                              result.excluded,
                            ]),
                          ],
                          "totais-historicos",
                        )
                      }
                    >
                      <Download size={16} />
                      Exportar totais
                    </button>
                  </div>
                  <div className="if-rows">
                    {result.totals.map((t) => (
                      <div
                        key={[t.edition, t.metric, t.unit].join("/")}
                        className="if-row"
                      >
                        <div>
                          <strong>
                            {t.edition} · {metricLabel(model, t.metric)}
                          </strong>
                          <small>
                            {t.groups}{" "}
                            {t.groups === 1 ? "cobertura" : "coberturas"}
                            {t.partial &&
                              " · Sem detalhe " +
                                printValue(t.remaining, t.unit)}
                          </small>
                        </div>
                        <b>{printValue(t.total, t.unit)}</b>
                        {t.partial && (
                          <span className="if-chip" data-tone="amber">
                            Parcial
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {result.rows.length ? (
                <>
                  <h3>Arquivos de origem · {result.total}</h3>
                  <div className="if-rows">
                    {result.rows.map((x) => (
                      <div className="if-row" key={x.id}>
                        <div>
                          <strong>
                            {x.edition} · {x.coverage}
                          </strong>
                          <small>
                            {x.source_key} · {levels[x.granularity]} ·{" "}
                            {stamp(x.at)}
                          </small>
                        </div>
                        <Status x={x} />
                        <button type="button" onClick={() => go(x.id)}>
                          Abrir lote <ChevronRight size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              ) : filtered ? (
                <Empty
                  title="Nenhum resultado neste filtro"
                  action={
                    <button type="button" onClick={clear}>
                      Limpar filtros
                    </button>
                  }
                />
              ) : (
                <Empty title="Sem histórico importado">
                  Baixe o modelo CSV para conferir os dados de origem.
                </Empty>
              )}
              <Pager
                total={result.total}
                offset={offset}
                limit={limit}
                set={move}
              />
            </>
          )}
        </Resource>
      </Panel>
      <Model data={model} />
    </>
  );
}
export default function History() {
  const s = useScope(),
    model = useRead<Dictionary>("history", { mode: "model" }, s.can("cost"));
  if (!s.can("cost"))
    return (
      <Empty
        title="Histórico restrito"
        action={
          <Link to={s.href("relatorios")} className="if-btn">
            Ver relatórios
          </Link>
        }
      />
    );
  function go(id: string) {
    s.navigate(
      s.href("relatorios", { estado: "history", id: id || undefined }),
    );
  }
  return (
    <Resource query={model}>
      {(m) =>
        s.filters.id ? (
          <Detail key={s.filters.id} id={s.filters.id} model={m} go={go} />
        ) : (
          <Index model={m} go={go} />
        )
      }
    </Resource>
  );
}
