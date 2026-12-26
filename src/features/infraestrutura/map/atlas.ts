import type { Coordinate } from "@/features/commercial-map/types";
import type { mounts } from "../network/model";

export type Drawing = "A0" | "A2" | "A3";
export type StationKind =
  | "pole"
  | "transformer"
  | "connection"
  | "hydrant"
  | "well"
  | "irrigation"
  | "reservoir"
  | "supply"
  | "valve"
  | "tap"
  | "other";
export interface Station {
  code: string;
  kind: StationKind;
  label: string;
  network: "power" | "distribution" | "hydrant_supply";
  xz: Coordinate;
  drawing: Drawing;
  uv?: Coordinate;
  support?: string;
  lot?: string;
}
export interface WaterRoute {
  code: string;
  label: string;
  network: "distribution" | "hydrant_supply";
  path: Coordinate[];
  drawing: Drawing;
  mm?: number;
}
export interface Atlas {
  reference: string | null;
  points: Station[];
  routes: WaterRoute[];
}
export interface Linkage {
  node: string;
  code: string;
  label: string;
  sector: string;
  stale: boolean;
  mount?: {
    mode: keyof typeof mounts;
    pole?: string;
    position?: Coordinate;
    height?: number;
    offset?: number;
    rotation?: number;
  };
}
// The commission identified the rectangular green A3 markers as electrical
// transformers as well as hydrants. The seven circular tank symbols are
// excluded. Each code corresponds to a checked source glyph; distance is
// never used as an electrical classification or as evidence of a support.
const declaredTransformerHydrants = new Map([
  ["transformer-ref-002", "hydrant-01"],
  ["transformer-ref-003", "hydrant-03"],
  ["transformer-ref-004", "hydrant-02"],
  ["transformer-ref-005", "hydrant-04"],
  ["transformer-ref-006", "hydrant-05"],
  ["transformer-ref-007", "hydrant-06"],
  ["transformer-ref-013", "hydrant-07"],
  ["transformer-ref-014", "hydrant-08"],
  ["transformer-ref-015", "hydrant-09"],
  ["transformer-ref-016", "hydrant-10"],
  ["transformer-ref-017", "hydrant-11"],
  ["transformer-ref-019", "hydrant-12"],
  ["transformer-ref-020", "hydrant-13"],
]);
export function declaredTransformer(code: string) {
  return declaredTransformerHydrants.has(code);
}
export function coLocatedHydrant(code: string) {
  return declaredTransformerHydrants.get(code);
}
export function confirmedMount(
  mount?: Linkage["mount"],
): mount is NonNullable<Linkage["mount"]> {
  if (!mount) return false;
  if (mount.mode === "pole")
    return (
      !!mount.pole &&
      Number.isFinite(mount.height) &&
      Number.isFinite(mount.offset) &&
      Number.isFinite(mount.rotation)
    );
  return ["ground", "facade", "reception"].includes(mount.mode);
}
export const digits = (code: string) => code.split("-").at(-1);
export const poleName = (code: string) =>
  "Poste " + (code.startsWith("pole-a0") ? "A0 " : "") + digits(code);
export function referenceName(d: Drawing) {
  return d === "A0"
    ? "Planta A0"
    : d === "A2"
      ? "Hidráulica complementar · A2"
      : "Rede elétrica · A3";
}
export function shortLot(code: string | undefined) {
  const m = code?.match(/^Q-([A-Z]+)-(\d+)$/);
  return m ? "Quadra " + m[1] + " · Lote " + m[2] : code;
}
