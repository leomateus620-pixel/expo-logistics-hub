import { rowData } from "../forms";
import { useState } from "react";
import {
  FileCheck2,
  FileText,
  HandCoins,
  History,
  Images,
  PackageCheck,
  PackageOpen,
  Plus,
  Undo2,
  XCircle,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { stamp, type Page, type Params } from "../domain";
import { useRead, useScope } from "../scope";
import {
  Action,
  Empty,
  Field,
  Fold,
  Form,
  Modal,
  Panel,
  Resource,
} from "../ui";
import { Lines } from "../rows";
import { EvidenceList, FileButton, FilePicker } from "../Gallery";
import { Templates } from "../documents/Templates";
import { savePDF } from "../documents/output";
import { useFilePipeline } from "../documents/pipeline";
import { Movements } from "./Moves";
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
  conditions,
  contextTarget,
  loanStates,
  qty,
  type Item,
  type Loan,
  type LoanList,
} from "./model";
import { loanDocument } from "./loanDocument";

const loanKeys = ["item_id", "depot_id", "quantity", "asset_id", "notes"];
type Fields = { name: (key: string) => string; v: Params };
function LoanItem({ name, v }: { name: (key: string) => string; v: Params }) {
  const [selected, pick] = useState<Item>();
  const id = String(v.item_id ?? ""),
    addr = String(v.depot_id ?? "");
  const source = useRead<Page<Item>>(
    "stock",
    { id },
    !!id && selected?.id !== id,
  );
  const item = selected?.id === id ? selected : source.value?.rows[0];
  const pos = item?.addresses.find((p) => p.depot_id === addr);
  return (
    <>
      <Variants name={name("item_id")} value={id} onPick={pick} />
      <Depots label="Origem" name={name("depot_id")} value={addr} />
      {item?.kind === "consumable" && (
        <p role="alert" className="if-alert">
          Consumíveis devem ser aplicados ou enviados a campo.
        </p>
      )}
      {pos && (
        <p className="if-hint">
          Livre no endereço · {qty(pos.free, item!.unit)}
        </p>
      )}
      {item?.serialized && (
        <Units
          item={item.id}
          depot={addr}
          name={name("asset_id")}
          value={String(v.asset_id ?? "")}
        />
      )}
      <Quantity
        name={name("quantity")}
        item={item}
        one={item?.serialized}
        value={String(v.quantity ?? "")}
      />
      <Field
        name={name("notes")}
        label="Condição na saída"
        optional
        value={String(v.notes ?? "")}
      />
    </>
  );
}
function NewLoan() {
  const s = useScope(),
    [open, show] = useState(false);
  const drafts = useLineDraft("line", loanKeys);
  if (!s.can("stock")) return null;
  return (
    <Modal
      title="Novo empréstimo"
      open={open}
      onOpenChange={show}
      wide
      trigger={
        <button className="if-primary" type="button">
          <Plus size={17} />
          Novo empréstimo
        </button>
      }
    >
      <Form
        action="loan"
        draftKey={"loan." + (s.filters.id ?? "new")}
        onDraft={drafts.onDraft}
        submit="Reservar e preparar termo"
        prepare={(d) => {
          const lines = rowData(d, "line", loanKeys);
          return { ...d, lines };
        }}
        after={(r) => {
          show(false);
          s.navigate(
            s.href("materiais/emprestimos/" + r.id, {
              ...s.filters,
              estado: "loans",
            }),
          );
        }}
      >
        <Field name="borrower" label="Empresa ou pessoa que recebe" wide />
        <Field name="recipient" label="Responsável pela retirada" />
        <Field name="contact" label="Contato" />
        <Field
          name="purpose"
          label="Finalidade"
          type="textarea"
          rows={2}
          maxLength={800}
        />
        <Field name="due_at" label="Devolução prevista" type="datetime-local" />
        <TargetFields initial={contextTarget(s.filters)} location />
        <Lines
          key={drafts.round}
          legend="Item"
          add="Adicionar item"
          prefix="line"
          initial={drafts.initial}
        >
          {(name, v) => <LoanItem name={name} v={v} />}
        </Lines>
        <p className="if-hint">
          A saída só é registrada após conferir a entrega e o termo aceito.
        </p>
      </Form>
    </Modal>
  );
}
function Status({ loan: x }: { loan: LoanList }) {
  return (
    <span
      className="if-chip"
      data-tone={
        x.overdue
          ? "red"
          : x.state === "closed"
            ? "green"
            : x.state === "draft"
              ? "amber"
              : undefined
      }
    >
      {x.overdue ? "Devolução vencida" : loanStates[x.state]}
    </span>
  );
}
function LoanIndex() {
  const s = useScope(),
    ctx = useTarget();
  const params = contextTarget(s.filters);
  return (
    <>
      <Panel title="Empréstimos" icon={PackageOpen} aside={<NewLoan />}>
        <List<LoanList>
          view="loans"
          params={{ ...params }}
          placeholder="Termo, empresa ou responsável"
          options={{
            "": "Todos os empréstimos",
            overdue: "Devolução vencida",
            ...loanStates,
          }}
          empty="Sem empréstimos"
          reset={ctx.focused ? ctx.clear : undefined}
        >
          {(rows) => (
            <div className="if-rows">
              {rows.map((x) => (
                <Link
                  key={x.id}
                  className="if-row"
                  to={s.href("materiais/emprestimos/" + x.id, {
                    ...s.filters,
                    estado: "loans",
                  })}
                >
                  <div>
                    <strong>{x.borrower}</strong>
                    <small>
                      {x.code} · {x.recipient}
                    </small>
                  </div>
                  <small>Até {stamp(x.due_at)}</small>
                  <Status loan={x} />
                </Link>
              ))}
            </div>
          )}
        </List>
      </Panel>
      <Templates kind="loan" />
    </>
  );
}
function Issue({ loan: x }: { loan: Loan }) {
  const [open, show] = useState(false),
    [file, choose] = useState<File>();
  const [checked, pin] = useState<string>();
  const stage = useFilePipeline();
  const valid = checked && checked === x.template?.id;
  const toggle = (v: boolean) => {
    show(v);
    pin(x.template?.id);
    choose(undefined);
  };
  return !x.template?.approved_at ? (
    <p className="if-alert">
      Sem modelo homologado. A entrega aguarda a aprovação do termo.
    </p>
  ) : (
    <Modal
      title="Confirmar entrega"
      open={open}
      onOpenChange={toggle}
      trigger={
        <button type="button" className="if-primary">
          <PackageCheck size={17} />
          Confirmar entrega
        </button>
      }
    >
      <Form
        action="issue_loan"
        params={{ id: x.id, version: x.version, template_id: checked }}
        submit="Efetivar saída"
        disabled={!valid}
        review="Conferi os itens, o destinatário e o aceite desta versão do termo."
        prepare={async (d) => {
          if (!file || file.type !== "application/pdf")
            throw Error("Selecione o PDF do termo aceito.");
          return {
            ...d,
            file_id: await stage.upload(
              file,
              "loan",
              "Termo aceito · " + x.code,
              { loan_id: x.id },
            ),
          };
        }}
        after={() => toggle(false)}
      >
        <strong className="if-span">
          {x.code} · {x.borrower}
        </strong>
        <p>
          {x.recipient} · Devolução até {stamp(x.due_at)}
        </p>
        <p>
          {x.template.title} · v{x.template.version}
        </p>
        {valid ? (
          <FilePicker label="Via aceita em PDF" pdf onFile={choose} />
        ) : (
          <p role="alert">
            O modelo mudou. Reabra a ficha e confira a via atual.
          </p>
        )}
        {stage.error && <p role="alert">{stage.error}</p>}
      </Form>
    </Modal>
  );
}
const returnKeys = [
  "loan_item_id",
  "quantity",
  "condition",
  "depot_id",
  "notes",
];
function ReturnItem({ name, v, loan: x }: Fields & { loan: Loan }) {
  const item = x.lines.find((l) => l.id === v.loan_item_id);
  const lost = v.condition === "lost";
  return (
    <>
      <Field
        label="Item"
        name={name("loan_item_id")}
        options={x.lines
          .filter((l) => l.remaining > 0)
          .map((l) => ({
            id: l.id,
            label: [l.code, l.label, l.asset_code, qty(l.remaining, l.unit)]
              .filter(Boolean)
              .join(" · "),
          }))}
        value={String(v.loan_item_id ?? "")}
        wide
      />
      <Quantity
        max={item?.remaining}
        name={name("quantity")}
        one={!!item?.asset_id}
        value={String(v.quantity ?? "")}
        label={"Quantidade" + (item ? " (" + item.unit + ")" : "")}
      />
      <Field
        name={name("condition")}
        label="Condição"
        options={conditions}
        value={String(v.condition ?? "")}
      />
      {!lost && (
        <Depots
          label="Destino"
          name={name("depot_id")}
          value={String(v.depot_id ?? "")}
        />
      )}
      <Field
        name={name("notes")}
        label={lost ? "Registro da perda" : "Observação"}
        optional={!lost}
        value={String(v.notes ?? "")}
      />
    </>
  );
}
function Return({ loan: x }: { loan: Loan }) {
  const choices = x.lines.filter((l) => l.remaining > 0);
  return (
    <Action
      title="Registrar devolução"
      action="return_loan"
      params={{ id: x.id, version: x.version }}
      icon={Undo2}
      primary
      button="Confirmar recebimento"
      review="Conferi as quantidades, condições e destinos."
      prepare={(d) => {
        const lines = rowData(d, "line", returnKeys);
        for (const item of choices) {
          const total = lines
            .filter((l) => l.loan_item_id === item.id)
            .reduce((n, l) => n + Math.round(Number(l.quantity) * 1000), 0);
          if (total > Math.round(item.remaining * 1000))
            throw Error(
              item.code + " · A devolução ultrapassa o saldo do tomador.",
            );
        }
        return { ...d, lines };
      }}
    >
      <strong className="if-span">
        {x.code} · {x.borrower}
      </strong>
      <Lines
        prefix="line"
        legend="Devolução"
        max={300}
        add="Adicionar item ou condição"
        initial={
          choices.length === 1 ? [{ loan_item_id: choices[0].id }] : undefined
        }
      >
        {(name, v) => <ReturnItem loan={x} name={name} v={v} />}
      </Lines>
    </Action>
  );
}
function Term({ loan: x }: { loan: Loan }) {
  const s = useScope();
  const [busy, set] = useState(false),
    [error, warn] = useState("");
  const docs = useRead<
    Page<{ id: string; mime: string; caption: string; created_at: string }>
  >("files", { loan_id: x.id, kind: "loan", limit: 100 });
  const make = async (receipt = false) => {
    if (busy || !docs.value) return;
    set(true);
    warn("");
    try {
      const proofs = docs.value.rows
        .filter((f) => f.mime.startsWith("image/"))
        .map((f) => stamp(f.created_at) + " · " + f.id.slice(0, 8));
      await savePDF(
        loanDocument(x, s.edition, s.serverAt, receipt, proofs),
        (receipt ? "devolucao-" : "termo-") + x.code,
      );
    } catch {
      warn("Não foi possível preparar o documento. Tente novamente.");
    } finally {
      set(false);
    }
  };
  return (
    <Panel title="Termo e comprovantes" icon={FileText}>
      {x.template && (
        <Fold
          title={x.template.title + " · v" + x.template.version}
          icon={FileCheck2}
        >
          <p className="if-document-text">{x.template.body}</p>
          {x.template.verified_at && (
            <small>Via conferida em {stamp(x.template.verified_at)}</small>
          )}
        </Fold>
      )}
      <Resource query={docs}>
        {() => (
          <div className="if-inline">
            <button disabled={busy} type="button" onClick={() => make()}>
              <FileText size={17} />
              {x.state === "draft" ? "Prévia do termo" : "Resumo do termo"}
            </button>
            {x.file_id && <FileButton id={x.file_id} label="Via aceita" />}
            {x.returns.length > 0 && (
              <button type="button" disabled={busy} onClick={() => make(true)}>
                <FileCheck2 size={17} />
                Comprovante de devolução
              </button>
            )}
          </div>
        )}
      </Resource>
      {error && <p role="alert">{error}</p>}
      {s.can("stock") && x.state === "draft" && (
        <div className="if-inline">
          <Issue loan={x} />
          <Action
            title="Cancelar preparação"
            icon={XCircle}
            action="cancel_loan"
            params={{ id: x.id, version: x.version }}
            review="Confirmo o cancelamento e a liberação das reservas."
          >
            <Field name="reason" label="Motivo" maxLength={500} wide />
          </Action>
        </div>
      )}
    </Panel>
  );
}
function Detail({ loan: x }: { loan: Loan }) {
  const s = useScope();
  return (
    <>
      <header className="if-pagehead">
        <h1>{x.code}</h1>
        <Status loan={x} />
      </header>
      <div className="if-split">
        <div className="if-stack">
          <Panel title={x.borrower} icon={PackageOpen}>
            <div className="if-section">
              <div>
                <strong>{x.recipient}</strong>
                <p>{x.contact}</p>
              </div>
              <div>
                <small>Devolução prevista</small>
                <p>
                  <strong>{stamp(x.due_at)}</strong>
                </p>
              </div>
            </div>
            <p>{x.purpose}</p>
            <Destinations {...x} />
            <div className="if-rows">
              {x.lines.map((l) => (
                <div className="if-row" key={l.id}>
                  <div>
                    <strong>
                      {l.code} · {l.label}
                    </strong>
                    <small>
                      {[l.specification, l.asset_code, l.depot, l.notes]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  <b>{qty(l.quantity, l.unit)}</b>
                  {x.state === "issued" && (
                    <span
                      className="if-chip"
                      data-tone={l.remaining ? "amber" : "green"}
                    >
                      Com o tomador · {qty(l.remaining, l.unit)}
                    </span>
                  )}
                </div>
              ))}
            </div>
            {x.state === "issued" && s.can("stock") && (
              <div className="if-inline">
                <Return loan={x} />
                <Action
                  title="Registrar cobrança"
                  action="loan_note"
                  params={{ id: x.id, version: x.version }}
                  icon={HandCoins}
                >
                  <Field
                    name="reason"
                    label="Contato realizado e retorno"
                    type="textarea"
                    maxLength={500}
                  />
                </Action>
              </div>
            )}
          </Panel>
          {x.returns.length > 0 && (
            <Panel title="Devoluções" icon={Undo2}>
              {x.returns.map((r) => (
                <div className="if-row" key={r.id}>
                  <div>
                    <strong>
                      {x.lines.find((l) => l.id === r.loan_item_id)?.code} ·{" "}
                      {conditions[r.condition]}
                    </strong>
                    <small>
                      {stamp(r.at)} · {r.author} ·{" "}
                      {r.depot || "Sem retorno físico"}
                    </small>
                    {r.notes && <p>{r.notes}</p>}
                  </div>
                  <b>
                    {qty(
                      r.quantity,
                      x.lines.find((l) => l.id === r.loan_item_id)?.unit ?? "",
                    )}
                  </b>
                </div>
              ))}
            </Panel>
          )}
        </div>
        <aside className="if-stack">
          <Term loan={x} />
          <Fold title="Fotos e arquivos" icon={Images}>
            <EvidenceList
              compact
              kind="loan"
              allow={s.can("stock")}
              target={{ kind: "loan", loan_id: x.id }}
            />
          </Fold>
          {x.notes.length > 0 && (
            <Fold title="Acompanhamento" icon={History}>
              {x.notes.map((n, i) => (
                <div className="if-row" key={i}>
                  <div>
                    <strong>
                      {n.author} · {stamp(n.at)}
                    </strong>
                    <p>{n.reason}</p>
                  </div>
                </div>
              ))}
            </Fold>
          )}
        </aside>
      </div>
      <Fold title="Movimentações do empréstimo" icon={History}>
        <Movements loan={x.id} />
      </Fold>
    </>
  );
}
export default function Loans({ id }: { id?: string }) {
  const s = useScope(),
    result = useRead<Loan>("loan", { id }, !!id && s.can("stock", "audit"));
  if (!s.can("stock", "audit"))
    return <Empty title="Acesso a empréstimos restrito" />;
  if (!id) return <LoanIndex />;
  return <Resource query={result}>{(loan) => <Detail loan={loan} />}</Resource>;
}
