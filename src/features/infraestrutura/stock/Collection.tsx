import { useState } from "react";
import { Check, MapPin, PackageCheck, Truck } from "lucide-react";
import { Link } from "@/lib/app-router";
import { mapPath } from "../domain";
import { useRead, useScope } from "../scope";
import { Action, Field, Panel, Resource } from "../ui";
import { type WorkDetail } from "../works/model";
import { Depots, Destinations, List, Quantity } from "./parts";
import { useTarget } from "./hooks";
import { conditions, qty, type Collection as Entry } from "./model";

const modes = {
  field: "Uso provisório",
  loan: "Empréstimo",
  installed: "Instalado",
};
const outcomes = { ...conditions, consumed: "Aplicado definitivamente" };
function Collect({ entry: x }: { entry: Entry }) {
  const s = useScope(),
    [state, change] = useState("");
  const site = state === "fit" || state === "inspection" || state === "damaged";
  if (x.kind === "installed")
    return (
      <Link
        className="if-btn"
        to={s.href("energia", {
          estado: "meters",
          tipo: "ativo",
          id: x.asset_id,
          origem: "materiais",
        })}
      >
        Abrir medidor
      </Link>
    );
  if (x.kind !== "field" || !s.can("stock")) return null;
  return (
    <Action
      title="Recolher"
      action="collect"
      icon={PackageCheck}
      primary
      button="Confirmar destino"
      params={{ id: x.id }}
      review="Conferi o material e o destino final desta quantidade."
    >
      <p>
        {x.code} · {x.place} · {qty(x.quantity, x.unit)}
      </p>
      <Quantity
        label={"Quantidade (" + x.unit + ")"}
        one={!!x.asset_id}
        max={x.quantity}
        value={x.quantity}
      />
      <Field
        name="condition"
        label="Destino"
        options={x.asset_id ? conditions : outcomes}
        onChange={change}
      />
      {site && <Depots label="Endereço de retorno" />}
      <Field
        name="reason"
        label="Conferência"
        type="textarea"
        maxLength={500}
      />
    </Action>
  );
}
function Finish({ work }: { work: string }) {
  const s = useScope(),
    q = useRead<WorkDetail>("work", { id: work }, s.can("stock"));
  const ledger = useRead<{ total: number }>(
    "collection",
    { work_id: work, limit: 1 },
    s.can("stock"),
  );
  if (!s.can("stock") || ledger.value?.total) return null;
  return (
    <Resource query={ledger}>
      {() => (
        <Resource query={q}>
          {(w) =>
            w.mode === "temporary" &&
            ["done", "cancelled"].includes(w.state) &&
            w.collection !== "done" ? (
              <Action
                title="Encerrar desmontagem"
                action="collect"
                icon={Check}
                params={{ work_id: w.id, version: w.version }}
                review="Conferi os destinos finais e os saldos em campo."
              >
                <p>
                  {w.title} · {w.place}
                </p>
                <Field
                  name="reason"
                  label="Conferência final"
                  maxLength={500}
                  wide
                />
              </Action>
            ) : null
          }
        </Resource>
      )}
    </Resource>
  );
}
export default function Collection() {
  const s = useScope(),
    ctx = useTarget();
  return (
    <Panel
      title="Recolhimento por setor"
      icon={Truck}
      aside={ctx.work_id && <Finish work={ctx.work_id} />}
    >
      <List<Entry>
        view="collection"
        params={{
          work_id: ctx.work_id,
          request_id: ctx.request_id,
          asset_id: ctx.asset,
          item_id: ctx.item,
          sector: s.filters.setor,
          to: s.period.to,
        }}
        empty="Nenhum item pendente de recolhimento"
        targetEmpty={
          ctx.work_id && !s.filters.setor && !s.period.to
            ? "Sem saldo em campo para esta obra"
            : undefined
        }
        placeholder="Local, material ou responsável"
        filter="kind"
        options={{ "": "Todos os destinos", ...modes }}
        reset={ctx.focused ? ctx.clear : undefined}
      >
        {(rows) =>
          rows.map((x, i) => (
            <section key={x.id} className="if-stack">
              {rows[i - 1]?.sector !== x.sector && (
                <h3 className="if-stock-sector">
                  <MapPin size={18} /> {x.sector}
                </h3>
              )}
              <div className="if-stock-event if-stack">
                <div className="if-section">
                  <h3>{x.place}</h3>
                  <span className="if-chip">{modes[x.kind]}</span>
                </div>
                <div className="if-section">
                  <strong>
                    {[x.code, x.label, x.asset_code]
                      .filter(Boolean)
                      .join(" · ")}
                  </strong>
                  <b>{qty(x.quantity, x.unit)}</b>
                </div>
                {x.custodian && <small>Responsável · {x.custodian}</small>}
                <div className="if-inline">
                  <Collect entry={x} />
                  <Destinations {...x} />
                  {x.location_id && (
                    <Link
                      className="if-text"
                      to={s.href(mapPath, {
                        tipo: "local",
                        id: x.location_id,
                        origem: "materiais",
                      })}
                    >
                      Ver no mapa
                    </Link>
                  )}
                </div>
              </div>
            </section>
          ))
        }
      </List>
    </Panel>
  );
}
