import { useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPinned,
  MapPinPlus,
  Plus,
  TriangleAlert,
  UserRoundCheck,
} from "lucide-react";
import { stamp } from "../domain";
import { useRead, useScope } from "../scope";
import { Empty, Field, Form, Modal, Resource } from "../ui";
import { Lookup } from "../rows";
import type { Occupancy } from "./model";

export function Occupant({ site: p }: { site: Occupancy }) {
  return (
    <div className="if-e-occupant">
      <div>
        <UserRoundCheck size={20} />
        <div>
          <small>Responsável vigente</small>
          <b>{p.operator ?? "Sem ocupante confirmado"}</b>
        </div>
      </div>
      {p.since_date && (
        <small>
          Desde {stamp(p.since_date)}
          {p.until_date && " até " + stamp(p.until_date)}
        </small>
      )}
      {p.conflict && (
        <p className="if-alert">
          <TriangleAlert size={18} />
          Conferir responsável. Convites bloqueados até a validação da ocupação.
        </p>
      )}
      <small>Consulta em {stamp(p.read_at)}</small>
    </div>
  );
}

export function RegisterLot({
  lot,
  finish,
  external = true,
}: {
  lot: string;
  finish: (id: string) => void;
  external?: boolean;
}) {
  const view = useRead<Occupancy | null>("point", { lot_id: lot });
  return (
    <Resource query={view}>
      {(p) =>
        !p ? (
          <Empty title="Lote indisponível na planta atual" />
        ) : (
          <div className="if-stack">
            <div className="if-e-title">
              <span className="if-e-symbol">
                <MapPinned size={22} />
              </span>
              <div>
                <small>{p.code}</small>
                <h3>{p.label}</h3>
              </div>
            </div>
            <Occupant site={p} />
            {!p.conflict &&
              (p.point_id && !p.stale ? (
                <button
                  className="if-primary"
                  onClick={() => finish(p.point_id!)}
                >
                  Abrir ponto
                  <ArrowRight size={18} />
                </button>
              ) : (
                <Form
                  action="point"
                  params={{
                    lot_id: lot,
                    operator_id: p.operator_id,
                    recheck: p.stale,
                  }}
                  submit={p.stale ? "Reconferir referência" : "Vincular ponto"}
                  review="Conferi o local e o responsável vigente."
                  after={(r) => finish(r.id)}
                >
                  <Field name="sector" label="Setor" value={p.sector} />
                  <Field
                    name="external"
                    label="Implantação"
                    value={String(external)}
                    options={{ true: "Externo", false: "Interno" }}
                  />
                </Form>
              ))}
          </div>
        )
      }
    </Resource>
  );
}

export function NewPoint() {
  const [open, show] = useState(false),
    [manual, set] = useState(false),
    [lot, choose] = useState<string>(),
    s = useScope();
  const finish = (id: string) => {
    show(false);
    s.navigate(
      s.href("energia", { tipo: "ponto", id, estado: s.filters.estado }),
    );
  };
  return (
    <Modal
      title="Novo ponto de atendimento"
      open={open}
      onOpenChange={(v) => {
        show(v);
        set(false);
        choose(undefined);
      }}
      trigger={
        <button className="if-primary">
          <Plus size={18} />
          Novo ponto
        </button>
      }
    >
      <div className="if-stack">
        <div className="if-tabs" role="group" aria-label="Origem do local">
          <button
            type="button"
            aria-pressed={!manual}
            onClick={() => set(false)}
          >
            <Building2 size={17} />
            Lote do parque
          </button>
          <button
            type="button"
            aria-pressed={manual}
            onClick={() => {
              set(true);
              choose(undefined);
            }}
          >
            <MapPinPlus size={17} />
            Sem lote
          </button>
        </div>
        {manual ? (
          <Form
            action="point"
            submit="Cadastrar ponto"
            after={(r) => finish(r.id)}
            review="Conferi o endereço e o responsável por este local."
            draftKey="point.manual"
          >
            <Field name="code" label="Código do ponto" />
            <Field name="label" label="Nome do local" />
            <Field name="sector" label="Setor" value={s.filters.setor} />
            <Field name="operator_name" label="Empresa ou responsável" />
            <Field
              name="external"
              label="Implantação"
              options={{ true: "Externo", false: "Interno" }}
              value="true"
              wide
            />
          </Form>
        ) : (
          <>
            <Lookup
              name="lot"
              view="lot_search"
              label="Quadra, pavilhão ou lote"
              choose={(x) => choose(x?.id)}
            />
            {lot && <RegisterLot lot={lot} key={lot} finish={finish} />}
          </>
        )}
      </div>
    </Modal>
  );
}
export function CheckLot({
  id,
  label = "Conferir responsável",
  fromMap = false,
  external,
  onFinish,
}: {
  id: string;
  label?: string;
  fromMap?: boolean;
  external?: boolean;
  onFinish?: () => void;
}) {
  const s = useScope(),
    [open, show] = useState(false);
  return s.can("technical") ? (
    <Modal
      title="Conferir ocupação"
      open={open}
      onOpenChange={show}
      trigger={
        <button className="if-e-link">
          {label}
          {label === "Conferir responsável" ? (
            <CheckCircle2 size={16} />
          ) : (
            <ArrowRight size={16} />
          )}
        </button>
      }
    >
      <RegisterLot
        lot={id}
        external={external}
        finish={(point) => {
          show(false);
          onFinish?.();
          s.navigate(
            s.href("energia", {
              tipo: "ponto",
              id: point,
              origem: fromMap ? "mapa" : "energia",
              estado: s.filters.estado,
            }),
          );
        }}
      />
    </Modal>
  ) : null;
}
