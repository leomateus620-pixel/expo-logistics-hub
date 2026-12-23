import { useDeferredValue, useState } from "react";
import { Building2, CheckCircle2, Clock, Link2, Plus, X } from "lucide-react";
import { Finder } from "../Finder";
import { Link } from "@/lib/app-router";
import { useRead, useScope } from "../scope";
import { stamp, type Page } from "../domain";
import { Action, Empty, Field, Pager, Panel, Resource } from "../ui";
import { Lookup } from "../rows";
import { type Provider } from "./safetyModel";

function Edit({ current: c }: { current?: Provider }) {
  return (
    <Action
      title={c ? "Revisar vínculo" : "Vincular prestador"}
      icon={c ? Link2 : Plus}
      primary={!c}
      action="provider"
      className="if-safe-form"
      params={
        c
          ? { id: c.id, version: c.version, supplier_id: c.supplier_id }
          : undefined
      }
      button="Salvar vínculo"
    >
      {c ? (
        <div className="if-span if-safe-scope">
          <strong>{c.supplier}</strong>
          <small>
            Versão {c.version} · Atualizada em {stamp(c.at)}
          </small>
        </div>
      ) : (
        <Lookup label="Fornecedor" view="suppliers" name="supplier_id" />
      )}
      <Field
        name="source"
        label="Origem"
        value={c?.source}
        placeholder="Cadastro local ou referência externa"
        wide
      />
      <Field
        name="external_id"
        label="Identificador externo"
        optional
        value={c?.external_id}
      />
      <Field
        name="source_version"
        label="Versão da origem"
        optional
        value={c?.source_version}
        maxLength={100}
      />
      <Field
        name="verified"
        label="Conferi a identificação e o vínculo do prestador."
        type="checkbox"
        optional
        value={c?.verified}
      />
    </Action>
  );
}
export default function Providers() {
  const s = useScope(),
    [q, search] = useState(""),
    [verified, choose] = useState(""),
    [offset, move] = useState(0);
  const deferred = useDeferredValue(q.trim()),
    limit = 15;
  const rows = useRead<Page<Provider>>("providers", {
    q: deferred || undefined,
    verified: verified || undefined,
    offset,
    limit,
  });
  function clear() {
    search("");
    choose("");
    move(0);
  }
  return (
    <Panel
      title="Vínculos de prestadores"
      icon={Building2}
      className="if-safe-panel"
      aside={<Edit />}
    >
      <div className="if-safe-provider-tools">
        <Finder
          label="Buscar prestador"
          placeholder="Empresa ou referência"
          compact="Buscar prestador"
          value={q}
          shortcut
          limit={160}
          onChange={(value) => {
            search(value);
            move(0);
          }}
        />
        <select
          aria-label="Conferência de prestador"
          value={verified}
          onChange={(e) => {
            choose(e.target.value);
            move(0);
          }}
        >
          <option value="">Todos os vínculos</option>
          <option value="false">A conferir</option>
          <option value="true">Conferidos</option>
        </select>
        {(q || verified) && (
          <button type="button" className="if-link" onClick={clear}>
            <X size={16} />
            Limpar filtros
          </button>
        )}
      </div>
      <Resource query={rows}>
        {(page) => (
          <>
            {page.total ? (
              <div className="if-rows">
                {page.rows.map((p) => (
                  <article key={p.id} className="if-safe-provider">
                    <div>
                      <span className="if-service">
                        <Building2 size={22} />
                      </span>
                      <div>
                        <h3>{p.supplier}</h3>
                        <small>
                          Vínculo v{p.version} · {stamp(p.at)}
                        </small>
                      </div>
                    </div>
                    <div>
                      <small>Origem</small>
                      <strong>{p.source}</strong>
                      {(p.external_id || p.source_version) && (
                        <small>
                          {[p.external_id, p.source_version]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      )}
                    </div>
                    <span
                      className="if-chip"
                      data-tone={p.verified ? "green" : "amber"}
                    >
                      {p.verified ? (
                        <CheckCircle2 size={16} />
                      ) : (
                        <Clock size={16} />
                      )}
                      {p.verified ? "Conferido" : "A conferir"}
                    </span>
                    <Edit current={p} />
                  </article>
                ))}
              </div>
            ) : q || verified ? (
              <Empty title="Nenhum resultado neste filtro" />
            ) : (
              <Empty
                title="Sem prestadores vinculados"
                action={
                  s.can("cost") && (
                    <Link className="if-btn" to={s.href("fornecedores")}>
                      Ver fornecedores
                    </Link>
                  )
                }
              >
                Vincule uma empresa já cadastrada nos fornecedores da edição.
              </Empty>
            )}
            <Pager
              total={page.total}
              limit={limit}
              offset={offset}
              set={move}
            />
          </>
        )}
      </Resource>
    </Panel>
  );
}
