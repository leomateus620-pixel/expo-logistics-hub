import { useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FilePlus2,
  FileText,
  HandCoins,
  Package,
  Paperclip,
  ReceiptText,
  TriangleAlert,
  Truck,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { useRead, useScope } from "../scope";
import { money, number, stamp, type Params } from "../domain";
import {
  Action,
  Empty,
  Field,
  Fold,
  Form,
  Modal,
  Pager,
  Resource,
} from "../ui";
import { Lookup } from "../rows";
import { EvidenceList } from "../Gallery";
import { PriceLines, type Price } from "./Costs";
import { priced } from "./pricing";
import "./vendors.css";

interface Context {
  work?: string;
  supplier?: string;
  name?: string;
}
interface Quote {
  id: string;
  work_id: string;
  supplier_id: string;
  work: string;
  supplier: string;
  valid_until: string;
  delivery_on: string;
  due?: string;
  expired: boolean;
  late: boolean;
  scope: string;
  terms: string;
  missing?: string;
  replacement?: string;
  document?: string;
  lines: Price[];
  freight: number;
  total: number;
  total_rows: number;
  choice?: string;
  chosen_at?: string;
  chosen_by?: string;
  order_id?: string;
}
const unitPrice = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 4,
});

function prepareQuote(input: Params) {
  const data = priced(input);
  if (!input.work_id || !input.supplier_id)
    throw Error("Escolha a obra e o fornecedor.");
  for (const [index, line] of data.lines.entries()) {
    if (
      Number(line.discount) >
      Number(line.unit_price) * Number(line.quantity) + 0.000001
    )
      throw Error(
        "Item " + (index + 1) + " · O desconto supera o valor dos itens.",
      );
  }
  return data;
}

export function AddQuote({
  work,
  supplier,
  name,
  after,
}: Context & { after?: () => void }) {
  const [open, show] = useState(false);
  return (
    <Modal
      wide
      open={open}
      onOpenChange={show}
      title="Registrar cotação"
      trigger={
        <button className="if-ven-add" type="button">
          <FilePlus2 size={17} />
          Registrar cotação
        </button>
      }
    >
      <Form
        className="if-ven-form if-ven-quote-form"
        submit="Salvar cotação"
        action="quote"
        params={{
          ...(supplier ? { supplier_id: supplier } : {}),
          ...(work ? { work_id: work } : {}),
        }}
        prepare={prepareQuote}
        after={() => {
          show(false);
          after?.();
        }}
      >
        {name && (
          <div className="if-ven-context if-span">
            <small>{supplier ? "Fornecedor" : "Obra ou serviço"}</small>
            <b>{name}</b>
          </div>
        )}
        {!supplier && (
          <Lookup name="supplier_id" view="suppliers" label="Fornecedor" />
        )}
        {!work && (
          <Lookup name="work_id" view="works" label="Obra ou serviço" />
        )}
        <h3 className="if-ven-legend">
          <FileText size={19} />
          Proposta
        </h3>
        <Field
          name="scope"
          label="Escopo ofertado"
          type="textarea"
          rows={2}
          maxLength={2000}
        />
        <Field
          name="document"
          label="Referência da proposta"
          placeholder="Número ou código"
          optional
        />
        <Field name="valid_until" label="Validade" type="date" />
        <Field name="delivery_on" label="Previsão de entrega" type="date" />
        <Field
          name="freight"
          label="Frete total (R$)"
          step={0.01}
          type="number"
          optional
        />
        <Field
          name="terms"
          label="Condições comerciais"
          type="textarea"
          rows={2}
        />
        <Field name="replacement" label="Substituições" optional />
        <Field name="missing" label="Parte do escopo em falta" optional />
        <h3 className="if-ven-legend">
          <ReceiptText size={19} />
          Itens e preços
        </h3>
        <PriceLines quote />
      </Form>
    </Modal>
  );
}

function Order({ quote: q }: { quote: Quote }) {
  return (
    <Action
      title="Registrar pedido"
      action="order"
      icon={Package}
      className="if-ven-form"
      params={{
        quote_id: q.id,
        work_id: q.work_id,
        supplier_id: q.supplier_id,
      }}
      prepare={(d) => ({
        document: d.document,
        due: d.due,
        confirmed: d.confirmed,
        quote_id: q.id,
        work_id: q.work_id,
        supplier_id: q.supplier_id,
        lines: q.lines.map((x) => ({
          item_id: d["item." + x.id],
          quote_item_id: x.id,
          quantity: x.quantity,
          unit_price: x.unit_price,
          discount: x.discount,
        })),
      })}
      review="Conferi as variantes, a proposta e a referência do pedido já autorizado."
    >
      <div className="if-ven-context if-span">
        <small>{q.work}</small>
        <b>
          {q.supplier} · {money(q.total)} com frete
        </b>
      </div>
      <Field name="document" label="Documento de origem" />
      <Field name="due" label="Prazo" type="date" value={q.delivery_on} />
      {q.lines.map((x) => (
        <div key={x.id} className="if-span">
          <Lookup
            view="stock"
            name={"item." + x.id}
            label={x.label + " · " + number(x.quantity, 3) + " " + x.unit}
            params={{ unit: x.unit }}
          />
        </div>
      ))}
    </Action>
  );
}

