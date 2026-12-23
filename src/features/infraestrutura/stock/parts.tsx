import { type ReactNode, useDeferredValue, useState } from "react";
import { ArrowUpRight, ChevronLeft, Search } from "lucide-react";
import { Link } from "@/lib/app-router";
import { useRead, useScope } from "../scope";
import { type Page, type Params, type Place, type Ticket } from "../domain";
import { Lookup } from "../rows";
import { Empty, Field, Pager, Resource } from "../ui";
import {
  precision,
  variant,
  type Asset,
  type Depot,
  type Item,
  type Target,
} from "./model";

export function List<T>({
  view,
  params = {},
  placeholder,
  empty,
  children,
  options,
  filter = "state",
  initial = "",
  onFilter,
  reset,
  limit = 15,
  controls,
  action,
  targetEmpty,
}: {
  view: string;
  params?: Params;
  placeholder: string;
  empty: string;
  options?: Record<string, string>;
  filter?: string;
  initial?: string;
  onFilter?: (value: string) => void;
  reset?: () => void;
  children: (data: T[], total: number) => ReactNode;
  limit?: number;
  controls?: ReactNode;
  action?: ReactNode;
  targetEmpty?: string;
}) {
  const [query, search] = useState(""),
    [offset, move] = useState(0),
    [local, choose] = useState(initial);
  const q = useDeferredValue(query.trim()),
    state = onFilter ? initial : local;
  const page = useRead<Page<T>>(view, {
    ...params,
    ...(state ? { [filter]: state } : {}),
    q: q || undefined,
    limit,
    offset,
  });
  function change(value: string) {
    move(0);
    if (onFilter) onFilter(value);
    else choose(value);
  }
  const clear = () => {
    search("");
    change("");
    reset?.();
  };
  return (
    <>
      <div className="if-stock-filters">
        <label className="if-search">
          <Search size={18} />
          <input
            type="search"
            aria-label={placeholder}
            placeholder={placeholder}
            maxLength={150}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              move(0);
            }}
          />
        </label>
        {options && (
          <select
            aria-label="Filtrar registros"
            value={state}
            onChange={(e) => change(e.target.value)}
          >
            {Object.entries(options).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        )}
        {controls}
      </div>
      <Resource query={page}>
        {(result) => (
          <>
            {result.rows.length ? (
              children(result.rows, result.total)
            ) : q || state || reset || offset > 0 ? (
              <Empty
                title={
                  targetEmpty && !q && !state && !offset
                    ? targetEmpty
                    : "Nenhum resultado neste filtro"
                }
                action={
                  <button type="button" onClick={clear}>
                    Limpar filtros
                  </button>
                }
              />
            ) : (
              <Empty title={empty} action={action} />
            )}
            <Pager
              total={result.total}
              limit={limit}
              offset={offset}
              set={move}
            />
          </>
        )}
      </Resource>
    </>
  );
}

