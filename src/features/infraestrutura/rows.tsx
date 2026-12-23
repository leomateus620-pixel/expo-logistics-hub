import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Copy, Plus, Search, Trash2 } from "lucide-react";
import { type Params, type Page } from "./domain";
import { useQuery } from "@tanstack/react-query";
import { read } from "./api";
import { useScope, identity, volatile } from "./scope";
import { Field, Pager, Resource } from "./ui";
type Line = { key: number; values: Params };
export function Lines({
  legend,
  add,
  children,
  initial = [{}],
  max = 100,
  duplicate = false,
  onChange,
  prefix,
}: {
  legend: string;
  add: string;
  children: (
    name: (field: string) => string,
    values: Params,
    index: number,
  ) => ReactNode;
  initial?: Params[];
  max?: number;
  duplicate?: boolean;
  onChange?: (values: Params[]) => void;
  prefix: string;
}) {
  const [rows, set] = useState<Line[]>(() =>
    initial.map((values, key) => ({ values, key })),
  );
  const next = useRef(rows.length);
  const list = useRef<HTMLDivElement>(null);
  const focusAfterEdit = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const key = focusAfterEdit.current;
    if (key === undefined) return;
    focusAfterEdit.current = undefined;
    const row = list.current?.querySelector<HTMLElement>(
      `:scope > [data-row-key="${key}"]`,
    );
    row
      ?.querySelector<HTMLElement>(
        'input:not([type="hidden"]):enabled, select:enabled, textarea:enabled, button:enabled',
      )
      ?.focus();
  }, [rows]);
  const append = (values: Params) => {
    const key = next.current++;
    focusAfterEdit.current = key;
    update([...rows, { key, values }]);
  };
  const update = (updated: Line[]) => {
    set(updated);
    onChange?.(updated.map((r) => r.values));
  };
  return (
    <div className="if-span if-stack" ref={list}>
      {rows.map(({ key, values }, i) => (
        <fieldset
          className="if-lines"
          key={key}
          data-row-key={key}
          onChange={(e) => {
            const el = e.target;
            if (!(
              el instanceof HTMLInputElement ||
              el instanceof HTMLSelectElement ||
              el instanceof HTMLTextAreaElement
            ))
              return;
            if (!el.name.startsWith(prefix + "." + key + ".")) return;
            const col = el.name.split(".")[2],
              value =
                el instanceof HTMLInputElement && el.type === "checkbox"
                  ? el.checked
                  : el.value;
            update(
              rows.map((r) =>
                r.key === key
                  ? { key, values: { ...values, [col]: value } }
                  : r,
              ),
            );
          }}
        >
          <legend>
            {legend} {i + 1}
          </legend>
          <div className="if-form">
            {children((col) => prefix + "." + key + "." + col, values, i)}
          </div>
          {(duplicate || rows.length > 1) && (
            <div className="if-inline">
              {duplicate && rows.length < max && (
                <button type="button" onClick={() => append({ ...values })}>
                  <Copy size={16} />
                  Duplicar linha
                </button>
              )}
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    focusAfterEdit.current = (rows[i + 1] ?? rows[i - 1]).key;
                    update(rows.filter((r) => r.key !== key));
                  }}
                >
                  <Trash2 size={16} />
                  Remover
                </button>
              )}
            </div>
          )}
        </fieldset>
      ))}
      {rows.length < max && (
        <button type="button" onClick={() => append({})}>
          <Plus size={16} />
          {add}
        </button>
      )}
    </div>
  );
}

interface Named {
  id: string;
  label?: string;
  title?: string;
  name?: string;
  code?: string;
  version?: number;
  sector?: string;
  unit?: string;
}
const title = (o: Named) =>
  [o.code, o.label ?? o.title ?? o.name, o.unit, o.sector]
    .filter(Boolean)
    .join(" · ");
export function Lookup<T extends Named>({
  view,
  params = {},
  label,
  name,
  optional,
  value,
  format = title,
  choose,
  context,
}: {
  view: string;
  context?: string;
  params?: Params;
  label: string;
  name: string;
  optional?: boolean;
  value?: string;
  format?: (x: T) => string;
  choose?: (x: T | undefined) => void;
}) {
  const [q, search] = useState(""),
    [offset, move] = useState(0),
    [selected, select] = useState<T>();
  const s = useScope(),
    id = context ?? s.id;
  const filter = { ...params, q: q || undefined, limit: 40, offset };
  const result = useQuery({
    ...volatile,
    queryKey: [...identity(s), "lookup", id, view, filter],
    queryFn: ({ signal }) => read<Page<T>>(id, view, filter, signal),
  });
  const data = {
    ...result,
    value: result.error ? undefined : result.data?.data,
  };
  return (
    <div className="if-stack">
      {(!!q || offset > 0 || (data.value?.total ?? 0) > 40) && (
        <label className="if-field">
          <span>
            <Search size={15} /> Buscar por {label.toLowerCase()}
          </span>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              move(0);
              search(e.target.value);
            }}
          />
        </label>
      )}
      <Resource query={data}>
        {({ rows, total }) => (
          <>
            <Field
              name={name}
              label={label}
              value={selected?.id ?? value}
              options={(selected && !rows.some((o) => o.id === selected.id)
                ? [selected, ...rows]
                : rows
              ).map((o) => ({ id: o.id, label: format(o) }))}
              optional={optional}
              onChange={(id) => {
                const obj = rows.find((x) => x.id === id);
                select(obj);
                choose?.(obj);
              }}
              hint={total === 0 ? "Nenhum registro encontrado." : undefined}
            />
            <Pager limit={40} offset={offset} set={move} total={total} />
          </>
        )}
      </Resource>
    </div>
  );
}
