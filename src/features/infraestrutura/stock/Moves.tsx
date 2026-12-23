import { useState } from "react";
import {
  ArrowLeftRight,
  CalendarClock,
  History,
  ImagePlus,
  MapPin,
  MinusCircle,
  Undo2,
  Warehouse,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { dateKey, money, stamp, textLabel, time, type Params } from "../domain";
import { useScope } from "../scope";
import { Action, Field, Fold, Form, Modal, Panel } from "../ui";
import { EvidenceList } from "../Gallery";
import {
  Depots,
  Destinations,
  List,
  Quantity,
  TargetFields,
  Units,
  Variants,
} from "./parts";
import { useTarget } from "./hooks";
import {
  changeKinds,
  conditions,
  finalConditions,
  qty,
  type Asset,
  type Depot,
  type Item,
  type Movement,
  type Reservation,
} from "./model";

type Operation =
  | "consume"
  | "field"
  | "transfer"
  | "reserve"
  | "condition"
  | "write_off"
  | "carry";
const actions: Record<Operation, string> = {
  consume: "Aplicar material",
  field: "Levar a campo",
  transfer: "Transferir",
  reserve: "Reservar",
  condition: "Alterar condição",
  write_off: "Registrar baixa",
  carry: "Transferir para outra edição",
};
const confirmText: Record<Operation, string> = {
  consume: "Conferi o consumo definitivo e o destino.",
  field: "Conferi os itens e a custódia no local.",
  transfer: "Conferi a transferência entre endereços.",
  reserve: "Conferi o saldo e o prazo da reserva.",
  condition: "Conferi a condição do material.",
  write_off: "Tenho autorização e confirmo a baixa definitiva.",
  carry: "Conferi a edição, a variante e a entrega ao endereço de destino.",
};
function Edition({ source }: { source: Item }) {
  const s = useScope(),
    [context, pick] = useState("");
  const eligible = s.choices.filter(
    (x) =>
      x.edition > s.edition &&
      x.project_id === s.project_id &&
      x.rights.includes("stock"),
  );
  return (
    <>
      <Field
        name="destination"
        label="Edição de destino"
        options={eligible.map((x) => ({ id: x.id, label: String(x.edition) }))}
        onChange={pick}
        wide
      />
      {context && (
        <div key={context} className="if-stack">
          <Variants
            name="destination_item_id"
            label="Variante na edição de destino"
            options={{
              unit: source.unit,
              serialized: source.serialized,
              kind: source.kind,
            }}
            context={context}
          />
          <Depots
            name="destination_id"
            label="Endereço na edição de destino"
            context={context}
          />
        </div>
      )}
    </>
  );
}
function Editor({
  item: x,
  asset,
  reservation: r,
  initial,
  close,
}: {
  item: Item;
  asset?: Asset;
  reservation?: Reservation;
  initial: Operation;
  close: () => void;
}) {
  const s = useScope(),
    [mode, set] = useState<Operation>(initial);
  const [depot, select] = useState<Depot>();
  const [prior, change] = useState(asset?.condition || "fit");
  const moving = mode === "consume" || mode === "field",
    changeCondition = mode === "condition",
    writeOff = mode === "write_off";
  const reserve = mode === "reserve";
  const carry = s.choices.some(
    (y) =>
      y.edition > s.edition &&
      y.project_id === s.project_id &&
      y.rights.includes("stock"),
  );
  const options = Object.fromEntries(
    Object.entries(actions).filter(([key]) => {
      if (r) return (key === "consume" && !x.serialized) || key === "field";
      if (key === "write_off")
        return (
          s.can("adjust") &&
          (!asset || ["damaged", "lost"].includes(asset.condition))
        );
      if (!s.can("stock")) return false;
      if (asset && asset.condition !== "fit") return key === "condition";
      return (key !== "carry" || carry) && (key !== "consume" || !x.serialized);
    }),
  );
  const action = moving ? "move" : mode === "carry" ? "transfer" : mode;
  const addr = r?.depot_id || asset?.depot_id || depot?.id;
  const position = x.addresses.find((p) => p.depot_id === addr);
  const params: Params = {
    item_id: x.id,
    ...(asset ? { asset_id: asset.id } : {}),
    ...(moving ? { mode } : {}),
    ...(r
      ? {
          depot_id: r.depot_id,
          quantity: r.quantity,
          asset_id: r.asset_id,
          reservation_id: r.id,
        }
      : {}),
    ...(asset?.depot_id ? { depot_id: asset.depot_id } : {}),
    ...(asset && (changeCondition || writeOff)
      ? { prior: asset.condition }
      : {}),
  };
  const requirePrior = !asset && (changeCondition || writeOff);
  const available = position?.free;
  return (
    <div className="if-stack">
      <strong>
        {x.code} · {x.label} · {x.specification}
      </strong>
      <label className="if-field">
        <span>Operação</span>
        <select
          name="movement"
          value={mode}
          onChange={(event) => {
            set(event.currentTarget.value as Operation);
            select(undefined);
            change(asset?.condition || "fit");
          }}
        >
          {Object.entries(options).map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <Form
        key={mode}
        action={action}
        params={params}
        submit={actions[mode]}
        review={confirmText[mode]}
        after={close}
      >
        {requirePrior && (
          <Field
            name="prior"
            label="Condição atual"
            value={writeOff ? "" : prior}
            onChange={(v) => change(v as typeof prior)}
            options={
              writeOff
                ? { damaged: conditions.damaged, lost: conditions.lost }
                : conditions
            }
          />
        )}
        {changeCondition && (
          <Field
            name="condition"
            label="Nova condição"
            options={Object.fromEntries(
              Object.entries(conditions).filter(([k]) => k !== prior),
            )}
          />
        )}
        {r ? (
          <p>
            Reserva · {qty(r.quantity, x.unit)} ·{" "}
            {position?.label ?? "Endereço de origem"}
          </p>
        ) : (
          <>
            {asset && (
              <p>
                {asset.code} · {textLabel(finalConditions, asset.condition)}
                {asset.depot && " · " + asset.depot}
              </p>
            )}
            {!asset?.depot_id && !(writeOff && prior === "lost") && (
              <Depots
                label={
                  changeCondition && prior === "lost"
                    ? "Endereço de retorno"
                    : "Endereço de origem"
                }
                onPick={select}
              />
            )}
            {available != null && !changeCondition && !writeOff && (
              <p className="if-hint">
                Livre no endereço · {qty(available, x.unit)}
              </p>
            )}
            {x.serialized && !asset && <Units item={x.id} depot={addr} />}
            <Quantity item={x} one={x.serialized} />
          </>
        )}
        {mode === "transfer" && (
          <Depots label="Endereço de destino" name="destination_id" />
        )}
        {mode === "carry" && <Edition source={x} />}
        {reserve && (
          <>
            <Field
              label="Início da reserva"
              name="starts_at"
              type="datetime-local"
              optional
              hint="Em branco para reservar agora."
            />
            <Field
              label="Fim da reserva"
              name="ends_at"
              type="datetime-local"
              optional={!x.serialized}
            />
          </>
        )}
        {(moving || reserve) && (
          <TargetFields initial={r} location={moving} require={moving} />
        )}
        {mode === "field" && (
          <Field name="custodian" label="Responsável pela guarda" wide />
        )}
        {!reserve && (
          <Field
            name="document"
            label="Documento de referência"
            optional
            wide
          />
        )}
        <Field
          name="reason"
          label="Motivo"
          type="textarea"
          maxLength={500}
          rows={2}
        />
      </Form>
    </div>
  );
}
export function Move({
  item,
  asset,
  reservation,
  initial,
}: {
  item: Item;
  asset?: Asset;
  reservation?: Reservation;
  initial?: Operation;
}) {
  const s = useScope(),
    [open, show] = useState(false);
  const loss = !!asset && ["lost", "damaged"].includes(asset.condition);
  if (
    !s.can("stock", "adjust") ||
    (asset && !["depot", "lost"].includes(asset.custody)) ||
    (!s.can("stock") && asset && !loss)
  )
    return null;
  if (!s.can("stock") && !asset && !item.damaged && !item.lost) return null;
  const mode = !s.can("stock")
    ? "write_off"
    : (initial ??
      (loss || asset?.condition === "inspection"
        ? "condition"
        : item.kind === "consumable"
          ? "consume"
          : "field"));
  const title = reservation
    ? "Usar reserva"
    : mode === "write_off"
      ? actions.write_off
      : initial === "reserve"
        ? "Reservar"
        : "Movimentar";
  const Icon = initial === "reserve" ? CalendarClock : ArrowLeftRight;
  return (
    <Modal
      title={title}
      trigger={
        <button
          type="button"
          className={initial === "reserve" ? "" : "if-primary"}
        >
          <Icon size={17} />
          {title}
        </button>
      }
      open={open}
      onOpenChange={show}
    >
      <Editor
        item={item}
        asset={asset}
        reservation={reservation}
        initial={mode}
        close={() => show(false)}
      />
    </Modal>
  );
}
function reservationWindow(r: Reservation) {
  if (!r.ends_at) return "A partir de " + stamp(r.starts_at);
  const today = dateKey(new Date(r.starts_at)) === dateKey(new Date(r.ends_at));
  return (
    stamp(r.starts_at) + " até " + (today ? time(r.ends_at) : stamp(r.ends_at))
  );
}
export function Reservations({ item, asset }: { item: Item; asset?: Asset }) {
  const s = useScope(),
    list = item.reservations.filter((r) => !asset || r.asset_id === asset.id);
  const purposes = {
    work: "Reserva avulsa",
    loan: "Empréstimo",
    meter: "Medição",
  };
  if (!list.length) return null;
  return (
    <Fold
      title={"Reservas · " + list.length}
      icon={CalendarClock}
      open={!!asset && list.some((r) => r.needs_transfer)}
    >
      {list.map((r) => (
        <div className="if-row if-stock-reservation" key={r.id}>
          <div>
            <strong>
              {qty(r.quantity, item.unit)} · {purposes[r.purpose]}
            </strong>
            {r.asset_id && !asset && (
              <Link
                className="if-text"
                to={s.href("materiais", {
                  estado: "assets",
                  tipo: "ativo",
                  id: r.asset_id,
                })}
              >
                Patrimônio {r.asset_code}
              </Link>
            )}
            <small>
              <CalendarClock size={15} />
              {reservationWindow(r)}
            </small>
            {r.current_depot_id && r.current_depot_id !== r.depot_id && (
              <small>
                <Warehouse size={15} />
                Agora em{" "}
                {item.addresses.find((x) => x.depot_id === r.current_depot_id)
                  ?.label || "outro endereço"}
              </small>
            )}
            <small className="if-stock-pickup">
              <MapPin size={15} />
              Retirada · {r.pickup}
            </small>
            <Destinations {...r} />
          </div>
          {r.needs_transfer && s.can("stock") && (
            <Action
              action="transfer"
              title="Transferir para retirada"
              icon={ArrowLeftRight}
              primary
              params={{
                item_id: item.id,
                asset_id: r.asset_id,
                pickup_id: r.id,
                quantity: r.quantity,
                depot_id: r.current_depot_id,
                destination_id: r.depot_id,
              }}
              review={`Conferi o patrimônio ${r.asset_code} e a chegada em ${r.pickup}.`}
            >
              <Field label="Motivo" name="reason" maxLength={500} wide />
            </Action>
          )}
          {r.purpose === "work" && s.can("stock") && (
            <>
              {r.ready && <Move item={item} reservation={r} />}
              <Action
                action="release"
                title="Liberar reserva"
                params={{ id: r.id }}
                icon={MinusCircle}
                review="Confirmo a liberação desta reserva."
              >
                <Field label="Motivo" name="reason" maxLength={500} wide />
              </Action>
            </>
          )}
        </div>
      ))}
    </Fold>
  );
}
function Record({ entry: m }: { entry: Movement }) {
  const s = useScope();
  const locations = [m.depot, m.destination].filter(Boolean).join(" → ");
  const basisLabel =
    m.kind === "carry_in" || m.kind === "carry_out"
      ? "Base transferida"
      : "Apropriação";
  return (
    <article className="if-stack if-stock-event">
      <header className="if-section">
        <h3>
          {textLabel(changeKinds, m.kind)} · {qty(m.quantity, m.unit)}
        </h3>
        <small>
          {m.author} · {stamp(m.at)}
        </small>
      </header>
      <p>
        <Link
          className="if-text"
          to={s.href("materiais", { tipo: "material", id: m.item_id })}
        >
          {m.code} · {m.label}
        </Link>
        {m.asset_code && " · " + m.asset_code}
      </p>
      {locations && <p>{locations}</p>}
      {m.prior && m.condition && m.prior !== m.condition && (
        <p>
          {textLabel(finalConditions, m.prior)} →{" "}
          {textLabel(finalConditions, m.condition)}
        </p>
      )}
      <small>
        {[
          m.reason,
          m.document,
          m.basis != null && s.can("cost")
            ? `${basisLabel}${m.basis_partial ? " parcial" : ""} · ${money(m.basis)}`
            : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      {m.reversed_id && (
        <small>Estorno do lançamento {m.reversed_id.slice(0, 8)}</small>
      )}
      <Destinations {...m} />
      {s.can("stock", "audit") && (
        <Fold title="Fotos e documentos" icon={ImagePlus}>
          <EvidenceList
            compact
            kind="stock"
            target={{ movement_id: m.id, kind: "stock" }}
            allow={s.can("stock")}
          />
        </Fold>
      )}
      {s.can("stock") && m.reversible && (
        <div className="if-actions">
          <Action
            title="Estornar movimento"
            icon={Undo2}
            action="reverse_move"
            params={{ id: m.id }}
            button="Confirmar estorno"
            review="Conferi a posse e confirmo o estorno integral do movimento."
          >
            <p>
              {textLabel(changeKinds, m.kind)} · {qty(m.quantity, m.unit)} ·{" "}
              {locations}
            </p>
            <Field
              label="Motivo do estorno"
              name="reason"
              type="textarea"
              maxLength={500}
            />
          </Action>
        </div>
      )}
    </article>
  );
}
export function Movements({
  item,
  asset,
  depot,
  loan,
}: {
  item?: string;
  asset?: string;
  depot?: string;
  loan?: string;
}) {
  const s = useScope(),
    ctx = useTarget(),
    nested = !!(item || asset || depot || loan);
  const params = nested
    ? { item_id: item, asset_id: asset, depot_id: depot, loan_id: loan }
    : {
        item_id: ctx.item,
        asset_id: ctx.asset,
        work_id: ctx.work_id,
        request_id: ctx.request_id,
      };
  return (
    <Panel title="Movimentações" icon={History}>
      <List<Movement>
        view="movements"
        params={{ ...s.period, ...params }}
        options={{ "": "Todos os movimentos", ...changeKinds }}
        filter="kind"
        placeholder="Material, patrimônio ou endereço"
        empty="Sem movimentações"
        reset={!nested && ctx.focused ? ctx.clear : undefined}
      >
        {(rows) => (
          <div className="if-stack">
            {rows.map((x) => (
              <Record key={x.id} entry={x} />
            ))}
          </div>
        )}
      </List>
    </Panel>
  );
}