export function Depots({
  label = "Endereço",
  name = "depot_id",
  value,
  context,
  optional,
  onPick,
}: {
  label?: string;
  name?: string;
  value?: string;
  context?: string;
  optional?: boolean;
  onPick?: (x?: Depot) => void;
}) {
  return (
    <Lookup<Depot>
      label={label}
      name={name}
      view="depots"
      params={{ active: true }}
      format={(d) => d.code + " · " + d.path}
      context={context}
      value={value}
      optional={optional}
      choose={onPick}
    />
  );
}
export function Variants({
  label = "Material e variante",
  name = "item_id",
  value,
  options,
  onPick,
  context,
}: {
  label?: string;
  name?: string;
  value?: string;
  options?: Params;
  onPick?: (x?: Item) => void;
  context?: string;
}) {
  return (
    <Lookup<Item>
      label={label}
      name={name}
      view="stock"
      params={options}
      format={variant}
      value={value}
      choose={onPick}
      context={context}
    />
  );
}
export function Units({
  item,
  depot,
  name = "asset_id",
  value,
  options,
}: {
  item: string;
  depot?: string;
  name?: string;
  value?: string;
  options?: Params;
}) {
  return (
    <Lookup<Asset>
      key={[item, depot, options?.from, options?.to].join("/")}
      label="Patrimônio"
      name={name}
      view="assets"
      params={{ item_id: item, depot_id: depot, ...options }}
      format={(a) => [a.code, a.serial, a.depot].filter(Boolean).join(" · ")}
      value={value}
    />
  );
}
export function Quantity({
  item,
  name = "quantity",
  label = "Quantidade",
  value,
  max,
  zero = false,
  one = false,
  optional = false,
}: {
  item?: Pick<Item, "unit" | "digits">;
  name?: string;
  label?: string;
  value?: number | string;
  max?: number;
  zero?: boolean;
  one?: boolean;
  optional?: boolean;
}) {
  const step = precision(item?.digits);
  return (
    <Field
      name={name}
      label={label + (item?.unit ? " (" + item.unit + ")" : "")}
      type="number"
      min={zero ? 0 : step}
      max={max}
      step={step}
      readOnly={one}
      optional={optional}
      value={one ? 1 : value}
    />
  );
}
export function Point({ optional = true }: { optional?: boolean }) {
  const locations = useRead<Place[]>("locations");
  return (
    <Resource query={locations}>
      {(rows) => (
        <Field
          name="location_id"
          label="Local no parque"
          options={rows.map((l) => ({
            id: l.id,
            label: l.code + " · " + l.label,
          }))}
          optional={optional}
        />
      )}
    </Resource>
  );
}
export function TargetFields({
  initial = {},
  require = false,
  location = false,
}: {
  initial?: Target;
  require?: boolean;
  location?: boolean;
}) {
  const [kind, choose] = useState(
    initial.work_id ? "work" : initial.request_id ? "request" : "",
  );
  const choices: Record<string, string> = { work: "Obra", request: "Demanda" };
  if (require && location) choices.place = "Local no parque";
  return (
    <>
      <Field
        name="reference"
        label="Vincular a"
        options={choices}
        value={kind}
        onChange={choose}
        optional={!require}
        placeholder={require ? "Selecione" : "Sem vínculo"}
      />
      {kind === "work" && (
        <Lookup
          view="works"
          name="work_id"
          label="Obra"
          value={initial.work_id}
        />
      )}
      {kind === "request" && (
        <Lookup<Ticket>
          view="requests"
          name="request_id"
          label="Demanda"
          format={(t) => t.protocol + " · " + t.place}
          value={initial.request_id}
        />
      )}
      {location && <Point optional={kind !== "place"} />}
    </>
  );
}
export function Destinations({
  work_id,
  request_id,
  loan_id,
  work,
}: {
  work_id?: string;
  request_id?: string;
  loan_id?: string;
  work?: string;
}) {
  const s = useScope();
  if (!work_id && !request_id && !loan_id) return null;
  return (
    <div className="if-inline if-stock-links">
      {work_id && (
        <Link
          className="if-text"
          to={s.href("obras/" + work_id)}
          state={{ infraOrigin: "materiais" }}
        >
          {work || "Abrir obra"} <ArrowUpRight size={16} />
        </Link>
      )}
      {request_id && (
        <Link
          className="if-text"
          to={s.href("demandas/" + request_id)}
          state={{ infraOrigin: "materiais" }}
        >
          Abrir demanda <ArrowUpRight size={16} />
        </Link>
      )}
      {loan_id && s.can("stock", "audit") && (
        <Link
          className="if-text"
          to={s.href("materiais/emprestimos/" + loan_id, s.filters)}
        >
          Abrir empréstimo <ArrowUpRight size={16} />
        </Link>
      )}
    </div>
  );
}
export function StockReturn({ path, label }: { path: string; label: string }) {
  return (
    <Link className="if-text" to={path}>
      <ChevronLeft size={17} />
      {label}
    </Link>
  );
}
