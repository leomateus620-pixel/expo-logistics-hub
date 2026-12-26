import { useEffect, useState } from "react";
import {
  Cable,
  CircleDot,
  Cylinder,
  Droplet,
  Droplets,
  Flame,
  Gauge,
  GitFork,
  MapPin,
  PlugZap,
  Route,
  ShowerHead,
  UtilityPole,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useScope, type Session } from "../scope";
import type { Filters } from "../domain";
import { type Node, type Source } from "./model";

export const waterNetworks = {
  distribution: "Abastecimento",
  hydrant_supply: "Hidrantes",
  sewage: "Esgoto",
};
export const networkPath = (power: boolean) =>
  power ? "energia" : "hidraulica";
export function networkLayer(
  p: Pick<Source, "kind" | "network"> & { drawing?: Source["drawing"] },
): Filters["camada"] {
  if (p.drawing === "A2") return "secondary";
  if (p.kind === "pole") return "poles";
  if (p.kind === "transformer") return "transformers";
  if (p.kind === "well") return "wells";
  if (p.kind === "irrigation") return "irrigation";
  return p.network === "power"
    ? "power"
    : p.network === "hydrant_supply"
      ? "hydrants"
      : "water";
}
export function planTarget(
  p: Pick<Source, "code" | "kind" | "network" | "drawing" | "historical">,
): Filters {
  return {
    tipo: "planta",
    fonte: p.code,
    origem: networkPath(p.network === "power"),
    camada: p.historical ? "legacy" : networkLayer(p),
  };
}
export function assetIcon(kind: Node["kind"]) {
  const icons: Record<Node["kind"], LucideIcon> = {
    well: Waves,
    hydrant: Flame,
    pole: UtilityPole,
    transformer: Zap,
    main: PlugZap,
    circuit: Cable,
    connection: GitFork,
    point: MapPin,
    generator: Gauge,
    pipe: Route,
    irrigation: ShowerHead,
    reservoir: Cylinder,
    supply: Droplets,
    pump: Gauge,
    tap: Droplet,
    valve: CircleDot,
    outlet: Waves,
    other: MapPin,
  };
  return icons[kind] ?? MapPin;
}
type Area = "water" | "power" | "readings" | "risks" | "parcel";
interface Cursor {
  q: string;
  offset: number;
  plan: boolean;
  historical?: boolean;
  state?: string;
  kind?: string;
  network?: Node["network"];
  drawing?: Source["drawing"];
  expanded?: string;
  context?: string;
}
interface Journey {
  cursor: Cursor;
  restore?: string;
}
const history = new WeakMap<Session["park"], Partial<Record<Area, Journey>>>();
const initial: Cursor = { q: "", offset: 0, plan: false };
// The cursor never leaves this user's mounted commission and edition.
export function useNetworkView(area: Area) {
  const { park, filters: f } = useScope();
  const context = [
    f.setor,
    f.de,
    f.ate,
    area === "parcel" ? f.id : undefined,
  ].join("|");
  const [journey] = useState<Journey>(
    () => history.get(park)?.[area] ?? { cursor: initial },
  );
  const [cursor, set] = useState(journey.cursor);
  const current =
    cursor.context === context
      ? cursor
      : { ...cursor, offset: 0, context, expanded: undefined };
  useEffect(() => {
    const memory = history.get(park) ?? {};
    memory[area] = journey;
    history.set(park, memory);
  }, [park, area, journey]);
  function update(patch: Partial<Cursor>) {
    journey.cursor = { ...current, offset: 0, expanded: undefined, ...patch };
    set(journey.cursor);
  }
  return {
    ...current,
    area,
    journey,
    update,
    search: (q: string) => update({ q }),
    reset: (plan = false, extra: Partial<Cursor> = {}) =>
      update({
        q: "",
        plan,
        historical: false,
        state: undefined,
        kind: undefined,
        network: undefined,
        drawing: undefined,
        ...extra,
      }),
    returnTo: (anchor: string) => {
      journey.restore = anchor;
    },
    page: (offset: number) => {
      journey.restore = "results";
      update({ offset });
    },
  };
}
export type NetworkView = ReturnType<typeof useNetworkView>;
export function useNetworkReturn(
  v: NetworkView | undefined,
  total: number | undefined,
  limit: number,
) {
  const journey = v?.journey;
  useEffect(() => {
    if (!v || total == null || !(v.offset && v.offset >= total)) return;
    v.page(Math.max(0, Math.floor((total - 1) / limit) * limit));
  }, [v, total, limit]);
  useEffect(() => {
    if (!journey?.restore || total == null) return;
    const frame = requestAnimationFrame(() => {
      const target =
        document.getElementById("if-h-" + journey.restore) ??
        document.getElementById("if-h-results");
      if (target) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "nearest" });
      }
      journey.restore = undefined;
    });
    return () => cancelAnimationFrame(frame);
  }, [journey, total, v?.offset, v?.area]);
}
