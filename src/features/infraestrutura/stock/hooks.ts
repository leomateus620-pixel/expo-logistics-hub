import { useState } from "react";
import { useScope } from "../scope";
import type { Params } from "../domain";
import { rowData } from "../forms";
import { contextTarget } from "./model";

export function useTarget() {
  const s = useScope(),
    f = s.filters;
  const clear = () =>
    s.update({ id: undefined, tipo: undefined, origem: undefined });
  const source = contextTarget(f);
  const item = f.tipo === "material" ? f.id : undefined,
    asset = f.tipo === "ativo" ? f.id : undefined;
  return {
    ...source,
    item,
    asset,
    clear,
    focused: !!(source.work_id || source.request_id || item || asset),
  };
}
export function useLineDraft(prefix: string, fields: string[]) {
  const [initial, populate] = useState<Params[] | undefined>(),
    [round, refresh] = useState(0);
  function onDraft(values: Record<string, string>) {
    const rows = rowData({ ...values }, prefix, fields);
    if (rows.length) {
      populate(rows);
      refresh((n) => n + 1);
    }
  }
  return { initial, round, onDraft };
}
