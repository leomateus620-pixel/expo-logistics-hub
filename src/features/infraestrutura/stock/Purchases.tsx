import { rowData } from "../forms";
import { useState } from "react";
import {
  Boxes,
  Check,
  ClipboardList,
  FileCheck2,
  PackageCheck,
  PackageOpen,
  Plus,
  ShoppingCart,
  Truck,
  Undo2,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { money, stamp, type Params } from "../domain";
import { useScope } from "../scope";
import { Action, Field, Fold, Form, Modal, Panel } from "../ui";
import { Lines, Lookup } from "../rows";
import { EvidenceList } from "../Gallery";
import { Quotes } from "../works/Quotes";
import { AssetFields, Requisition } from "./Create";
import {
  Depots,
  Destinations,
  List,
  Quantity,
  TargetFields,
  Units,
  Variants,
} from "./parts";
import { useLineDraft, useTarget } from "./hooks";
import {
  contextTarget,
  orderStates,
  qty,
  requestPhases,
  type GoodsReceipt,
  type Need,
  type Order,
  type OrderLine,
} from "./model";

const assetKeys = ["code", "serial", "meter_type", "capacity", "capacity_unit"];
const orderKeys = ["item_id", "quantity", "unit_price", "discount", "freight"];
function PriceLine({
  need: n,
  name,
  values: v = {},
}: {
  need?: Need;
  name: (x: string) => string;
  values?: Params;
}) {
  return (
    <>
      {n ? (
        <p>
          {n.code} · {n.label} · {qty(n.quantity - n.ordered, n.unit)} ainda sem
          pedido
        </p>
      ) : (
        <Variants name={name("item_id")} value={String(v.item_id ?? "")} />
      )}
      <Field
        type="number"
        step={0.001}
        min={0.001}
        name={name("quantity")}
        label={"Quantidade" + (n ? " (" + n.unit + ")" : "")}
        value={
          v.quantity == null
            ? n
              ? n.quantity - n.ordered
              : undefined
            : String(v.quantity)
        }
        max={n ? n.quantity - n.ordered : undefined}
      />
      <Field
        type="number"
        name={name("unit_price")}
        label="Custo unitário (R$)"
        step={0.0001}
        value={String(v.unit_price ?? "")}
      />
      <Field
        type="number"
        name={name("discount")}
        label="Desconto (R$)"
        step={0.01}
        optional
        value={String(v.discount ?? "")}
      />
      <Field
        type="number"
        name={name("freight")}
        label="Frete da linha (R$)"
        step={0.01}
        optional
        value={String(v.freight ?? "")}
      />
    </>
  );
}
function Buy({ need: n }: { need?: Need }) {
  const s = useScope(),
    [open, show] = useState(false);
  const origin = contextTarget(s.filters),
    draft = useLineDraft("line", orderKeys);
  const title = n ? "Gerar pedido" : "Novo pedido";
  if (!s.can("cost") || (n && (n.phase === "plan" || n.ordered >= n.quantity)))
    return null;
  const prepare = (d: Params) => {
    const lines = rowData(d, "line", orderKeys);
    if (n) {
      lines[0] = { ...lines[0], item_id: n.item_id, requisition_id: n.id };
      d.work_id = n.work_id;
      d.request_id = n.request_id;
    }
    if (
      lines.some(
        (line) =>
          !line.item_id ||
          Number(line.discount || 0) >
            Number(line.quantity) * Number(line.unit_price),
      )
    )
      throw Error("Confira a variante e o desconto de cada linha.");
    return { ...d, lines };
  };
  return (
    <Modal
      title={title}
      wide
      open={open}
      onOpenChange={show}
      trigger={
        <button type="button" className="if-primary">
          <ShoppingCart size={17} />
          {title}
        </button>
      }
    >
      <Form
        action="order"
        submit="Registrar pedido"
        draftKey={"order." + (n?.id || s.filters.id || "new")}
        onDraft={draft.onDraft}
        review="Conferi os valores e a referência da compra autorizada. O registro é interno."
        prepare={prepare}
        after={(result) => {
          show(false);
          s.navigate(s.href("materiais", { estado: "orders", id: result.id }));
        }}
      >
        <Lookup name="supplier_id" view="suppliers" label="Fornecedor" />
        <Field name="document" label="Documento de origem" />
        <Field name="due" label="Previsão de entrega" type="date" />
        {!n && <TargetFields initial={origin} />}
        {n ? (
          <PriceLine need={n} name={(key) => "line.0." + key} />
        ) : (
          <Lines
            key={draft.round}
            legend="Item"
            add="Adicionar item"
            prefix="line"
            max={200}
            initial={draft.initial}
          >
            {(name, v) => <PriceLine name={name} values={v} />}
          </Lines>
        )}
      </Form>
    </Modal>
  );
}
export function Requests() {
  const s = useScope(),
    ctx = useTarget();
  return (
    <>
      <Panel
        title="Requisições"
        icon={ClipboardList}
        aside={
          <Requisition work_id={ctx.work_id} request_id={ctx.request_id} />
        }
      >
        <List<Need>
          view="requisitions"
          params={{
            work_id: ctx.work_id,
            request_id: ctx.request_id,
            item_id: ctx.item,
          }}
          reset={ctx.focused ? ctx.clear : undefined}
          placeholder="Material ou obra"
          options={{ "": "Todas as etapas", ...requestPhases }}
          filter="phase"
          empty="Sem requisições registradas"
        >
          {(rows) =>
            rows.map((n) => (
              <article className="if-stack if-stock-event" key={n.id}>
                <div className="if-section">
                  <h3>
                    {n.code} · {n.label}
                  </h3>
                  <span
                    className="if-chip"
                    data-tone={n.outstanding > 0 ? "amber" : "green"}
                  >
                    {n.outstanding > 0 ? requestPhases[n.phase] : "Atendida"}
                  </span>
                </div>
                <p>{n.reason}</p>
                {n.needed_on && (
                  <small>Necessário em {stamp(n.needed_on)}</small>
                )}
                <dl className="if-ledger">
                  {[
                    ["Necessidade", n.quantity],
                    ["Pedido", n.ordered],
                    ["Recebido", n.received],
                    ["Falta suprir", n.outstanding],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{qty(Number(v), n.unit)}</dd>
                    </div>
                  ))}
                </dl>
                <Destinations {...n} />
                <div className="if-inline">
                  {n.phase === "plan" && s.can("stock", "coord") && (
                    <Action
                      title="Requisitar"
                      action="requisition"
                      params={{
                        id: n.id,
                        version: n.version,
                        phase: "request",
                      }}
                      icon={Check}
                      primary
                    >
                      <p>
                        {n.code} · {qty(n.quantity, n.unit)}
                      </p>
                      <Field
                        name="reason"
                        label="Motivo"
                        maxLength={500}
                        wide
                      />
                    </Action>
                  )}
                  <Buy need={n} />
                  <Link
                    className="if-btn"
                    to={s.href("materiais", {
                      tipo: "material",
                      id: n.item_id,
                    })}
                  >
                    Ver saldo
                  </Link>
                  {n.ordered > 0 &&
                    s.can("coord", "stock", "cost", "audit") && (
                      <Link
                        className="if-btn"
                        to={s.href("materiais", {
                          tipo: "material",
                          id: n.item_id,
                          estado: "orders",
                        })}
                      >
                        Pedidos do material
                      </Link>
                    )}
                </div>
              </article>
            ))
          }
        </List>
      </Panel>
      {ctx.work_id && s.can("cost") && (
        <Fold title="Cotações da obra" icon={ClipboardList}>
          <Quotes work={ctx.work_id} />
        </Fold>
      )}
    </>
  );
}
function Receive({ line: x }: { line: OrderLine }) {
  const [open, show] = useState(false);
  const prepare = (d: Params) => {
    if (x.serialized) {
      const assets = rowData(d, "asset", assetKeys);
      if (assets.length !== Number(d.quantity))
        throw Error("Cadastre um patrimônio para cada unidade recebida.");
      return { ...d, assets };
    }
    return d;
  };
  return (
    <Modal
      title="Receber material"
      trigger={
        <button type="button" className="if-primary">
          <PackageCheck size={17} />
          Receber
        </button>
      }
      open={open}
      onOpenChange={show}
      wide={x.serialized}
    >
      <Form
        action="receive"
        params={{ order_item_id: x.id }}
        submit="Confirmar recebimento"
        review="Conferi a entrega e a quantidade apta a entrar no saldo."
        prepare={prepare}
        after={() => show(false)}
        draftKey={"receive." + x.id}
      >
        <p>
          {x.code} · {x.label} · {qty(x.outstanding, x.unit)} por receber
        </p>
        <Depots label="Endereço de entrada" />
        <Field name="document" label="Documento de entrega" />
        <Field
          name="quantity"
          type="number"
          label={"Recebido (" + x.unit + ")"}
          max={x.outstanding}
          min={x.serialized ? 1 : 0.001}
          step={x.serialized ? 1 : 0.001}
          value={x.outstanding}
        />
        <Field name="lot_code" label="Lote de compra" optional />
        {x.serialized && (
          <Lines
            legend="Unidade"
            prefix="asset"
            add="Adicionar patrimônio"
            max={Math.min(x.outstanding, 500)}
          >
            {(name, v) => <AssetFields name={name} v={v} />}
          </Lines>
        )}
      </Form>
    </Modal>
  );
}
function PurchaseReturn({
  receipt: r,
  line: x,
}: {
  receipt: GoodsReceipt;
  line: OrderLine;
}) {
  const [depot, pick] = useState(r.depot_id);
  return (
    <Action
      title="Devolver ao fornecedor"
      icon={Undo2}
      action="return_purchase"
      params={{ id: r.id }}
      button="Confirmar devolução"
      review="Conferi o lote, a quantidade e o estorno vinculado à entrega."
    >
      <p>
        {x.code} · {r.document} · {qty(r.quantity - r.returned, x.unit)}
      </p>
      <Depots
        label="Endereço de saída"
        value={r.depot_id}
        onPick={(d) => pick(d?.id ?? "")}
      />
      {x.serialized && <Units item={x.item_id} depot={depot} />}
      <Quantity
        max={r.quantity - r.returned}
        one={x.serialized}
        label={"Quantidade (" + x.unit + ")"}
      />
      <Field
        label="Condição"
        name="prior"
        options={{
          fit: "Apto",
          inspection: "Em vistoria",
          damaged: "Avariado",
        }}
      />
      <Field name="document" label="Documento de devolução" />
      <Field name="reason" label="Motivo" type="textarea" maxLength={500} />
    </Action>
  );
}
function Line({ line: x }: { line: OrderLine }) {
  const s = useScope();
  return (
    <article className="if-stack if-goods">
      <div className="if-section">
        <h3>
          {x.code} · {x.label}
        </h3>
        {x.amount != null && s.can("cost") && <b>{money(x.amount)}</b>}
      </div>
      <dl className="if-ledger">
        <div>
          <dt>Pedido</dt>
          <dd>{qty(x.quantity, x.unit)}</dd>
        </div>
        <div>
          <dt>Recebido líquido</dt>
          <dd>{qty(x.received, x.unit)}</dd>
        </div>
        <div>
          <dt>Por receber</dt>
          <dd>{qty(x.outstanding, x.unit)}</dd>
        </div>
      </dl>
      <div className="if-inline">
        {s.can("stock") && x.outstanding > 0 && <Receive line={x} />}
        <Link
          className="if-btn"
          to={s.href("materiais", { tipo: "material", id: x.item_id })}
        >
          <Boxes size={17} />
          Ver saldo
        </Link>
      </div>
      {x.receipts.length > 0 && (
        <Fold title={"Entregas · " + x.receipts.length} icon={Truck}>
          {x.receipts.map((r) => (
            <section className="if-stack if-stock-event" key={r.id}>
              <div>
                <h3>
                  {r.document} · {qty(r.quantity, x.unit)}
                </h3>
                <small>
                  {stamp(r.at)}
                  {r.lot_code && " · Lote " + r.lot_code}
                </small>
              </div>
              {r.returned > 0 && (
                <p>Devolvido ao fornecedor · {qty(r.returned, x.unit)}</p>
              )}
              {s.can("stock") && r.quantity > r.returned && (
                <div>
                  <PurchaseReturn line={x} receipt={r} />
                </div>
              )}
              {s.can("cost") && (
                <Fold title="Comprovante" icon={FileCheck2}>
                  <EvidenceList
                    compact
                    target={{ kind: "receipt", receipt_id: r.id }}
                    kind="receipt"
                  />
                </Fold>
              )}
            </section>
          ))}
        </Fold>
      )}
    </article>
  );
}
export function Orders() {
  const s = useScope(),
    ctx = useTarget(),
    id = !s.filters.tipo ? s.filters.id : undefined;
  const params = {
    id,
    item_id: ctx.item,
    work_id: ctx.work_id,
    request_id: ctx.request_id,
    sector: s.filters.setor,
  };
  return (
    <Panel
      title="Pedidos e entregas"
      icon={Truck}
      aside={
        <div className="if-inline">
          {id && (
            <button type="button" onClick={ctx.clear}>
              Ver todos
            </button>
          )}
          <Buy />
        </div>
      }
    >
      <List<Order>
        view="orders"
        params={params}
        placeholder="Documento, fornecedor ou obra"
        options={{ "": "Todas as entregas", ...orderStates }}
        reset={id || ctx.focused ? ctx.clear : undefined}
        empty="Sem pedidos registrados"
      >
        {(rows) =>
          rows.map((o) => (
            <article key={o.id} className="if-stack if-stock-event">
              <div className="if-section">
                <h3>{o.supplier}</h3>
                <span
                  className="if-chip"
                  data-tone={o.late ? "red" : o.open ? "amber" : "green"}
                >
                  {o.late ? "Em atraso" : o.open ? "Pendente" : "Recebido"}
                </span>
              </div>
              <p>
                {o.document} · Entrega até {stamp(o.due)}
              </p>
              <Destinations {...o} />
              <Fold
                icon={PackageOpen}
                title={"Conferir itens · " + o.lines.length}
                open={!!id || rows.length === 1}
              >
                {o.lines.map((line) => (
                  <Line key={line.id} line={line} />
                ))}
              </Fold>
              {s.can("cost") && (
                <Fold title="Documentos do pedido" icon={FileCheck2}>
                  <EvidenceList
                    compact
                    target={{ kind: "order", order_id: o.id }}
                    kind="order"
                  />
                </Fold>
              )}
              <div>
                <Link
                  className="if-text"
                  to={s.href("fornecedores", { id: o.supplier_id })}
                >
                  Abrir fornecedor
                </Link>
              </div>
            </article>
          ))
        }
      </List>
    </Panel>
  );
}
