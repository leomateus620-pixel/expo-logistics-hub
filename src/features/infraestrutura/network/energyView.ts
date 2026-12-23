import { useEffect, useState } from "react";
import { useScope, type Session } from "../scope";

export type ListTab = "sites" | "food" | "meters";
type Cursor = {
  q: string;
  offset: number;
  compact: boolean;
  anchor: string;
  expanded?: string;
  context?: string;
};
type Journey = Partial<Record<ListTab, Cursor>> & {
  state?: string;
  restore?: string;
};

// The key belongs to a single mounted workspace (user, organization, edition
// and permissions). No search terms or responses go to the URL or storage.
const journeys = new WeakMap<Session["park"], Journey>();
export function useEnergyView(tab: ListTab) {
  const { park, filters: f } = useScope();
  const [journey] = useState<Journey>(() => journeys.get(park) ?? {});
  const context = [
    f.setor,
    f.de,
    f.ate,
    f.estado,
    f.tipo === "ativo" ? f.id : "",
  ].join("|");
  const [cursor, change] = useState<Cursor>(
    () => journey[tab] ?? { q: "", offset: 0, compact: false, anchor: "" },
  );
  const current =
    cursor.context === context
      ? cursor
      : {
          ...cursor,
          q: f.tipo === "ativo" ? "" : cursor.q,
          context,
          offset: 0,
          expanded: undefined,
        };
  useEffect(() => {
    journeys.set(park, journey);
  }, [park, journey]);
  function update(patch: Partial<Cursor>) {
    const next = { ...current, ...patch };
    journey[tab] = next;
    change(next);
  }
  return {
    ...current,
    journey,
    update,
    search: (q: string) => update({ q, offset: 0, expanded: undefined }),
    move: (offset: number) => update({ offset, expanded: undefined }),
    page: (offset: number) => {
      journey.restore = "results";
      update({ offset, expanded: undefined });
    },
    restore: (id: string) => {
      journey.restore = id;
    },
  };
}
export type EnergyView = ReturnType<typeof useEnergyView>;

export function useEnergyReturn(view: EnergyView, ready: boolean) {
  const { journey } = view;
  useEffect(() => {
    if (!ready || !journey.restore) return;
    const frame = requestAnimationFrame(() => {
      const el =
        document.getElementById("if-energy-" + journey.restore) ??
        document.getElementById("if-energy-results");
      if (el) {
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: "nearest" });
      }
      journey.restore = undefined;
    });
    return () => cancelAnimationFrame(frame);
  });
}

export function useLastPage(
  view: EnergyView,
  total: number | undefined,
  limit: number,
) {
  const { offset, move } = view;
  useEffect(() => {
    if (total != null && offset && offset >= total)
      move(Math.max(0, Math.floor((total - 1) / limit) * limit));
  }, [offset, total, limit, move]);
}

export function countOf(n: number, singular: string, plural: string) {
  return n.toLocaleString("pt-BR") + " " + (n === 1 ? singular : plural);
}
