import { useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCheck2,
  FileText,
  Gauge,
  History,
  PlugZap,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { number, stamp, textLabel, type Page } from "../domain";
import { read, errorText } from "../api";
import { Action, Field, Fold, Pager, Panel, Resource } from "../ui";
import { useRead, useScope } from "../scope";
import { Attach, EvidenceList, FileButton } from "../Gallery";
import {
  power,
  downloadDeclaration,
  loadStates,
  type Review,
  type Appliance,
} from "./load";
import { countOf } from "./energyView";

function DownloadOriginal({ id }: { id: string }) {
  const s = useScope(),
    [busy, start] = useState(false),
    [error, set] = useState("");
  return (
    <div className="if-stack">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          start(true);
          set("");
          try {
            const { data } = await read<Review>(s.id, "declaration", { id });
            await downloadDeclaration(data);
          } catch (e) {
            set(errorText(e));
          } finally {
            start(false);
          }
        }}
      >
        <Download size={17} />
        {busy ? "Preparando…" : "Baixar PDF"}
      </button>
      {error && <small role="alert">{error}</small>}
    </div>
  );
}

function Difference({
  declared,
  observed,
}: {
  declared: number;
  observed: number;
}) {
  const delta = observed - declared;
  return (
    <p className={delta ? "if-alert" : "if-e-done"}>
      {delta ? <TriangleAlert size={18} /> : <CheckCircle2 size={18} />}
      {delta
        ? "Diferença · " +
          (delta > 0 ? "+" : "") +
          number(delta) +
          " em relação ao declarado"
        : "Quantidade igual à declarada"}
    </p>
  );
}
function InspectionFields({
  declaration: d,
  item: x,
  expected,
}: {
  declaration: Review;
  item: Appliance;
  expected?: number;
}) {
  const [seen, change] = useState("");
  const [offset, move] = useState(0),
    [picked, choose] = useState<string>();
  const photo = useRead<Page<{ id: string; caption: string; mime: string }>>(
    "files",
    { declaration_id: d.id, kind: "load", limit: 60, offset },
  );
  return (
    <>
      <b className="if-span">
        {x.name} · {countOf(x.quantity, "declarado", "declarados")}
      </b>
      <Field
        name="expected"
        label="Previsto pela equipe"
        type="number"
        inputMode="numeric"
        step={1}
        value={expected}
      />
      <Field
        name="observed"
        label="Encontrado"
        type="number"
        inputMode="numeric"
        step={1}
        onChange={change}
      />
      {seen !== "" &&
        Number.isSafeInteger(Number(seen)) &&
        Number(seen) >= 0 && (
          <div className="if-span" aria-live="polite">
            <Difference declared={x.quantity} observed={Number(seen)} />
          </div>
        )}
      <Field
        name="action_needed"
        label="Providência"
        type="textarea"
        maxLength={600}
      />
      <Field name="observation" label="Observação" wide optional />
      <div className="if-stack">
        <Resource query={photo}>
          {(files) => (
            <>
              {files.rows.some((v) => v.mime.startsWith("image/")) && (
                <Field
                  key={String(picked) + offset}
                  name="file_id"
                  label="Foto da vistoria"
                  options={files.rows
                    .filter((v) => v.mime.startsWith("image/"))
                    .map((v) => ({ id: v.id, label: v.caption }))}
                  value={picked}
                  optional
                  wide
                />
              )}
              <Pager
                offset={offset}
                total={files.total}
                set={move}
                limit={60}
              />
            </>
          )}
        </Resource>
        <Attach
          title="Anexar à declaração"
          target={{ point_id: d.point_id, declaration_id: d.id }}
          kind="load"
          after={(id) => {
            move(0);
            choose(id);
            void photo.refetch();
          }}
        />
        <small>
          Selecione uma imagem da declaração para vinculá-la à vistoria.
        </small>
      </div>
    </>
  );
}

