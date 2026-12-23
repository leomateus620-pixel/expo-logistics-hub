import { useState } from "react";
import {
  Cable,
  Check,
  ClipboardCheck,
  Gauge,
  History,
  PackagePlus,
  Plug,
  Plus,
  Undo2,
  UserRound,
} from "lucide-react";
import { stamp, number } from "../domain";
import { useScope } from "../scope";
import { Action, Empty, Field, Fold, Form, Modal, Panel } from "../ui";
import { Lookup } from "../rows";
import { EvidenceList } from "../Gallery";
import { power } from "./load";
import {
  localTime,
  type Device,
  type ElectricalEntry,
  type Point,
} from "./model";

function EntryEditor({
  point,
  entry,
}: {
  point: Point;
  entry?: ElectricalEntry;
}) {
  const [open, show] = useState(false);
  const title = entry ? "Revisar entrada" : "Nova entrada";
  return (
    <Modal
      wide
      title={title}
      open={open}
      onOpenChange={show}
      trigger={
        <button
          type="button"
          className={!entry && !point.entries.length ? "if-primary" : undefined}
        >
          {entry ? <Cable size={17} /> : <Plus size={17} />}
          {title}
        </button>
      }
    >
      <Planning point={point} entry={entry} close={() => show(false)} />
    </Modal>
  );
}

