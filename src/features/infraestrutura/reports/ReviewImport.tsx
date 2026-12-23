import { useRef, useState, type FormEvent } from "react";
import {
  Check,
  ChevronRight,
  FileCheck2,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from "lucide-react";
import { errorText, read } from "../api";
import { fileLimit, stamp, type Params } from "../domain";
import { useOperation, useScope } from "../scope";
import { Field, Fold, Modal, Pager } from "../ui";
import { formValues } from "../forms";
import { useFilePipeline } from "../documents/pipeline";
import {
  levels,
  mappingName,
  parseHistory,
  printValue,
  type Checked,
  type Dictionary,
  type HistoryEntry,
  type HistoryRow,
  type HistorySummary,
  type Pending,
} from "./historyFile";

export function Rows({ items, unit }: { items: HistoryRow[]; unit: string }) {
  const [offset, move] = useState(0),
    limit = 20;
  return (
    <div className="if-stack">
      <div className="if-rows">
        {items.slice(offset, offset + limit).map((r, i) => (
          <div className="if-row" key={i}>
            <div>
              <strong>{r.aggregate ? "Parcela sem detalhe" : r.label}</strong>
              <small>
                {[
                  r.reference,
                  r.date && stamp(r.date),
                  r.discipline,
                  r.supplier,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
            <b>{printValue(r.value, unit)}</b>
          </div>
        ))}
      </div>
      <Pager limit={limit} total={items.length} offset={offset} set={move} />
    </div>
  );
}
export function Totals({ x, unit }: { x: HistorySummary; unit: string }) {
  return (
    <dl className="if-ledger">
      <div>
        <dt>Linhas</dt>
        <dd>{x.count}</dd>
      </div>
      <div>
        <dt>Neste lote</dt>
        <dd>{printValue(x.subtotal, unit)}</dd>
      </div>
      <div>
        <dt>Total consolidado</dt>
        <dd>{printValue(x.total, unit)}</dd>
      </div>
      <div>
        <dt>Sem detalhe</dt>
        <dd>{printValue(x.remaining, unit)}</dd>
      </div>
    </dl>
  );
}
function Issues({ items }: { items: Checked["errors"] }) {
  const [offset, move] = useState(0),
    limit = 12;
  if (!items.length) return null;
  return (
    <div className="if-stack if-history-errors">
      <strong>
        {items.length} {items.length === 1 ? "pendência" : "pendências"}
      </strong>
      <ul>
        {items.slice(offset, offset + limit).map((x, i) => (
          <li key={i}>
            <b>{x.row ? "Linha " + x.row : "Lote"}</b> · {x.message}
          </li>
        ))}
      </ul>
      <Pager total={items.length} limit={limit} offset={offset} set={move} />
    </div>
  );
}
function Mappings({
  items,
  model,
  values,
  change,
}: {
  items: Pending[];
  model: Dictionary;
  values: Record<string, string>;
  change: (item: Pending, id: string) => void;
}) {
  const [offset, move] = useState(0),
    limit = 15;
  return (
    <div className="if-stack">
      <h3>Correspondências na edição</h3>
      {items.slice(offset, offset + limit).map((x) => {
        const options =
          x.kind === "discipline" ? model.disciplines : model.suppliers;
        const key = mappingName(x);
        return (
          <label className="if-field" key={key}>
            <span>
              {x.kind === "discipline" ? "Disciplina" : "Fornecedor"} ·{" "}
              {x.source}
            </span>
            <select
              value={values[key] ?? ""}
              onChange={(e) => change(x, e.target.value)}
            >
              <option value="">
                {options.length ? "Selecione" : "Sem cadastro disponível"}
              </option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label} · {o.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      <Pager total={items.length} limit={limit} offset={offset} set={move} />
    </div>
  );
}
interface ImportProps {
  model: Dictionary;
  original?: HistoryEntry;
  done: (id: string) => void;
}
function Wizard({ model, original, done }: ImportProps) {
  const s = useScope(),
    stage = useFilePipeline(),
    operation = useOperation();
  const [metric, changing] = useState(original?.metric);
  const [mappings, map] = useState<Record<string, string>>({}),
    [needs, match] = useState<Pending[]>([]);
  const [checked, set] = useState<Checked>(),
    [error, warn] = useState(""),
    [busy, status] = useState(false);
  const [revision, revise] = useState(false),
    [approved, approve] = useState(false);
  const [previous, base] = useState<Checked["previous"]>(original);
  const waiting = useRef(false);
  const approvedFile = useRef<{ data: Params; file: File }>(undefined);
  const info = model.metrics.find((m) => m.id === metric);
  const selected = (kind: Pending["kind"]) =>
    Object.fromEntries(
      needs
        .filter((x) => x.kind === kind && mappings[mappingName(x)])
        .map((x) => [x.source, mappings[mappingName(x)]]),
    );
  function invalidate() {
    approve(false);
    set(undefined);
    warn("");
    approvedFile.current = undefined;
  }
  const preview = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (waiting.current) return;
    const form = e.currentTarget,
      data = formValues(form),
      file =
        form.querySelector<HTMLInputElement>("input[type=file]")?.files?.[0];
    if (
      !file ||
      !file.name.toLowerCase().endsWith(".csv") ||
      !file.size ||
      file.size > fileLimit
    ) {
      warn("Use um arquivo CSV de até 4 MB.");
      return;
    }
    waiting.current = true;
    status(true);
    invalidate();
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      const rows = parseHistory(text, model);
      const payload = {
        ...data,
        rows,
        mappings: {
          disciplines: selected("discipline"),
          suppliers: selected("supplier"),
        },
        ...(previous && revision
          ? { previous_id: previous.id, reconcile: true }
          : {}),
      };
      const response = await read<Checked>(s.id, "history", {
        mode: "preview",
        ...payload,
      });
      const result = response.data;
      set(result);
      if (previous?.id !== result.previous?.id) {
        revise(false);
        base(result.previous);
      }
      if (result.pending.length)
        match((before) => [
          ...new Map(
            [...before, ...result.pending].map((x) => [mappingName(x), x]),
          ).values(),
        ]);
      if (result.valid) approvedFile.current = { data: payload, file };
    } catch (err) {
      warn(err instanceof TypeError ? "Use um CSV em UTF-8." : errorText(err));
    } finally {
      status(false);
      waiting.current = false;
    }
  };
  const commit = async () => {
    if (
      waiting.current ||
      !checked?.valid ||
      !approved ||
      !approvedFile.current
    )
      return;
    waiting.current = true;
    status(true);
    warn("");
    try {
      const { file, data } = approvedFile.current;
      const id = await stage.upload(
        file,
        "history",
        "Histórico · " + String(data.source_key),
      );
      const result = await operation.run("import", {
        ...data,
        digest: checked.digest,
        file_id: id,
        confirmed: true,
      });
      if (result) done(result.id);
    } catch (e) {
      warn(errorText(e));
    } finally {
      status(false);
      waiting.current = false;
    }
  };
  return (
    <div className="if-stack">
      <form onSubmit={preview} onChange={invalidate}>
        <fieldset disabled={busy} className="if-form">
          <Field
            label="Edição da fonte"
            name="edition"
            type="number"
            min={2000}
            max={2200}
            value={original?.edition}
          />
          <Field
            label="Detalhamento"
            name="granularity"
            options={levels}
            value={
              original?.remaining
                ? "partial"
                : original
                  ? "detail"
                  : "aggregate"
            }
          />
          <Field
            label="Métrica"
            name="metric"
            options={model.metrics}
            value={metric}
            onChange={changing}
          />
          <Field
            key={metric}
            label="Unidade"
            name="unit"
            maxLength={24}
            value={info?.unit || original?.unit}
            readOnly={!!info?.unit}
            hint={info ? "Até " + info.digits + " casas decimais" : undefined}
          />
          <Field
            label="Fonte"
            name="source"
            maxLength={300}
            value={original?.source}
          />
          <Field
            label="Chave do lote na origem"
            name="source_key"
            maxLength={150}
          />
          <Field
            label="Escopo coberto pelo relatório"
            name="coverage"
            value={original?.coverage}
            maxLength={150}
            wide
          />
          <Field
            label="Início da cobertura"
            name="start_on"
            type="date"
            value={original?.start_on}
          />
          <Field
            label="Fim, sem incluir este dia"
            name="end_on"
            type="date"
            value={original?.end_on}
          />
          <label className="if-field if-span">
            <span>Arquivo de origem</span>
            <input
              type="file"
              name="file"
              accept=".csv,text/csv"
              required
              onChange={() => {
                map({});
                match([]);
              }}
            />
            <small>CSV em UTF-8, até {model.max_rows} linhas.</small>
          </label>
          {needs.length > 0 && (
            <Mappings
              items={needs}
              model={model}
              values={mappings}
              change={(x, v) => map({ ...mappings, [mappingName(x)]: v })}
            />
          )}
          {previous && !checked?.duplicate_id && (
            <div className="if-stack if-reconcile">
              <strong>Cobertura vigente · v{previous.version}</strong>
              <p>
                {printValue(
                  previous.total,
                  info?.unit || original?.unit || checked?.unit || "",
                )}{" "}
                no total. Faltam detalhar{" "}
                {printValue(
                  previous.remaining,
                  info?.unit || original?.unit || checked?.unit || "",
                )}
                .
              </p>
              <label className="if-check">
                <input
                  type="checkbox"
                  name="reconcile"
                  checked={revision}
                  onChange={(e) => revise(e.target.checked)}
                />
                Conferi a cobertura e quero conciliar este lote.
              </label>
              {revision && (
                <Field
                  label="Motivo da conciliação"
                  name="reason"
                  wide
                  maxLength={1000}
                />
              )}
            </div>
          )}
          <div className="if-actions">
            <button
              type="submit"
              className={checked?.valid ? "" : "if-primary"}
            >
              <RefreshCw size={17} />
              {busy ? "Processando…" : "Conferir prévia"}
            </button>
          </div>
        </fieldset>
      </form>
      {checked && (
        <div className="if-stack" role="region" aria-label="Prévia do lote">
          <h3>
            {checked.duplicate_id
              ? "Lote já registrado"
              : checked.valid
                ? "Prévia conferida"
                : "Revise o lote"}
          </h3>
          <Issues items={checked.errors} />
          {checked.valid && <Totals x={checked} unit={checked.unit} />}
          {checked.rows.length > 0 && (
            <Fold title="Linhas recebidas" icon={FileSpreadsheet}>
              <Rows items={checked.rows} unit={checked.unit} />
            </Fold>
          )}
          {checked.duplicate_id ? (
            <button
              type="button"
              className="if-primary"
              onClick={() => done(checked.duplicate_id!)}
            >
              Abrir lote existente <ChevronRight size={17} />
            </button>
          ) : (
            checked.valid && (
              <>
                <label className="if-check">
                  <input
                    name="confirmed"
                    type="checkbox"
                    checked={approved}
                    disabled={busy}
                    onChange={(e) => approve(e.target.checked)}
                  />
                  Conferi a fonte, o total e a cobertura da prévia.
                </label>
                <button
                  type="button"
                  className="if-primary"
                  disabled={!approved || busy}
                  onClick={commit}
                >
                  <Check size={17} />
                  {operation.waiting
                    ? "Retomar importação"
                    : "Confirmar importação"}
                </button>
              </>
            )
          )}
        </div>
      )}
      {(error || stage.error || operation.error) && (
        <p className="if-negative" role="alert">
          {error || stage.error || operation.error}
        </p>
      )}
    </div>
  );
}
export function Importer(props: ImportProps) {
  const [open, show] = useState(false),
    label = props.original ? "Detalhar ou revisar" : "Importar CSV";
  return (
    <Modal
      title={label}
      wide
      open={open}
      onOpenChange={show}
      trigger={
        <button type="button" className="if-primary">
          {props.original ? <FileCheck2 size={17} /> : <Upload size={17} />}
          {label}
        </button>
      }
    >
      <Wizard
        {...props}
        done={(id) => {
          show(false);
          props.done(id);
        }}
      />
    </Modal>
  );
}
