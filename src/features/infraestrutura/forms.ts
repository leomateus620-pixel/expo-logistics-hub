import type { Params } from "./domain";

export function formValues(form: HTMLFormElement): Params {
  const data = new FormData(form),
    out: Params = {};
  for (const [key, value] of data)
    if (typeof value === "string" && value.trim()) out[key] = value.trim();
  for (const el of form.querySelectorAll<HTMLInputElement>(
    'input[type="checkbox"][name]',
  ))
    out[el.name] = el.checked;
  for (const el of form.querySelectorAll<HTMLInputElement>(
    'input[type="datetime-local"][name]',
  )) {
    if (el.value) out[el.name] = el.value + "-03:00";
  }
  return out;
}

/** Names belong to a row identity, independent of its current visual order. */
export function rowData(data: Params, prefix: string, cols: string[]) {
  const rows = new Map<string, Params>();
  for (const name of Object.keys(data)) {
    const [root, id, col] = name.split(".");
    if (root !== prefix || !id || !cols.includes(col)) continue;
    if (!rows.has(id)) rows.set(id, {});
    rows.get(id)![col] = data[name];
    delete data[name];
  }
  return [...rows.values()];
}