function Planning({
  point,
  entry,
  close,
}: {
  point: Point;
  entry?: ElectricalEntry;
  close: () => void;
}) {
  const [need, change] = useState(
    entry ? entry.requires_meter : point.default_metering,
  );
  const [approve, choose] = useState(!!entry?.approved_at);
  const s = useScope();
  const restricted = !s.can("coord") && point.default_metering;
  const start = localTime(entry?.starts_at),
    end = localTime(entry?.ends_at);
  const [from, setFrom] = useState(start);
  return (
    <Form
      className="if-e-planning"
      action="entry"
      params={{ id: entry?.id, point_id: point.id, version: entry?.version }}
      draftKey={"entry." + (entry?.id ?? point.id)}
      submit="Salvar planejamento"
      after={close}
      prepare={(d) => {
        if (Date.parse(String(d.starts_at)) >= Date.parse(String(d.ends_at)))
          throw new Error("O fim de uso deve ser posterior ao início.");
        return {
          ...d,
          requires_meter: d.requires_meter === "yes",
          approved: d.approved === "yes",
        };
      }}
      onDraft={(d) => {
        change(d.requires_meter === "yes");
        choose(d.approved === "yes");
      }}
      review="Conferi o ponto, o período e a análise do profissional responsável."
    >
      <div className="if-span if-e-planning-place">
        <Cable size={18} />
        <strong>{point.place}</strong> · {point.code} · {point.sector}
      </div>
      <Field
        name="code"
        label="Identificação da entrada"
        value={entry?.code}
        maxLength={70}
      />
      <Field
        name="declared_w"
        label="Carga informada (W)"
        value={entry?.declared_w}
        type="number"
        step={0.001}
        optional
      />
      <Field
        name="starts_at"
        label="Início de uso"
        type="datetime-local"
        value={start}
        onChange={setFrom}
      />
      <Field
        name="ends_at"
        label="Fim de uso"
        type="datetime-local"
        value={end}
        min={from}
      />
      <h3>
        <Plug size={17} /> Instalação
      </h3>
      <div>
        <Lookup
          view="networks"
          params={{ network: "power" }}
          name="source_id"
          label="Alimentação associada"
          optional
          value={entry?.source_id}
        />
      </div>
      <Field
        label="Cabo previsto"
        name="cable_plan"
        optional
        value={entry?.cable_plan}
      />
      <Field label="Água" name="water" optional value={entry?.water} />
      <Field label="Esgotamento" name="sewage" optional value={entry?.sewage} />
      <h3>
        <Gauge size={17} /> Medição
      </h3>
      <Field
        label="Medição"
        name="requires_meter"
        options={
          restricted
            ? { yes: "Obrigatória" }
            : { yes: "Com medidor", no: "Dispensa justificada" }
        }
        value={need || restricted ? "yes" : "no"}
        onChange={(v) => change(v === "yes")}
      />
      {need || restricted ? (
        <Field
          name="meter_type"
          label="Tipo compatível"
          value={entry?.meter_type}
          hint="Use o tipo cadastrado no patrimônio."
        />
      ) : (
        <Field
          key="exception"
          name="exception"
          label="Justificativa da dispensa"
          value={entry?.exception}
        />
      )}
      <h3>
        <ClipboardCheck size={17} /> Análise técnica
      </h3>
      <Field
        name="technician"
        label="Profissional responsável"
        value={entry?.technician}
      />
      <Field
        name="approved"
        label="Parecer técnico"
        options={{ no: "Em análise", yes: "Planejamento aprovado" }}
        value={approve ? "yes" : "no"}
        onChange={(v) => choose(v === "yes")}
      />
      <Field
        name="specification"
        label="Especificação técnica"
        type="textarea"
        value={entry?.specification}
        optional={!approve || !(need || restricted)}
      />
      <Field
        name="analysis"
        label="Análise e pendências"
        type="textarea"
        value={entry?.analysis}
      />
      {entry && (
        <Field name="reason" label="Motivo da revisão" maxLength={600} wide />
      )}
    </Form>
  );
}
function Assign({ entry: e }: { entry: ElectricalEntry }) {
  const [fitted, choose] = useState(false),
    [open, show] = useState(false);
  const s = useScope(),
    during =
      Date.parse(e.starts_at) <= Date.parse(s.serverAt) &&
      Date.parse(s.serverAt) < Date.parse(e.ends_at);
  const m = e.meters.find((x) => !x.released_at);
  const params = { entry_id: e.id, version: e.version, id: m?.id };
  if (!m)
    return (
      <Modal
        title="Selecionar medidor"
        trigger={
          <button className="if-primary" type="button">
            <PackagePlus size={17} />
            Selecionar medidor
          </button>
        }
        open={open}
        onOpenChange={(value) => {
          show(value);
          choose(false);
        }}
      >
        <Form
          action="assign_meter"
          params={params}
          after={() => show(false)}
          submit={
            during && fitted ? "Confirmar instalação" : "Confirmar reserva"
          }
          review="Conferi a compatibilidade e a identificação do medidor."
        >
          <div className="if-span">
            <b>
              {e.code} · {e.meter_type}
            </b>
            <p>
              {stamp(e.starts_at)} a {stamp(e.ends_at)}
            </p>
          </div>
          <Lookup<Device>
            label="Patrimônio disponível"
            name="asset_id"
            view="meters"
            params={{ entry_id: e.id }}
            format={(t) =>
              t.code +
              " · " +
              t.serial +
              " · " +
              t.capacity +
              " " +
              t.capacity_unit +
              " · " +
              t.depot
            }
          />
          <Field
            name="operation"
            key={String(during)}
            label="Movimentação"
            value="reserve"
            onChange={(x) => choose(x === "install")}
            options={
              during
                ? { reserve: "Reservar", install: "Instalar agora" }
                : { reserve: "Reservar" }
            }
          />
          {!during && (
            <small className="if-span">
              A instalação só pode ser confirmada dentro do período planejado.
            </small>
          )}
        </Form>
      </Modal>
    );
  return (
    <div className="if-inline">
      {!m.installed_at && during && (
        <Action
          primary
          title="Instalar medidor"
          action="assign_meter"
          icon={Plug}
          params={{ ...params, operation: "install" }}
          review={
            "Conferi o patrimônio " + m.code + " na entrada " + e.code + "."
          }
        >
          <p>
            {m.serial} · {m.capacity} {m.capacity_unit}
          </p>
        </Action>
      )}
      <Action
        title={m.installed_at ? "Retirar medidor" : "Liberar reserva"}
        icon={Undo2}
        action="remove_meter"
        params={params}
        review={"Conferi o patrimônio " + m.code + " e a custódia."}
      >
        {m.installed_at && (
          <>
            <Lookup
              name="depot_id"
              view="meters"
              params={{ source: "depots" }}
              label="Endereço de retorno"
            />
            <Field
              name="condition"
              label="Condição na retirada"
              options={{
                fit: "Apto",
                inspection: "Em vistoria",
                damaged: "Com defeito",
              }}
            />
          </>
        )}
        <Field name="reason" label="Motivo" wide />
      </Action>
    </div>
  );
}
export function Entries({ point: p }: { point: Point }) {
  const s = useScope(),
    canPlan = s.can("technical") && p.current;
  return (
    <Panel
      title={"Entradas · " + p.entries.length}
      icon={Cable}
      aside={canPlan ? <EntryEditor point={p} /> : null}
    >
      {!p.entries.length && (
        <Empty title="Nenhuma entrada planejada">
          {p.default_metering
            ? "Ponto externo com medição exigida."
            : "Aguardando planejamento técnico."}
        </Empty>
      )}
      {p.entries.map((e) => {
        const meter = e.meters.find((m) => !m.released_at);
        const ended = Date.parse(e.ends_at) <= Date.parse(s.serverAt);
        return (
          <article className="if-e-entry" key={e.id}>
            <header className="if-section">
              <div>
                <h3>Entrada {e.code}</h3>
                <small>
                  {stamp(e.starts_at)} a {stamp(e.ends_at)}
                </small>
              </div>
              <span
                className="if-e-status"
                data-tone={e.approved_at ? "ok" : "waiting"}
              >
                {e.approved_at && <Check size={16} />}
                {e.approved_at ? "Plano aprovado" : "Em análise"}
              </span>
            </header>
            <div className="if-e-install" data-fit={!!meter?.installed_at}>
              <Gauge size={22} />
              <div>
                {e.requires_meter ? (
                  <>
                    <b>
                      {meter?.installed_at
                        ? "Instalado"
                        : meter
                          ? "Reservado"
                          : ended
                            ? "Período encerrado"
                            : "Sem medidor"}
                      {meter && " · " + meter.code}
                    </b>
                    <small>
                      {e.meter_type}
                      {meter &&
                        " · Série " +
                          meter.serial +
                          " · " +
                          number(meter.capacity, 3) +
                          " " +
                          meter.capacity_unit}
                    </small>
                  </>
                ) : (
                  <>
                    <b>Medição dispensada</b>
                    <small>{e.exception}</small>
                  </>
                )}
              </div>
              {canPlan &&
                e.approved_at &&
                e.requires_meter &&
                (meter || !ended) && <Assign entry={e} />}
            </div>
            <div className="if-section">
              <div>
                <small>
                  <UserRound size={15} /> {e.technician} ·{" "}
                  {stamp(e.approved_at ?? e.at)}
                </small>
                <p>{e.analysis}</p>
              </div>
              {canPlan && !meter && <EntryEditor point={p} entry={e} />}
            </div>
            <Fold title="Especificação e histórico" icon={History}>
              {e.declared_w != null && <b>{power(e.declared_w)} informados</b>}
              <p>{e.specification || "Especificação a conferir"}</p>
              {!!e.source && <p>Alimentação · {e.source}</p>}
              {!!e.cable_plan && <p>Cabo · {e.cable_plan}</p>}
              {!!e.water && <p>Água · {e.water}</p>}
              {!!e.sewage && <p>Esgotamento · {e.sewage}</p>}
              {e.meters.map((v) => (
                <div key={v.id}>
                  <b>
                    {v.code} · {v.serial}
                  </b>
                  <p>
                    {v.installed_at
                      ? "Instalado em " + stamp(v.installed_at)
                      : "Reserva"}
                  </p>
                  {v.released_at && (
                    <small>
                      Retirado ou liberado em {stamp(v.released_at)} ·{" "}
                      {v.reason}
                    </small>
                  )}
                </div>
              ))}
              {e.history.map((v) => (
                <div key={v.id}>
                  <b>
                    Versão {v.version} · {stamp(v.at)}
                  </b>
                  <p>
                    {v.reason} ·{" "}
                    {v.snapshot.specification ?? v.snapshot.exception}
                  </p>
                </div>
              ))}
              {s.can("technical") && (
                <EvidenceList
                  compact
                  target={{ point_id: p.id, entry_id: e.id }}
                  kind="meter"
                  allow={p.current}
                />
              )}
            </Fold>
          </article>
        );
      })}
    </Panel>
  );
}