function Checklist({ data: d, canEdit }: { data: Review; canEdit: boolean }) {
  const [selection, filter] = useState("all");
  const latest = new Map(
    d.checks
      .slice()
      .reverse()
      .map((check) => [check.item_id, check]),
  );
  const pending = d.items.filter((x) => !latest.has(x.id)),
    different = d.items.filter(
      (x) => latest.has(x.id) && latest.get(x.id)?.observed !== x.quantity,
    );
  const items =
    selection === "pending"
      ? pending
      : selection === "different"
        ? different
        : d.items;
  return (
    <Panel
      title="Conferência em campo"
      icon={ClipboardList}
      className="if-e-checklist"
    >
      {d.items.length > 1 && (
        <div className="if-tabs" role="group" aria-label="Equipamentos">
          {[
            ["all", "Todos", d.items],
            ["pending", "Pendentes", pending],
            ["different", "Divergentes", different],
          ].map(([value, label, list]) => (
            <button
              type="button"
              key={String(value)}
              aria-pressed={selection === value}
              onClick={() => filter(String(value))}
            >
              {String(label)} · {list.length}
            </button>
          ))}
        </div>
      )}
      {!items.length && (
        <div className="if-section">
          <p>Nenhum equipamento neste filtro.</p>
          <button onClick={() => filter("all")}>Ver todos</button>
        </div>
      )}
      {items.map((x) => {
        const checks = d.checks.filter((c) => c.item_id === x.id),
          last = latest.get(x.id);
        return (
          <section className="if-e-check" key={x.id}>
            <header className="if-section">
              <div className="if-e-title">
                <span className="if-e-symbol">
                  <PlugZap size={21} />
                </span>
                <div>
                  <h3>{x.name}</h3>
                  <small>
                    {x.power == null
                      ? "Potência pendente"
                      : x.quantity +
                        " × " +
                        number(x.power, 3) +
                        " " +
                        x.unit +
                        " = " +
                        power(x.watts)}
                  </small>
                </div>
              </div>
              {canEdit && (
                <Action
                  title="Registrar vistoria"
                  icon={ClipboardList}
                  action="check_load"
                  primary={!last}
                  params={{
                    point_id: d.point_id,
                    declaration_id: d.id,
                    item_id: x.id,
                  }}
                  draftKey={"check." + x.id}
                >
                  <InspectionFields
                    declaration={d}
                    item={x}
                    expected={last?.expected}
                  />
                </Action>
              )}
            </header>
            <dl className="if-e-compare">
              {Object.entries({
                Declarado: x.quantity,
                Previsto: last?.expected,
                Encontrado: last?.observed,
              }).map(([label, value]) => (
                <div key={label}>
                  <dt>
                    {label}
                    {label === "Previsto" && <span> pela equipe</span>}
                  </dt>
                  <dd>
                    {value == null ? (
                      <span aria-label="Sem registro">—</span>
                    ) : (
                      number(value)
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {last && (
              <Difference declared={x.quantity} observed={last.observed} />
            )}
            {!!(x.voltage || x.plate || x.simultaneous != null) && (
              <small>
                {[
                  x.voltage,
                  x.plate,
                  x.simultaneous != null
                    ? x.simultaneous
                      ? "Uso simultâneo"
                      : "Uso não simultâneo"
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            )}
            {last && (
              <p>
                <strong>Providência</strong> · {last.action_needed}
              </p>
            )}
            {!!checks.length && (
              <Fold
                title={countOf(
                  checks.length,
                  "vistoria registrada",
                  "vistorias registradas",
                )}
                icon={History}
              >
                {checks.map((c) => (
                  <div key={c.id}>
                    <small>
                      {stamp(c.at)} · {c.actor_name ?? "Técnico responsável"}
                    </small>
                    <p>
                      {c.expected} previstos · {c.observed} encontrados
                    </p>
                    <p>
                      {c.action_needed} {c.observation}
                    </p>
                    {c.file_id && <FileButton id={c.file_id} />}
                  </div>
                ))}
              </Fold>
            )}
          </section>
        );
      })}
    </Panel>
  );
}

export function DeclarationPage({ id }: { id: string }) {
  const s = useScope(),
    q = useRead<Review>("declaration", { id });
  return (
    <Resource query={q}>
      {(d) => {
        const tech = s.can("technical"),
          canEdit = tech && d.current && d.latest;
        const origin = {
          id: d.point_id,
          tipo: "ponto",
          origem: "energia",
          estado: s.filters.estado,
        } as const;
        return (
          <>
            <div className="if-pagehead if-e-declaration">
              <div>
                <small>
                  {d.code} · {d.place} · Versão {d.version}
                </small>
                <h1>Declaração de carga</h1>
              </div>
              <DownloadOriginal id={d.id} />
            </div>
            {!d.current && (
              <p className="if-alert">
                <TriangleAlert size={18} />
                Histórico de ocupação anterior. Somente consulta.
              </p>
            )}
            <div className="if-split if-e-details">
              <div className="if-stack">
                <div className="if-e-power">
                  <div>
                    <span>Potência instalada declarada</span>
                    <strong>{power(d.watts)}</strong>
                    {d.partial && <span>Incompleta · Total parcial</span>}
                  </div>
                  <div>
                    <p>
                      Água <b>{d.water ? "Sim" : "Não"}</b>
                    </p>
                    <p>
                      Esgoto <b>{d.sewage ? "Sim" : "Não"}</b>
                    </p>
                  </div>
                </div>
                <Checklist data={d} canEdit={canEdit} />
                {tech && (
                  <Panel title="Fotos da declaração e vistorias" icon={Camera}>
                    <EvidenceList
                      compact
                      target={{ point_id: d.point_id, declaration_id: id }}
                      allow={canEdit}
                      kind="load"
                    />
                  </Panel>
                )}
              </div>
              <div className="if-stack">
                <Panel title="Versão recebida" icon={FileCheck2}>
                  <div>
                    <b>{d.company}</b>
                    <p>{d.declarant}</p>
                    <small>{stamp(d.at)}</small>
                  </div>
                  {d.notes && <p>{d.notes}</p>}
                  {d.accepted_at ? (
                    <span className="if-e-confirm">
                      <Check size={17} />
                      Aceite por convite individual em {stamp(d.accepted_at)}
                    </span>
                  ) : (
                    <p className="if-alert">Rascunho sem aceite</p>
                  )}
                  {d.term && (
                    <Fold
                      title={"Termo · Versão " + d.term_version}
                      icon={FileText}
                    >
                      <p className="if-data-block">{d.term}</p>
                    </Fold>
                  )}
                  {d.previous_id && (
                    <Link
                      className="if-text"
                      to={s.href(
                        "energia/declaracoes/" + d.previous_id,
                        origin,
                      )}
                    >
                      Abrir versão anterior
                    </Link>
                  )}
                  <Link className="if-btn" to={s.href("energia", origin)}>
                    <Gauge size={17} />
                    Conferir medidores
                  </Link>
                </Panel>
                <Panel title="Revisão técnica" icon={CheckCircle2}>
                  {canEdit && (
                    <Action
                      icon={RefreshCw}
                      title="Registrar revisão"
                      action="review_load"
                      primary
                      params={{ point_id: d.point_id, declaration_id: d.id }}
                      review="Conferi a versão e as divergências."
                    >
                      <Field
                        name="state"
                        label="Parecer"
                        options={[
                          { id: "review", label: "Em revisão" },
                          { id: "rectify", label: "Solicitar retificação" },
                          ...(d.accepted_at
                            ? [{ id: "accepted", label: "Aceitar declaração" }]
                            : []),
                        ]}
                        wide
                      />
                      <Field
                        name="reason"
                        label="Motivo e providência"
                        type="textarea"
                      />
                    </Action>
                  )}
                  {!d.latest && (
                    <small>Versão anterior preservada para consulta.</small>
                  )}
                  {d.reviews.map((v) => (
                    <div className="if-net-row" key={v.id}>
                      <b>{textLabel(loadStates, v.state)}</b>
                      <p>{v.reason}</p>
                      <small>
                        {stamp(v.at)} · {v.reviewer_name ?? "Responsável"}
                      </small>
                    </div>
                  ))}
                  {!d.reviews.length && <small>Sem parecer registrado.</small>}
                </Panel>
              </div>
            </div>
          </>
        );
      }}
    </Resource>
  );
}
