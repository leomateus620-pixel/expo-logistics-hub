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
