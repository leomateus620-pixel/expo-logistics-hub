import { useDeferredValue } from "react";
import {
  ArrowRight,
  Boxes,
  Calculator,
  Check,
  Gauge,
  PlugZap,
  TriangleAlert,
  X,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { stamp, number } from "../domain";
import { useRead, useScope } from "../scope";
import { Empty, Fold, Pager, Panel, Resource } from "../ui";
import { conditions, type Coverage, type Meters } from "./model";
import {
  countOf,
  useEnergyReturn,
  useLastPage,
  type EnergyView,
} from "./energyView";

const limit = 24;
function Peak({ row: k, view }: { row: Coverage; view: EnergyView }) {
  const values = [
    ["Instalados", k.installed],
    ["Reservados", k.reserved],
    ["Livres", k.free],
    ["Indisponíveis", k.unavailable],
  ] as const;
  const covered = Math.min(k.needed, k.installed + k.reserved + k.free);
  const label = k.missing
    ? k.missing === 1
      ? "Falta 1 medidor"
      : "Faltam " + number(k.missing) + " medidores"
    : "Com cobertura";
  return (
    <article className="if-e-peak">
      <div className="if-section">
        <h3>{k.meter_type}</h3>
        <span className="if-e-status" data-tone={k.missing ? "waiting" : "ok"}>
          {k.missing ? <TriangleAlert size={15} /> : <Check size={15} />}
          {label}
        </span>
      </div>
      <div>
        <strong>
          {countOf(k.needed, "medidor necessário", "medidores necessários")}
        </strong>
        <div
          className="if-e-bar"
          role="img"
          aria-label={
            number(covered) + " de " + number(k.needed) + " com cobertura"
          }
        >
          {[
            k.installed,
            k.reserved,
            Math.max(0, covered - k.installed - k.reserved),
            k.missing,
          ].map((n, i) => (
            <span key={i} style={{ flex: n }} />
          ))}
        </div>
        <small>
          {k.missing ? "Maior falta no período" : "Pico de demanda"} ·{" "}
          {stamp(k.at_time)}
        </small>
      </div>
      <dl className="if-e-values">
        {values.map(([label, n]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{number(n)}</dd>
          </div>
        ))}
      </dl>
      <Fold title="Como a falta foi calculada" icon={Calculator}>
        <p>
          {countOf(k.needed, "necessário", "necessários")} −{" "}
          {countOf(k.installed, "instalado", "instalados")} −{" "}
          {countOf(k.reserved, "reservado", "reservados")} −{" "}
          {countOf(k.free, "livre", "livres")}.
        </p>
        <p>
          <b>{label}.</b> Somente medidores do mesmo tipo entram na conta. Os
          indisponíveis ficam fora do saldo.
        </p>
      </Fold>
      <button
        type="button"
        className="if-e-link"
        onClick={() => {
          view.search(k.meter_type);
          view.restore("results");
        }}
      >
        Buscar por este tipo
        <ArrowRight size={16} />
      </button>
    </article>
  );
}

export function MeterPool({ view: v }: { view: EnergyView }) {
  const s = useScope(),
    q = useDeferredValue(v.q.trim());
  const asset = s.filters.tipo === "ativo" ? s.filters.id : undefined;
  const result = useRead<Meters>("meters", {
    ...s.period,
    q: q || undefined,
    asset_id: asset,
    offset: v.offset,
    limit,
  });
  useEnergyReturn(v, !!result.value);
  useLastPage(v, result.value?.total, limit);
  function clear() {
    v.search("");
    if (asset) s.update({ tipo: undefined, id: undefined, origem: undefined });
  }
  return (
    <Resource query={result}>
      {(data) => (
        <div className="if-e-meters">
          <Panel
            title="Cobertura simultânea"
            icon={PlugZap}
            className="if-e-plans"
          >
            {!s.filters.de && (
              <small>Entradas em uso ou previstas a partir de agora.</small>
            )}
            {data.coverage.map((k) => (
              <Peak key={k.meter_type} row={k} view={v} />
            ))}
            {!data.coverage.length && (
              <Empty title="Sem entradas com medição neste período" />
            )}
            <Link
              className="if-btn"
              to={s.href("energia", {
                estado: data.coverage.length ? "missing" : "plan",
              })}
            >
              {data.coverage.length
                ? "Conferir entradas sem instalação"
                : "Conferir pontos sem plano"}{" "}
              <ArrowRight size={17} />
            </Link>
          </Panel>
          <Panel
            title="Medidores"
            icon={Gauge}
            className="if-e-assets"
            aside={
              <span
                className="if-e-count"
                id="if-energy-results"
                tabIndex={-1}
                aria-live="polite"
              >
                {countOf(data.total, "item", "itens")}
              </span>
            }
          >
            {asset && (
              <div className="if-section">
                <span>Patrimônio selecionado</span>
                <button type="button" onClick={clear}>
                  <X size={16} />
                  Ver todos
                </button>
              </div>
            )}
            {!asset && q && (
              <button type="button" className="if-link" onClick={clear}>
                <X size={16} />
                Limpar busca de medidores
              </button>
            )}
            {data.rows.map((x) => (
              <article
                className="if-e-device"
                key={x.id}
                id={"if-energy-" + x.id}
                tabIndex={-1}
              >
                <div className="if-section">
                  <div className="if-e-title">
                    <span className="if-e-symbol">
                      <Gauge size={21} />
                    </span>
                    <div>
                      <h3>{x.code}</h3>
                      <small>Série {x.serial}</small>
                    </div>
                  </div>
                  <span
                    className="if-e-status"
                    data-tone={x.available ? "ok" : "waiting"}
                  >
                    {x.available
                      ? "Livre no período"
                      : "Indisponível no período"}
                  </span>
                </div>
                <p>
                  {x.meter_type} · {number(x.capacity, 3)} {x.capacity_unit}
                </p>
                <div className="if-section">
                  <small>
                    <Boxes size={16} /> {x.depot ?? "Em campo"} ·{" "}
                    {conditions[x.condition]}
                  </small>
                  {s.can("stock", "audit") && (
                    <Link
                      className="if-text"
                      onClick={() => v.restore(x.id)}
                      to={s.href("materiais", {
                        tipo: "ativo",
                        id: x.id,
                        estado: "assets",
                      })}
                    >
                      Abrir patrimônio
                      <ArrowRight size={16} />
                    </Link>
                  )}
                </div>
              </article>
            ))}
            {!data.total && (
              <Empty
                title={
                  q || asset
                    ? "Nenhum resultado neste filtro"
                    : "Sem medidores cadastrados"
                }
                action={
                  q || asset ? (
                    <button type="button" onClick={clear}>
                      Limpar filtros
                    </button>
                  ) : s.can("stock") ? (
                    <Link
                      className="if-btn"
                      to={s.href("materiais", { estado: "assets" })}
                    >
                      Cadastrar patrimônio
                    </Link>
                  ) : undefined
                }
              />
            )}
            <Pager
              total={data.total}
              limit={limit}
              offset={v.offset}
              set={v.page}
            />
          </Panel>
        </div>
      )}
    </Resource>
  );
}
