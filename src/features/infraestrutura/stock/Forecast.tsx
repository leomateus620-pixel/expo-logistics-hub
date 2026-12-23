import { useState, type FormEvent } from "react";
import { Calculator, PackageSearch, Scale } from "lucide-react";
import { useRead, useScope } from "../scope";
import { number, period, stamp, type Params } from "../domain";
import { Field, Panel, Resource } from "../ui";
import { formValues } from "../forms";
import { modes } from "../works/model";
import { Quantity, Variants } from "./parts";
import { useTarget } from "./hooks";
import { qty, type Forecast as Estimate, type Item } from "./model";

function Result({ query, changed }: { query: Params; changed: boolean }) {
  const s = useScope(),
    result = useRead<Estimate>("forecast", query);
  return (
    <Resource query={result}>
      {(x) => (
        <div className="if-stack" data-dim={changed}>
          <Panel title={x.code + " · " + x.label} icon={PackageSearch}>
            {changed && (
              <p role="status" className="if-alert">
                Parâmetros alterados. Recalcule para atualizar os resultados.
              </p>
            )}
            <div className="if-hero">
              <span>Compra estimada · {s.edition}</span>
              <h2>{qty(x.buy, x.unit)}</h2>
              {x.early != null && (
                <p>Parcela antecipada · {qty(x.early, x.unit)}</p>
              )}
              {x.quote_by && <p>Cotar até {stamp(x.quote_by)}</p>}
            </div>
            {!x.coverage_complete && (
              <p className="if-alert">
                Contagem incompleta. Confira os saldos antes de cotar.
              </p>
            )}
            <div className="if-rows">
              {[
                ["Demanda", x.demand],
                [
                  "Necessidade com margem de " + number(x.margin) + "%",
                  x.required,
                ],
                ["Estoque livre", x.free],
                ["Entregas firmes no prazo", x.firm],
              ].map(([label, value]) => (
                <div className="if-row" key={label}>
                  <div>{label}</div>
                  <strong>{qty(Number(value), x.unit)}</strong>
                </div>
              ))}
            </div>
            <small>
              A compra desconta o saldo livre e as entregas no prazo. O mínimo é
              zero.
            </small>
          </Panel>
          <Panel
            title={
              "Histórico · " + s.choices.find((c) => c.id === x.source)?.edition
            }
            icon={Scale}
          >
            <dl className="if-ledger">
              {[
                ["Movimentado", x.moved],
                ["Aplicado", x.applied],
                ["Recuperado", x.recovered],
                ["Perdido", x.lost],
                ["Pico simultâneo", x.peak],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{qty(Number(v), x.unit)}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      )}
    </Resource>
  );
}
export default function Forecast() {
  const s = useScope(),
    ctx = useTarget(),
    [query, set] = useState<Params>(),
    [item, pick] = useState<Item>();
  const [dirty, mark] = useState(false),
    [error, warn] = useState("");
  const choices = s.choices.filter(
    (x) =>
      x.project_id === s.project_id &&
      x.edition <= s.edition &&
      x.rights.some((r) => ["stock", "cost", "coord", "audit"].includes(r)),
  );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = formValues(e.currentTarget);
    if (d.de && d.ate && String(d.de) > String(d.ate)) {
      warn("Confira o intervalo de referência.");
      return;
    }
    const dates = period({
      de: d.de as string,
      ate: d.ate as string,
      setor: s.filters.setor,
    });
    delete d.de;
    delete d.ate;
    warn("");
    mark(false);
    set({ ...d, ...dates });
  }
  return (
    <div className="if-columns if-stock-forecast">
      <Panel title="Simular compra" icon={Calculator}>
        <form className="if-form" onSubmit={submit} onChange={() => mark(true)}>
          <Variants value={ctx.item} onPick={pick} />
          <Field
            name="source"
            label="Edição de referência"
            options={choices.map((c) => ({
              id: c.id,
              label: String(c.edition),
            }))}
            value={s.id}
          />
          <Field name="due" label="Necessário até" type="date" />
          <Field
            name="de"
            label="Histórico de"
            type="date"
            value={s.filters.de}
            optional
          />
          <Field
            name="ate"
            label="Histórico até"
            type="date"
            value={s.filters.ate}
            optional
          />
          <Field name="mode" label="Modalidade" options={modes} optional />
          <Field name="discipline" label="Disciplina" optional />
          <Quantity
            label="Demanda ajustada"
            item={item}
            zero
            optional
            name="demand"
          />
          <Field
            name="margin"
            label="Margem (%)"
            type="number"
            value={0}
            step={0.01}
            max={10000}
          />
          <Field
            name="lead_days"
            label="Antecedência (dias)"
            type="number"
            optional
            max={3650}
          />
          <Field
            name="early_percent"
            label="Compra antecipada (%)"
            type="number"
            optional
            step={0.01}
            max={100}
          />
          <small className="if-span">Simulação sem registro de compra.</small>
          <button className="if-primary if-span">
            <Calculator size={17} />
            Calcular necessidade
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      </Panel>
      {query && <Result query={query} changed={dirty} />}
    </div>
  );
}
