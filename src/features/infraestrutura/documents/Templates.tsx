import { letterVariables } from "./letterModel";
import { useState } from "react";
import { FileCheck2, FileText, Plus, ShieldCheck } from "lucide-react";
import { stamp } from "../domain";
import { useRead, useScope } from "../scope";
import { Action, Empty, Field, Fold, Form, Modal, Resource } from "../ui";
import "./documents.css";

const kindNames = {
  letter: "Ofício",
  load: "Declaração de carga",
  loan: "Empréstimo",
  preventive: "Aviso preventivo",
  risk: "Orientação de risco",
};
export type TemplateKind = keyof typeof kindNames;
export interface Template {
  id: string;
  kind: TemplateKind;
  title: string;
  body: string;
  version: number;
  created_at: string;
  approved_at?: string;
  approved_by?: string;
}
function Editor({
  kind,
  previous,
}: {
  kind: TemplateKind;
  previous?: Template;
}) {
  const [open, show] = useState(false);
  const title = previous ? "Criar revisão" : "Novo modelo";
  return (
    <Modal
      title={title + " · " + kindNames[kind]}
      trigger={
        <button type="button" className={previous ? "" : "if-primary"}>
          <Plus size={17} />
          {title}
        </button>
      }
      open={open}
      onOpenChange={show}
      wide
    >
      <Form
        key={kind}
        action="template"
        params={{ kind }}
        submit="Salvar versão"
        draftKey={"template." + (previous?.id ?? kind)}
        after={() => show(false)}
        prepare={(d) => {
          if (kind === "letter") {
            const invalid = String(d.body)
              .match(/\{\{[^{}]+\}\}/g)
              ?.find(
                (key) =>
                  !letterVariables.some((v) => key.slice(2, -2).trim() === v),
              );
            if (invalid) throw Error("Variável não reconhecida · " + invalid);
          }
          return d;
        }}
      >
        <Field
          label="Título do modelo"
          name="title"
          value={previous?.title}
          wide
        />
        <Field
          name="body"
          type="textarea"
          rows={9}
          maxLength={24000}
          label="Texto do modelo"
          value={previous?.body}
        />
        {kind === "letter" && (
          <div className="if-span">
            <Fold title="Variáveis do ofício" icon={FileText}>
              <div className="if-inline">
                {letterVariables.map((v) => (
                  <code key={v}>{"{{" + v + "}}"}</code>
                ))}
              </div>
            </Fold>
          </div>
        )}
      </Form>
    </Modal>
  );
}
function List({ kind }: { kind: TemplateKind }) {
  const q = useRead<Template[]>("templates", { kind }),
    s = useScope();
  return (
    <Resource query={q}>
      {(items) => (
        <>
          {s.can("templates") && (
            <div className="if-actions">
              <Editor kind={kind} />
            </div>
          )}
          {!items.length && <Empty title="Nenhum modelo disponível" />}
          {items.map((item) => (
            <Fold
              title={
                item.title +
                " · v" +
                item.version +
                (item.approved_at ? " · Homologado" : " · Minuta")
              }
              key={item.id}
              icon={item.approved_at ? FileCheck2 : FileText}
            >
              <small>
                {item.approved_at
                  ? "Homologado em " + stamp(item.approved_at)
                  : "Criado em " + stamp(item.created_at)}
              </small>
              <p className="if-document-text">{item.body}</p>
              {s.can("templates") && (
                <div className="if-actions">
                  <Editor kind={kind} previous={item} />
                  {!item.approved_at && (
                    <Action
                      title="Homologar modelo"
                      button="Confirmar homologação"
                      icon={ShieldCheck}
                      primary
                      action="approve_template"
                      params={{ id: item.id, version: item.version }}
                      review="Revisei a versão e tenho autorização para homologá-la."
                    >
                      <strong className="if-span">
                        {item.title} · v{item.version}
                      </strong>
                      <p className="if-document-text">{item.body}</p>
                      <Field
                        label="Fundamento da aprovação"
                        name="reason"
                        wide
                      />
                    </Action>
                  )}
                </div>
              )}
            </Fold>
          ))}
        </>
      )}
    </Resource>
  );
}
export function Templates({ kind }: { kind?: TemplateKind }) {
  const [selection, set] = useState<TemplateKind>(kind ?? "letter");
  const scope = useScope();
  if (!scope.can("templates")) return null;
  return (
    <Fold
      title={kind ? "Modelos · " + kindNames[kind] : "Modelos e homologação"}
      icon={FileCheck2}
    >
      {!kind && (
        <Field
          label="Tipo de modelo"
          name="template_kind"
          value={selection}
          options={kindNames}
          onChange={(value) => {
            if (value) set(value as TemplateKind);
          }}
        />
      )}
      <List key={kind ?? selection} kind={kind ?? selection} />
    </Fold>
  );
}