function Proposal({ q, bySupplier }: { q: Quote; bySupplier: boolean }) {
  const s = useScope();
  return (
    <article className="if-ven-quote" data-chosen={!!q.choice}>
      <header>
        <div className="if-section">
          <h3>{bySupplier ? q.work : q.supplier}</h3>
          {q.choice && (
            <span className="if-ven-badge" data-status="done">
              <CheckCircle2 size={15} />
              Escolhida
            </span>
          )}
        </div>
        {q.document && <small>Proposta · {q.document}</small>}
      </header>
      <div className="if-ven-total">
        <strong>{money(q.total)}</strong>
        <small>Inclui {money(q.freight)} de frete</small>
      </div>
      <div className="if-ven-dates">
        <span className={q.expired ? "if-negative" : ""}>
          <Clock size={16} /> {q.expired ? "Venceu em" : "Válida até"}{" "}
          {stamp(q.valid_until)}
        </span>
        <span className={q.late ? "if-negative" : ""}>
          {q.late ? <CalendarClock size={16} /> : <Truck size={16} />}Entrega em{" "}
          {stamp(q.delivery_on)}
        </span>
      </div>
      <div className="if-ven-scope">
        <p>{q.scope}</p>
        {q.late && (
          <p className="if-alert">
            <TriangleAlert size={17} />
            Após o prazo da obra em {stamp(q.due)}.
          </p>
        )}
        {q.missing && (
          <p className="if-alert">
            <TriangleAlert size={17} />
            {q.missing}
          </p>
        )}
        {q.replacement && (
          <p>
            <b>Substituições</b> · {q.replacement}
          </p>
        )}
      </div>
      <div className="if-ven-prices">
        {q.lines.map((x) => (
          <div key={x.id}>
            <div>
              <b>{x.label}</b>
              <small>
                {number(x.quantity, 3)} {x.unit} ×{" "}
                {unitPrice.format(x.unit_price)}
                {x.discount ? " · desconto " + money(x.discount) : ""}
              </small>
            </div>
            <b>{money(x.amount)}</b>
          </div>
        ))}
      </div>
      <p>
        <b>Condições</b> · {q.terms}
      </p>
      <footer>
        {q.choice ? (
          <div className="if-ven-choice">
            <b>
              {q.chosen_by ? "Escolha de " + q.chosen_by : "Escolha registrada"}{" "}
              · {stamp(q.chosen_at)}
            </b>
            <p>{q.choice}</p>
            {!q.order_id && !q.expired && <Order quote={q} />}
            {q.order_id && (
              <Link
                className="if-text"
                to={s.href("materiais", {
                  estado: "orders",
                  id: q.order_id,
                  origem: bySupplier ? "fornecedores" : undefined,
                })}
              >
                Ver pedido
                <ArrowRight size={16} />
              </Link>
            )}
          </div>
        ) : (
          s.can("coord") &&
          !q.expired && (
            <Action
              title="Escolher proposta"
              action="order_choice"
              params={{ id: q.id }}
              icon={HandCoins}
              className="if-ven-form"
              review="Revisei o escopo. A escolha registra a decisão interna sem contratar ou pagar."
            >
              <div className="if-ven-context if-span">
                <small>{q.work}</small>
                <b>
                  {q.supplier} · {money(q.total)}
                </b>
              </div>
              <Field
                name="reason"
                label="Justificativa da escolha"
                type="textarea"
                maxLength={600}
              />
            </Action>
          )
        )}
        <Fold title="Proposta e arquivos" icon={Paperclip}>
          <EvidenceList
            compact
            kind="quote"
            target={{
              quote_id: q.id,
              work_id: q.work_id,
              supplier_id: q.supplier_id,
              kind: "quote",
            }}
          />
        </Fold>
      </footer>
    </article>
  );
}

const fingerprint = (q: Quote) =>
  JSON.stringify(
    q.lines
      .map((x) => [
        x.label.trim().toLocaleLowerCase("pt-BR"),
        x.quantity,
        x.unit,
      ])
      .sort(),
  );
const pageSize = 6;
export function Quotes({ work, supplier, name }: Context) {
  const s = useScope(),
    [offset, set] = useState(0);
  const q = useRead<Quote[]>(
    "quotes",
    { work_id: work, supplier_id: supplier, offset, limit: pageSize },
    s.can("cost"),
  );
  if (!s.can("cost")) return null;
  return (
    <div className="if-stack if-ven-quotes">
      <div className="if-section">
        <h3>{work ? "Propostas por custo total" : "Propostas por frente"}</h3>
        <AddQuote
          work={work}
          supplier={supplier}
          name={name}
          after={() => set(0)}
        />
      </div>
      <Resource query={q}>
        {(rows) => (
          <>
            {work && new Set(rows.map(fingerprint)).size > 1 && (
              <p className="if-alert">
                <TriangleAlert size={17} />
                Itens, quantidades ou unidades diferentes. Confira o escopo
                antes de comparar os totais.
              </p>
            )}
            {rows.length ? (
              <div className="if-ven-grid">
                {rows.map((x) => (
                  <Proposal key={x.id} q={x} bySupplier={!!supplier} />
                ))}
              </div>
            ) : (
              <Empty title="Sem propostas para este escopo" />
            )}
            <Pager
              offset={offset}
              set={set}
              total={rows[0]?.total_rows ?? 0}
              limit={pageSize}
            />
          </>
        )}
      </Resource>
    </div>
  );
}
