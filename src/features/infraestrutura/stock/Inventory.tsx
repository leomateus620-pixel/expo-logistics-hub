import { useState } from "react";
import {
  ArrowRight,
  Boxes,
  ChevronRight,
  ClipboardCheck,
  History,
  ImagePlus,
  PackageOpen,
  Tags,
  TriangleAlert,
  Warehouse,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { useRead, useScope } from "../scope";
import { number, money, stamp, textLabel, type Page } from "../domain";
import { Action, Empty, Field, Fold, Panel, Resource } from "../ui";
import { EvidenceList, FileButton } from "../Gallery";
import { NewAsset, NewDepot, NewItem, Requisition } from "./Create";
import { Label } from "./Labels";
import { Move, Movements, Reservations } from "./Moves";
import { Depots, List, Quantity, StockReturn, Variants } from "./parts";
import { useTarget } from "./hooks";
import {
  countStates,
  custody,
  depotKinds,
  finalConditions,
  itemKinds,
  qty,
  statuses,
  type Asset,
  type Count,
  type Depot,
  type Item,
  type Position,
} from "./model";

export function NewCount({ item, depot }: { item?: Item; depot?: Depot }) {
  const s = useScope(),
    [selected, pick] = useState<Item>();
  if (!s.can("stock")) return null;
  return (
    <Action
      action="count"
      params={{
        ...(item ? { item_id: item.id } : {}),
        ...(depot ? { depot_id: depot.id } : {}),
      }}
      title="Registrar contagem"
      button="Enviar para revisão"
      icon={ClipboardCheck}
      primary={!item}
    >
      {item ? (
        <strong className="if-span">
          {item.code} · {item.label}
        </strong>
      ) : (
        <Variants onPick={pick} />
      )}
      {depot ? <strong>{depot.path}</strong> : <Depots />}
      <Quantity
        item={item ?? selected}
        zero
        name="counted"
        label="Quantidade apta"
      />
      <Field
        name="cutoff"
        label="Data e hora de corte"
        type="datetime-local"
        optional
        hint="Em branco para usar o horário do servidor."
      />
      {s.can("cost") && (
        <Field
          label="Valor unitário anterior (R$)"
          name="value"
          type="number"
          step={0.0001}
          optional
        />
      )}
      <Field
        name="reason"
        label="Justificativa e origem da contagem"
        type="textarea"
        maxLength={500}
      />
    </Action>
  );
}
export function Counts() {
  const s = useScope(),
    ctx = useTarget();
  return (
    <Panel
      title="Conferência de inventário"
      icon={ClipboardCheck}
      aside={<NewCount />}
    >
      <List<Count>
        view="counts"
        params={{ item_id: ctx.item, from: s.period.from, to: s.period.to }}
        placeholder="Material ou endereço"
        empty="Sem contagens"
        options={{ "": "Todas as situações", ...countStates }}
        reset={ctx.item ? ctx.clear : undefined}
      >
        {(rows) => (
          <div className="if-rows">
            {rows.map((c) => (
              <article key={c.id} className="if-stack if-stock-event">
                <div className="if-section">
                  <h3>
                    {c.code} · {c.label}
                  </h3>
                  <span
                    className="if-chip"
                    data-tone={c.state === "approved" ? "green" : "amber"}
                  >
                    {countStates[c.state]}
                  </span>
                </div>
                <small>
                  {c.depot} · Corte em {stamp(c.cutoff)}
                </small>
                <dl className="if-ledger">
                  {[
                    ["Saldo no corte", c.expected],
                    ["Contagem", c.counted],
                    ["Diferença", c.difference],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{qty(Number(v), c.unit)}</dd>
                    </div>
                  ))}
                </dl>
                <p>{c.reason}</p>
                {c.review_reason && <p>Revisão · {c.review_reason}</p>}
                {c.value != null && s.can("cost") && (
                  <small>Valor unitário · {money(c.value)}</small>
                )}
                {s.can("adjust") && c.state === "pending" && (
                  <div className="if-actions">
                    <Action
                      title="Solicitar recontagem"
                      icon={ClipboardCheck}
                      action="approve_count"
                      params={{ id: c.id, version: c.version, approve: false }}
                      review="Confirmo a devolução para recontagem."
                    >
                      <Field
                        label="Motivo"
                        name="reason"
                        maxLength={500}
                        wide
                      />
                    </Action>
                    <Action
                      title="Aprovar contagem"
                      primary
                      icon={ClipboardCheck}
                      action="approve_count"
                      params={{ id: c.id, version: c.version, approve: true }}
                      button="Confirmar ajuste"
                      review="Conferi a quantidade, o corte e a diferença antes do ajuste."
                    >
                      <p>
                        {c.code} · {c.depot}
                      </p>
                      <strong className="if-span">
                        {qty(c.expected, c.unit)} → {qty(c.counted, c.unit)}
                      </strong>
                      <Field
                        label="Justificativa"
                        name="reason"
                        maxLength={500}
                        wide
                      />
                    </Action>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </List>
    </Panel>
  );
}
function Storage({ item: x }: { item: Item }) {
  const s = useScope();
  return (
    <Panel
      title="Saldos por endereço"
      icon={Warehouse}
      aside={<NewCount item={x} />}
    >
      {x.expected_depots > 0 ? (
        <small>
          {x.covered} de {x.expected_depots} endereços inventariados
        </small>
      ) : (
        <Empty title="Sem endereços ativos" action={<NewDepot />} />
      )}
      {x.addresses.length ? (
        <div className="if-stock-matrix">
          <div className="if-stock-head" aria-hidden="true">
            <span>Endereço</span>
            <span>Apto</span>
            <span>Reservado</span>
            <span>Livre</span>
          </div>
          {x.addresses.map((p) => (
            <Link
              key={p.depot_id}
              to={s.href("materiais", { estado: "depots", id: p.depot_id })}
              className="if-stock-line"
            >
              <div>
                <strong>{p.label}</strong>
                <small>
                  {p.code} ·{" "}
                  {p.counted
                    ? "Corte em " + stamp(p.cutoff)
                    : "Contagem pendente"}
                </small>
                {(p.damaged > 0 || p.inspection > 0) && (
                  <small>
                    Avaria · {qty(p.damaged, x.unit)} | Vistoria ·{" "}
                    {qty(p.inspection, x.unit)}
                  </small>
                )}
              </div>
              <Balances entry={p} unit={x.unit} />
            </Link>
          ))}
        </div>
      ) : (
        x.expected_depots > 0 && (
          <Empty title="Sem saldo ou contagem neste material" />
        )
      )}
    </Panel>
  );
}
function Trailer({ x }: { x: Item }) {
  return (
    <div className="if-inline">
      {x.needed > 0 && (
        <span className="if-chip" data-tone="amber">
          <TriangleAlert size={15} />
          Faltam {qty(x.needed, x.unit)}
        </span>
      )}
      {x.overdue > 0 && (
        <span className="if-chip" data-tone="red">
          Devolução vencida
        </span>
      )}
      {(!x.expected_depots || x.covered < x.expected_depots) && (
        <small>Contagem incompleta</small>
      )}
    </div>
  );
}
function Balances({
  entry: x,
  unit,
}: {
  entry: Item | Position;
  unit: string;
}) {
  return (
    <>
      {(
        [
          ["Apto", x.physical],
          ["Reservado", x.reserved],
          ["Livre", x.free],
        ] as const
      ).map(([label, value]) => (
        <div key={label} className="if-stock-cell" data-empty={value === 0}>
          <span className="if-stock-cell-label">{label}</span>
          <span className="if-stock-amount">
            {number(value, 3)} <span>{unit}</span>
          </span>
          {label === "Livre" && x.physical > 0 && (
            <span
              className="if-stock-meter"
              aria-hidden
              title="Parcela livre do estoque apto"
            >
              <span
                style={{
                  width:
                    Math.min(100, Math.max(0, (value * 100) / x.physical)) +
                    "%",
                }}
              />
            </span>
          )}
        </div>
      ))}
    </>
  );
}
function StockList({ depot }: { depot?: Depot }) {
  const s = useScope(),
    f = s.filters;
  const state = Object.hasOwn(statuses, f.estado || "") ? f.estado : "";
  const [kind, set] = useState("");
  return (
    <List<Item>
      key={kind}
      view="stock"
      params={{ ...s.period, depot_id: depot?.id, kind: kind || undefined }}
      placeholder="Buscar material"
      empty="Sem materiais cadastrados"
      options={{ "": "Situação", ...statuses }}
      initial={state}
      onFilter={
        depot
          ? undefined
          : (v) =>
              s.update({ estado: v || "stock", tipo: undefined, id: undefined })
      }
      reset={kind ? () => set("") : undefined}
      controls={
        <select
          aria-label="Classe do material"
          value={kind}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Classe</option>
          {Object.entries(itemKinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      }
    >
      {(rows, total) => (
        <div className="if-stock-matrix">
          <div className="if-stock-head" aria-hidden="true">
            <span>
              {total === 1 ? "Variante" : "Variantes"} <b>{total}</b>
            </span>
            <span>Apto</span>
            <span>Reservado</span>
            <span>Livre</span>
          </div>
          {rows.map((x) => (
            <div className="if-stock-block" key={x.id}>
              <Link
                to={s.href("materiais", {
                  estado: state || "stock",
                  tipo: "material",
                  id: x.id,
                })}
                className="if-stock-line"
              >
                <div>
                  <div className="if-stock-id">
                    <strong>
                      {x.label} <ChevronRight size={15} />
                    </strong>
                    <span>{x.category}</span>
                  </div>
                  <small>
                    {x.code} · {x.specification}
                  </small>
                  {depot ? (
                    !x.covered && <small>Contagem pendente</small>
                  ) : (
                    <Trailer x={x} />
                  )}
                </div>
                <Balances entry={x} unit={x.unit} />
              </Link>
            </div>
          ))}
        </div>
      )}
    </List>
  );
}
export function Stock() {
  const s = useScope(),
    id = s.filters.tipo === "material" ? s.filters.id : undefined;
  const query = useRead<Page<Item>>("stock", { id, ...s.period }, !!id);
  if (id)
    return (
      <>
        <StockReturn
          path={s.href("materiais", { estado: s.filters.estado })}
          label="Voltar aos saldos"
        />
        <Resource query={query}>
          {(p) =>
            p.rows[0] ? (
              <ItemDetail x={p.rows[0]} />
            ) : (
              <Empty title="Material indisponível nesta posição" />
            )
          }
        </Resource>
      </>
    );
  return (
    <Panel
      title="Saldos"
      className="if-stock-ledger"
      icon={Boxes}
      aside={<NewItem />}
    >
      <StockList />
    </Panel>
  );
}
function ItemDetail({ x }: { x: Item }) {
  const s = useScope();
  const states: [string, number][] = [
    ["Previsão", x.planned],
    ["Requisição", x.requested],
    ["Pedido", x.ordered],
    ["Recebido", x.received],
    ["A receber", x.outstanding],
    ["Necessidade", x.needed],
    ["Em campo", x.field],
    ["Instalado", x.installed],
    ["Emprestado", x.loaned],
    ["Consumido", x.consumed],
    ["Recolhido", x.collected],
    ["Em vistoria", x.inspection],
    ["Avaria", x.damaged],
    ["Extravio", x.lost],
    ["Baixa", x.written_off],
  ];
  const canPlan = s.can("stock", "cost", "audit", "coord");
  const link = (estado: string) =>
    s.href("materiais", { estado, tipo: "material", id: x.id });
  return (
    <>
      <div className="if-section">
        <div>
          <h2>{x.label}</h2>
          <small>
            {x.code} · {x.specification} · {itemKinds[x.kind]}
          </small>
        </div>
        <div className="if-inline">
          <Label type="material" id={x.id} code={x.code} />
          <Move item={x} />
        </div>
      </div>
      <div className="if-split">
        <div className="if-stack">
          <Storage item={x} />
          <Panel title="Ciclo da variante" icon={PackageOpen}>
            <Trailer x={x} />
            <dl className="if-ledger">
              {states.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{qty(v, x.unit)}</dd>
                </div>
              ))}
            </dl>
            {x.next_due && <p>Próxima devolução · {stamp(x.next_due)}</p>}
            <div className="if-inline">
              {s.can("stock", "coord", "audit") && (
                <Link className="if-btn" to={link("collection")}>
                  Ver em campo <ArrowRight size={16} />
                </Link>
              )}
              {canPlan && (
                <Link className="if-btn" to={link("orders")}>
                  Pedidos e entregas
                </Link>
              )}
              {canPlan && (
                <Link className="if-btn" to={link("forecast")}>
                  Simular compra
                </Link>
              )}
            </div>
          </Panel>
          <Reservations item={x} />
          <Fold title="Histórico de movimentações" icon={History}>
            <Movements item={x.id} />
          </Fold>
          {s.can("stock", "audit") && (
            <Fold title="Fotos e arquivos" icon={ImagePlus}>
              <EvidenceList
                compact
                target={{ kind: "stock", item_id: x.id }}
                kind="stock"
                allow={s.can("stock")}
              />
            </Fold>
          )}
        </div>
        <aside className="if-stack">
          <Panel title="Operações" icon={Boxes}>
            {s.can("stock") && <Move item={x} initial="reserve" />}
            {x.serialized && (
              <Link className="if-btn" to={link("assets")}>
                Ver patrimônios
              </Link>
            )}
            <NewAsset item={x} />
            <Requisition item={x} />
            <NewItem catalog={x} />
            <Link className="if-btn" to={link("requests")}>
              Ver requisições
            </Link>
            {x.last_photo_id && (
              <FileButton id={x.last_photo_id} label="Última foto" />
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}

function DepotCard({ d }: { d: Depot }) {
  const s = useScope();
  return (
    <div className="if-stock-event if-stack">
      <div className="if-section">
        <div>
          <h3>{d.path}</h3>
          <small>
            {d.code} · {depotKinds[d.kind]} · {d.owner}
          </small>
        </div>
        <span
          className="if-chip"
          data-tone={
            !d.active
              ? undefined
              : d.expected > 0 && d.covered === d.expected
                ? "green"
                : "amber"
          }
        >
          {!d.active
            ? "Inativo"
            : !d.expected || !d.covered
              ? "Sem inventário"
              : d.covered + " de " + d.expected + " variantes conferidas"}
        </span>
      </div>
      <small>Acesso · {d.access_rule}</small>
      <div className="if-inline">
        <Label type="endereco" code={d.code} id={d.id} />
        <NewDepot parent={d} />
        {s.can("stock") && (
          <Action
            action="depot"
            title={d.active ? "Desativar" : "Ativar"}
            params={{ id: d.id, version: d.version, active: !d.active }}
            review="Conferi a situação do endereço."
          >
            <p>{d.path}</p>
            <Field label="Motivo" name="reason" maxLength={500} wide />
          </Action>
        )}
      </div>
    </div>
  );
}
export function Addresses() {
  const s = useScope(),
    id = !s.filters.tipo ? s.filters.id : undefined;
  const detail = useRead<Page<Depot>>("depots", { id }, !!id);
  if (id)
    return (
      <>
        <StockReturn
          path={s.href("materiais", { estado: "depots" })}
          label="Todos os endereços"
        />
        <Resource query={detail}>
          {({ rows: [d] }) =>
            d ? (
              <>
                <Panel title="Endereço" icon={Warehouse}>
                  <DepotCard d={d} />
                </Panel>
                {d.active && (
                  <Panel
                    title="Saldo neste endereço"
                    icon={Boxes}
                    aside={<NewCount depot={d} />}
                  >
                    <StockList depot={d} />
                  </Panel>
                )}
                <Fold title="Histórico de movimentações" icon={History}>
                  <Movements depot={d.id} />
                </Fold>
              </>
            ) : (
              <Empty title="Endereço indisponível" />
            )
          }
        </Resource>
      </>
    );
  return (
    <Panel title="Depósitos e endereços" icon={Warehouse} aside={<NewDepot />}>
      <List<Depot>
        view="depots"
        placeholder="Endereço ou responsável"
        empty="Sem depósitos cadastrados"
        filter="active"
        options={{
          "": "Todos os endereços",
          true: "Ativos",
          false: "Inativos",
        }}
      >
        {(rows) =>
          rows.map((d) => (
            <Link
              key={d.id}
              to={s.href("materiais", { estado: "depots", id: d.id })}
              className="if-row"
            >
              <div>
                <strong>{d.path}</strong>
                <small>
                  {d.code} · {depotKinds[d.kind]} · {d.owner}
                </small>
              </div>
              <span
                className="if-chip"
                data-tone={
                  d.active && d.expected > 0 && d.covered === d.expected
                    ? "green"
                    : d.active
                      ? "amber"
                      : undefined
                }
              >
                {!d.active
                  ? "Inativo"
                  : !d.expected || !d.covered
                    ? "Sem inventário"
                    : d.covered + " de " + d.expected + " conferidas"}
              </span>
              <ChevronRight size={17} />
            </Link>
          ))
        }
      </List>
    </Panel>
  );
}
function availability(a: Asset) {
  if (a.available) return "Disponível";
  if (a.condition === "fit" && a.custody === "depot") return "Reservado";
  return "Indisponível";
}
function AssetCard({ a }: { a: Asset }) {
  const s = useScope(),
    item = useRead<Page<Item>>("stock", { id: a.item_id });
  return (
    <Resource query={item}>
      {({ rows: [x] }) =>
        x ? (
          <div className="if-stack">
            <Panel
              title={a.code + " · " + a.label}
              icon={Tags}
              aside={
                <div className="if-inline">
                  <Label type="ativo" id={a.id} code={a.code} />
                  <Move item={x} asset={a} />
                </div>
              }
            >
              <div className="if-inline">
                <span
                  className="if-chip"
                  data-tone={
                    a.condition !== "fit"
                      ? "red"
                      : a.available
                        ? "green"
                        : "amber"
                  }
                >
                  {textLabel(finalConditions, a.condition)} · {availability(a)}
                </span>
                <strong>
                  {textLabel(custody, a.custody)}
                  {a.depot && " · " + a.depot}
                </strong>
              </div>
              <dl className="if-ledger">
                <div>
                  <dt>Variante</dt>
                  <dd>{x.code}</dd>
                </div>
                {a.serial && (
                  <div>
                    <dt>Série</dt>
                    <dd>{a.serial}</dd>
                  </div>
                )}
                {a.meter_type && (
                  <div>
                    <dt>Compatibilidade</dt>
                    <dd>{a.meter_type}</dd>
                  </div>
                )}
                {a.capacity != null && (
                  <div>
                    <dt>Capacidade</dt>
                    <dd>{qty(a.capacity, a.capacity_unit ?? "")}</dd>
                  </div>
                )}
                {s.can("cost") && a.value != null && (
                  <div>
                    <dt>Valor</dt>
                    <dd>{money(a.value)}</dd>
                  </div>
                )}
              </dl>
              <div className="if-inline">
                <Link
                  className="if-btn"
                  to={s.href("materiais", { tipo: "material", id: x.id })}
                >
                  Abrir variante
                </Link>
                {["field", "loan", "installed"].includes(a.custody) &&
                  s.can("coord", "audit", "stock") && (
                    <Link
                      className="if-btn"
                      to={s.href("materiais", {
                        tipo: "ativo",
                        id: a.id,
                        estado: "collection",
                      })}
                    >
                      Ver custódia
                    </Link>
                  )}
                {a.meter_type &&
                  s.can("stock", "coord", "audit", "technical") && (
                    <Link
                      className="if-btn"
                      to={s.href("energia", {
                        estado: "meters",
                        tipo: "ativo",
                        id: a.id,
                        origem: "materiais",
                      })}
                    >
                      Medidores
                    </Link>
                  )}
                {a.last_photo_id && (
                  <FileButton id={a.last_photo_id} label="Última foto" />
                )}
              </div>
            </Panel>
            <Reservations item={x} asset={a} />
            {s.can("stock", "audit") && (
              <Fold title="Fotos e arquivos" icon={ImagePlus}>
                <EvidenceList
                  compact
                  kind="stock"
                  target={{ kind: "stock", asset_id: a.id }}
                  allow={s.can("stock")}
                />
              </Fold>
            )}
            <Movements asset={a.id} />
          </div>
        ) : (
          <Empty title="Variante indisponível" />
        )
      }
    </Resource>
  );
}
export function Assets() {
  const s = useScope(),
    ctx = useTarget();
  const detail = useRead<Page<Asset>>("assets", { id: ctx.asset }, !!ctx.asset);
  if (ctx.asset)
    return (
      <>
        <StockReturn
          path={s.href("materiais", { estado: "assets" })}
          label="Todos os patrimônios"
        />
        <Resource query={detail}>
          {({ rows: [a] }) =>
            a ? <AssetCard a={a} /> : <Empty title="Patrimônio indisponível" />
          }
        </Resource>
      </>
    );
  return (
    <Panel title="Patrimônios" icon={Tags} aside={<NewAsset />}>
      <List<Asset>
        view="assets"
        placeholder="Código, série ou depósito"
        empty="Sem patrimônios cadastrados"
        filter="available"
        options={{
          "": "Todas as situações",
          true: "Disponíveis",
          false: "Indisponíveis",
        }}
        params={{ item_id: ctx.item, from: s.period.from, to: s.period.to }}
        reset={ctx.item ? ctx.clear : undefined}
      >
        {(rows) =>
          rows.map((a) => (
            <Link
              key={a.id}
              to={s.href("materiais", {
                estado: "assets",
                tipo: "ativo",
                id: a.id,
              })}
              className="if-row"
            >
              <div>
                <strong>
                  {a.code} · {a.label}
                </strong>
                <small>
                  {[a.serial, custody[a.custody], a.depot]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              <span
                className="if-chip"
                data-tone={
                  a.condition !== "fit"
                    ? "red"
                    : a.available
                      ? "green"
                      : "amber"
                }
              >
                {a.condition !== "fit"
                  ? finalConditions[a.condition]
                  : availability(a)}
              </span>
              <ChevronRight size={17} />
            </Link>
          ))
        }
      </List>
    </Panel>
  );
}
