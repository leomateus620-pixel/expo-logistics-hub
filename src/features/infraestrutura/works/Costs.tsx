import { priced } from "./pricing";
import { useState } from "react";
import {
  Banknote,
  BookOpen,
  Calculator,
  FileText,
  ReceiptText,
  Split,
  Undo2,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { money, number, stamp, textLabel, type Params } from "../domain";
import { useRead, useScope } from "../scope";
import { Action, Field, Fold, Pager, Panel, Resource } from "../ui";
import { Lines, Lookup } from "../rows";
import { EvidenceList } from "../Gallery";
const origin = {
  expense: "Despesa direta",
  receipt: "Recebimento",
  allocation: "Apropriação",
  reverse: "Estorno",
  return: "Devolução",
  historical: "Histórico",
};
export interface Amount {
  label: string;
  amount: number;
}
export interface Price extends Amount {
  id: string;
  unit: string;
  quantity: number;
  discount: number;
  freight?: number;
  unit_price: number;
}
interface Reference {
  work_id?: string;
  request_id?: string;
}
interface Budget extends Reference {
  id: string;
  kind: "study" | "approved";
  version: number;
  pos: number;
  amount: number;
  competence: string;
  source: string;
  reason: string;
  lines: Price[];
}
interface Commitment extends Reference, Amount {
  id: string;
  source: string;
  document?: string;
  competence: string;
  supplier?: string;
  outstanding: number;
  ordered: boolean;
}
export interface Entry extends Amount {
  id: string;
  source_key: string;
  document?: string;
  competence: string;
  supplier?: string;
  request_id?: string;
  wid?: string;
  origin: string;
  discipline?: string;
  center?: string;
  work?: string;
  available: number;
  reversed: boolean;
  allocated: number;
}
export interface Financial {
  study: number | null;
  approved: number | null;
  executed: number;
  committed: number;
  balance: number | null;
  free: number | null;
  by_discipline: Amount[];
  by_center: Amount[];
  by_supplier: Amount[];
  budgets: Budget[];
  commitments: Commitment[];
  lines: Entry[];
  lines_count: number;
  ledger: Entry[];
}
export function PriceLines({
  quote = false,
  initial,
}: {
  quote?: boolean;
  initial?: Params[];
}) {
  const [total, set] = useState<number>();
  return (
    <>
      <Lines
        legend="Item"
        add="Adicionar item"
        prefix="price"
        duplicate
        max={200}
        initial={initial}
        onChange={(rows) =>
          set(
            rows.reduce(
              (a, x) =>
                a +
                Math.round(
                  (Number(x.quantity || 0) * Number(x.unit_price || 0) +
                    Number(x.freight || 0) -
                    Number(x.discount || 0)) *
                    100,
                ) /
                  100,
              0,
            ),
          )
        }
      >
        {(name, v) => (
          <>
            <Field
              label="Descrição do item"
              name={name("label")}
              value={String(v.label ?? "")}
            />
            <Field
              label="Unidade"
              name={name("unit")}
              value={String(v.unit ?? "")}
              maxLength={16}
            />
            <Field
              label="Quantidade"
              name={name("quantity")}
              value={String(v.quantity ?? "")}
              min={0.001}
              step={0.001}
              type="number"
            />
            <Field
              label="Preço unitário (R$)"
              name={name("unit_price")}
              value={String(v.unit_price ?? "")}
              type="number"
              step={0.0001}
            />
            <Field
              label="Desconto (R$)"
              name={name("discount")}
              value={String(v.discount ?? "")}
              optional
              type="number"
              step={0.01}
            />
            {!quote && (
              <Field
                label="Frete (R$)"
                name={name("freight")}
                value={String(v.freight ?? "")}
                optional
                type="number"
                step={0.01}
              />
            )}
          </>
        )}
      </Lines>
      {total != null && (
        <p className="if-span" aria-live="polite">
          Prévia {quote ? "sem frete" : "dos itens"} · <b>{money(total)}</b>
        </p>
      )}
    </>
  );
}
function Version({
  target,
  previous,
}: {
  target: Reference;
  previous?: Budget;
}) {
  return (
    <Action
      title={previous ? "Revisar orçamento" : "Novo orçamento"}
      icon={Calculator}
      action="budget"
      params={{ ...target }}
      prepare={priced}
      button="Gravar versão"
      review="Conferi os valores e a situação desta versão."
    >
      <Field
        name="kind"
        label="Situação"
        options={{ study: "Em estudo", approved: "Referência aprovada" }}
        value={previous?.kind ?? "study"}
      />
      <Field label="Competência" name="competence" type="date" />
      <Field
        label="Origem da referência"
        name="source"
        value={previous?.source}
      />
      <Field label="Motivo desta versão" name="reason" />
      <PriceLines initial={previous?.lines.map((line) => ({ ...line }))} />
    </Action>
  );
}
function Register({
  target,
  obligation,
  expense = false,
}: {
  target: Reference;
  obligation?: Commitment;
  expense?: boolean;
}) {
  return (
    <Action
      title={
        expense
          ? obligation
            ? "Reconhecer gasto"
            : "Registrar gasto"
          : "Novo compromisso"
      }
      action={expense ? "expense" : "commitment"}
      icon={expense ? ReceiptText : BookOpen}
      params={{ ...target, commitment_id: obligation?.id }}
      review={
        expense
          ? "Conferi a origem e o valor líquido."
          : "Conferi a obrigação ainda em aberto."
      }
    >
      {expense && !obligation && (
        <p className="if-span">
          Para uma compra de material, registre o recebimento em Materiais. O
          gasto é reconhecido lá.
        </p>
      )}
      <Field name="label" label="Descrição" value={obligation?.label} wide />
      <Field
        name="amount"
        label="Valor (R$)"
        type="number"
        step={0.01}
        min={0.01}
        max={obligation?.outstanding}
        value={obligation?.outstanding}
      />
      <Field name="competence" label="Competência" type="date" />
      <Field
        name="source"
        label="Identificação única de origem"
        hint="Use a referência do lançamento no documento de origem."
      />
      <Field name="document" label="Documento" optional />
      <Lookup view="suppliers" label="Fornecedor" name="supplier_id" optional />
    </Action>
  );
}
function Allocate({ item }: { item: Entry }) {
  const s = useScope(),
    [dest, select] = useState(s.id);
  return (
    <Action
      title="Ratear"
      icon={Split}
      action="allocate"
      params={{ id: item.id }}
      review="Conferi a destinação sem gerar uma nova despesa."
    >
      <b className="if-span">
        {item.label} · {money(item.available)} a apropriar
      </b>
      <Field
        name="destination"
        label="Edição de destino"
        value={dest}
        options={s.choices
          .filter(
            (c) => c.project_id === s.project_id && c.rights.includes("cost"),
          )
          .map((c) => ({ id: c.id, label: String(c.edition) }))}
        onChange={(v) => select(v || s.id)}
      />
      <Lookup
        view="works"
        key={dest}
        context={dest}
        name="work_id"
        label="Obra"
      />
      <Field
        name="amount"
        label="Valor (R$)"
        type="number"
        step={0.01}
        min={0.01}
        max={item.available}
      />
      <Field name="reason" label="Critério do rateio" />
    </Action>
  );
}
export function Balances({ data: d }: { data: Financial }) {
  return (
    <dl className="if-ledger">
      {[
        ["Em estudo", d.study],
        ["Aprovado", d.approved],
        ["Executado", d.executed],
        ["Saldo", d.balance],
        ["Comprometido", d.committed],
        ["Após compromissos", d.free],
      ].map(([name, v]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd className={Number(v) < 0 ? "if-negative" : ""}>
            {v == null ? "Sem referência" : money(Number(v))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function Amounts({ rows }: { rows: Amount[] }) {
  return (
    <div className="if-rows">
      {rows.map((x) => (
        <div key={x.label} className="if-section">
          <span>{x.label}</span>
          <strong>{money(x.amount)}</strong>
        </div>
      ))}
    </div>
  );
}
export default function Costs({ target = {} }: { target?: Reference }) {
  const s = useScope(),
    [offset, set] = useState(0);
  const data = useRead<Financial>(
    "costs",
    { ...s.period, ...target, offset },
    s.can("cost"),
  );
  if (!s.can("cost")) return null;
  return (
    <Panel title="Orçamento e execução" icon={Banknote}>
      <Resource query={data}>
        {(d) => (
          <>
            <Balances data={d} />
            <small>
              Valores em reais · competência do gasto e referência vigente até o
              corte.
            </small>
            <div className="if-actions">
              <Version target={target} />
              <Register target={target} />
              <Register target={target} expense />
            </div>
            {!!d.budgets.length && (
              <Fold
                title={"Versões do orçamento (" + d.budgets.length + ")"}
                icon={Calculator}
              >
                {d.budgets.map((b) => (
                  <div key={b.id} className="if-stretch">
                    <div className="if-section">
                      <strong>
                        {b.kind === "approved" ? "Referência" : "Estudo"} v
                        {b.version} {b.pos === 1 ? "· vigente" : ""}
                      </strong>
                      <b>{money(b.amount)}</b>
                    </div>
                    <small>
                      {stamp(b.competence)} · {b.source} · {b.reason}
                    </small>
                    {b.lines.map((p) => (
                      <div key={p.id} className="if-row">
                        <div>
                          <strong>{p.label}</strong>
                          <small>
                            {number(p.quantity, 3)} {p.unit} ×{" "}
                            {money(p.unit_price)} · desconto {money(p.discount)}{" "}
                            · frete {money(p.freight)}
                          </small>
                        </div>
                        <strong>{money(p.amount)}</strong>
                      </div>
                    ))}
                    {b.pos === 1 && (
                      <Version
                        previous={b}
                        target={{
                          work_id: b.work_id,
                          request_id: b.request_id,
                        }}
                      />
                    )}
                  </div>
                ))}
              </Fold>
            )}
            {!!d.commitments.length && (
              <Fold title="Compromissos" icon={BookOpen}>
                {d.commitments.map((k) => (
                  <div key={k.id} className="if-row">
                    <div>
                      <strong>
                        {k.label} · {money(k.outstanding)} em aberto
                      </strong>
                      <small>
                        {stamp(k.competence)} · {k.supplier} · {k.source}
                      </small>
                    </div>
                    {k.ordered && (
                      <Link
                        className="if-btn"
                        to={s.href("materiais", { estado: "orders" })}
                      >
                        Abrir entregas
                      </Link>
                    )}
                    {!k.ordered && k.outstanding > 0 && (
                      <Register
                        expense
                        obligation={k}
                        target={{
                          work_id: k.work_id,
                          request_id: k.request_id,
                        }}
                      />
                    )}
                  </div>
                ))}
              </Fold>
            )}
            {!!d.lines_count && (
              <Fold
                title={"Gasto reconhecido (" + d.lines_count + ")"}
                icon={ReceiptText}
              >
                {d.lines.map((x, index) => (
                  <div className="if-row" key={x.id + index}>
                    <div>
                      <strong>{x.label}</strong>
                      <small>
                        {stamp(x.competence)} · {textLabel(origin, x.origin)}{" "}
                        {x.supplier} {x.document}
                      </small>
                      {x.work && (
                        <Link className="if-text" to={s.href("obras/" + x.wid)}>
                          {x.work}
                        </Link>
                      )}
                      {x.request_id &&
                        s.can("central", "technical", "audit") && (
                          <Link
                            className="if-text"
                            to={s.href("demandas/" + x.request_id)}
                          >
                            Abrir demanda
                          </Link>
                        )}
                    </div>
                    <b>{money(x.amount)}</b>
                  </div>
                ))}
                <Pager
                  limit={250}
                  set={set}
                  total={d.lines_count}
                  offset={offset}
                />
                <h3>Por disciplina</h3>
                <Amounts rows={d.by_discipline} />
                <h3>Por centro de custo</h3>
                <Amounts rows={d.by_center} />
                <h3>Por fornecedor</h3>
                <Amounts rows={d.by_supplier} />
              </Fold>
            )}
            {!!d.ledger.length && (
              <Fold title="Ratear ou estornar" icon={Split}>
                {d.ledger
                  .filter((x) => x.amount > 0)
                  .map((x) => (
                    <div key={x.id} className="if-row">
                      <div>
                        <b>
                          {x.label} · {money(x.amount)}
                        </b>
                        <small>
                          {x.source_key} ·{" "}
                          {x.reversed
                            ? "Estornado"
                            : money(x.allocated) + " apropriados"}
                        </small>
                      </div>
                      {!x.reversed && x.available > 0 && <Allocate item={x} />}
                      {!x.reversed && x.origin === "expense" && (
                        <Action
                          title="Estornar"
                          icon={Undo2}
                          action="reverse_cost"
                          params={{ id: x.id }}
                          review={
                            "Confirmo o estorno integral de " +
                            money(x.amount) +
                            "."
                          }
                        >
                          <Field name="reason" label="Motivo" wide />
                          <Field
                            name="competence"
                            label="Competência"
                            type="date"
                          />
                        </Action>
                      )}
                    </div>
                  ))}
              </Fold>
            )}
            <Fold title="Comprovantes" icon={FileText}>
              <EvidenceList
                kind="cost"
                target={{ ...target, kind: "cost" }}
                compact
              />
            </Fold>
          </>
        )}
      </Resource>
    </Panel>
  );
}
