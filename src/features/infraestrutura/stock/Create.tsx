import { useState } from "react";
import { Building2, ClipboardPlus, PackagePlus, Tags } from "lucide-react";
import { useRead, useScope } from "../scope";
import { type Option, type Params } from "../domain";
import { Action, Field, Form, Modal, Resource } from "../ui";
import { Depots, Quantity, TargetFields, Variants } from "./parts";
import {
  itemKinds,
  depotKinds,
  requestPhases,
  type Depot,
  type Item,
  type Target,
} from "./model";

export function NewItem({ catalog }: { catalog?: Item }) {
  const s = useScope(),
    [serial, choose] = useState(false),
    [kind, assign] = useState(catalog?.kind);
  const [open, show] = useState(false);
  const title = catalog ? "Nova variante" : "Novo material";
  function toggle(value: boolean) {
    show(value);
    if (!value) {
      choose(false);
      assign(catalog?.kind);
    }
  }
  if (!s.can("stock")) return null;
  return (
    <Modal
      title={title}
      trigger={
        <button type="button" className={catalog ? "" : "if-primary"}>
          <PackagePlus size={18} />
          {title}
        </button>
      }
      open={open}
      onOpenChange={toggle}
    >
      <Form
        action="item"
        submit="Salvar material"
        params={catalog ? { catalog_id: catalog.catalog_id } : undefined}
        draftKey={"item." + (catalog?.catalog_id ?? "new")}
        after={(r) => {
          toggle(false);
          s.navigate(
            s.href("materiais", {
              estado: "stock",
              tipo: "material",
              id: r.id,
            }),
          );
        }}
      >
        {catalog ? (
          <p>
            {catalog.label} · {itemKinds[catalog.kind]} · {catalog.unit}
          </p>
        ) : (
          <>
            <Field name="label" label="Material" wide />
            <Field name="category" label="Categoria" maxLength={100} />
            <Field
              name="kind"
              label="Classe"
              options={itemKinds}
              onChange={(v) => {
                assign(v as Item["kind"]);
                if (v === "consumable") choose(false);
              }}
            />
            <Field name="unit" label="Unidade" maxLength={16} />
            {serial ? (
              <>
                <input type="hidden" name="digits" value="0" />
                <p className="if-hint">Controle por unidade inteira.</p>
              </>
            ) : (
              <Field
                name="digits"
                label="Casas decimais"
                options={{ 0: "Inteiras", 1: "Uma", 2: "Duas", 3: "Três" }}
              />
            )}
            {kind !== "consumable" && (
              <Field
                name="serialized"
                type="checkbox"
                label="Rastrear cada patrimônio por código próprio"
                optional
                onChange={() => choose((v) => !v)}
              />
            )}
          </>
        )}
        <Field name="code" label="Código da variante" maxLength={80} wide />
        <Field
          name="specification"
          type="textarea"
          label="Especificação técnica"
          maxLength={500}
          rows={2}
        />
      </Form>
    </Modal>
  );
}
export function NewDepot({ parent }: { parent?: Depot }) {
  const s = useScope(),
    [open, show] = useState(false);
  const people = useRead<Option[]>("people", {}, open);
  const title = parent ? "Novo endereço interno" : "Novo depósito";
  if (!s.can("stock") || (parent && !parent.active)) return null;
  const children = Object.fromEntries(
    Object.entries(depotKinds).filter(([k]) => k !== "depot"),
  );
  return (
    <Modal
      title={title}
      open={open}
      onOpenChange={show}
      trigger={
        <button type="button" className={parent ? "" : "if-primary"}>
          <Building2 size={17} />
          {title}
        </button>
      }
    >
      <Resource query={people}>
        {(list) => (
          <Form
            action="depot"
            params={parent ? { parent_id: parent.id } : { kind: "depot" }}
            submit="Salvar endereço"
            after={() => show(false)}
          >
            {parent && (
              <>
                <strong className="if-span">{parent.path}</strong>
                <Field
                  name="kind"
                  label="Tipo de endereço"
                  options={children}
                  wide
                />
              </>
            )}
            <Field label="Nome" name="label" />
            <Field label="Código" name="code" maxLength={80} />
            <Field name="owner_id" label="Responsável" options={list} wide />
            <Field
              name="access_rule"
              label="Regra de acesso"
              type="textarea"
              maxLength={500}
            />
          </Form>
        )}
      </Resource>
    </Modal>
  );
}
export function AssetFields({
  name = (x) => x,
  v = {},
}: {
  name?: (key: string) => string;
  v?: Params;
}) {
  const [meter, toggle] = useState(!!v.meter_type);
  return (
    <>
      <Field
        name={name("code")}
        label="Patrimônio"
        value={String(v.code ?? "")}
        maxLength={80}
      />
      <Field
        name={name("serial")}
        label="Série"
        value={String(v.serial ?? "")}
        optional={!meter}
        maxLength={100}
      />
      <Field
        name={name("is_meter")}
        type="checkbox"
        label="É um medidor"
        value={meter}
        optional
        onChange={() => toggle(!meter)}
      />
      {meter && (
        <>
          <Field
            name={name("meter_type")}
            label="Tipo de compatibilidade"
            value={String(v.meter_type ?? "")}
            wide
          />
          <Field
            name={name("capacity")}
            label="Capacidade documentada"
            type="number"
            step={0.001}
            min={0.001}
            value={String(v.capacity ?? "")}
          />
          <Field
            name={name("capacity_unit")}
            label="Unidade da capacidade"
            value={String(v.capacity_unit ?? "")}
          />
        </>
      )}
    </>
  );
}
export function NewAsset({ item }: { item?: Item }) {
  const s = useScope();
  if (!s.can("stock") || !s.can("adjust") || (item && !item.serialized))
    return null;
  return (
    <Action
      title="Patrimônio existente"
      icon={Tags}
      action="asset"
      params={item ? { item_id: item.id } : undefined}
      button="Confirmar entrada inicial"
      primary={!item}
      review="Conferi o código e a entrada inicial no inventário."
    >
      {item ? (
        <strong className="if-span">
          {item.code} · {item.label}
        </strong>
      ) : (
        <Variants options={{ serialized: true }} />
      )}
      <Depots />
      <AssetFields />
      <Field
        name="condition"
        label="Condição"
        options={{
          fit: "Apto",
          inspection: "Em vistoria",
          damaged: "Avariado",
        }}
      />
      {s.can("cost") && (
        <Field
          name="value"
          label="Valor conhecido (R$)"
          type="number"
          step={0.01}
          optional
        />
      )}
      <Field
        name="reason"
        label="Origem e justificativa"
        type="textarea"
        maxLength={500}
      />
    </Action>
  );
}
export function Requisition({
  item,
  work_id,
  request_id,
}: { item?: Item } & Target) {
  const s = useScope();
  const [selected, pick] = useState<Item>();
  const linked = work_id || request_id;
  if (!s.can("coord", "stock")) return null;
  return (
    <Action
      title="Nova requisição"
      icon={ClipboardPlus}
      action="requisition"
      primary={!item}
      button="Salvar necessidade"
      params={{
        ...(item ? { item_id: item.id } : {}),
        ...(linked ? { work_id, request_id } : {}),
      }}
    >
      {item ? (
        <strong className="if-span">
          {item.code} · {item.label}
        </strong>
      ) : (
        <Variants onPick={pick} />
      )}
      <Field
        label="Etapa"
        name="phase"
        options={requestPhases}
        value="request"
      />
      <Quantity item={item ?? selected} />
      <Field label="Necessário em" name="needed_on" type="date" optional />
      {!linked && <TargetFields />}
      <Field
        name="reason"
        label="Motivo da necessidade"
        type="textarea"
        maxLength={500}
      />
    </Action>
  );
}
