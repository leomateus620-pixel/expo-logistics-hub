import type { Coordinate } from "@/features/commercial-map/types";
import {
  confirmedMount,
  declaredTransformer,
  type Atlas,
  type Linkage,
  type Station,
  type WaterRoute,
} from "../map/atlas";

import { hasPhotoTransformer, photoTransformer } from "../map/photoTransformer";

export type PlanStation = Omit<Station, "drawing"> & {
  drawing: Station["drawing"] | "photo";
  historical?: boolean;
};
export interface PlanOutline {
  type: string;
  rings: Coordinate[][];
}
export interface NetworkSheet extends Atlas {
  frame: PlanOutline[];
  historical?: boolean;
  points: (Station & { historical?: boolean })[];
  photo_parcel?: Coordinate[] | null;
  mounts: Pick<Linkage, "code" | "mount">[];
}
export type PlanFeature = PlanStation | WaterRoute;
export interface Viewport {
  cx: number;
  cy: number;
  width: number;
  height: number;
}

// A plan symbol for a pole-mounted unit sits on the support axis. The small
// hardware offset of the 3D housing and its lead are not surveying coordinates.
export function placePlanStations(sheet: NetworkSheet): PlanStation[] {
  const mounts = new Map(sheet.mounts.map((item) => [item.code, item.mount]));
  const originals = new Map(sheet.points.map((p) => [p.code, p]));
  const stations: PlanStation[] = sheet.points
    .filter(
      (station) =>
        station.kind !== "transformer" ||
        station.historical ||
        declaredTransformer(station.code) ||
        confirmedMount(mounts.get(station.code)),
    )
    .map((station) => {
      if (station.kind !== "transformer" || station.historical) return station;
      const approved = mounts.get(station.code);
      if (approved && approved.mode !== "pole") {
        return approved.position
          ? { ...station, xz: approved.position }
          : station;
      }
      const host = originals.get(approved?.pole ?? "");
      return host?.kind === "pole" ? { ...station, xz: host.xz } : station;
    });
  if (hasPhotoTransformer(sheet.photo_parcel)) {
    stations.push({
      code: photoTransformer.id,
      kind: "transformer",
      label: "Transformador da Exporural · referência fotográfica",
      network: "power",
      xz: photoTransformer.position,
      drawing: "photo",
      lot: photoTransformer.lotIdentifier,
    });
  }
  return stations;
}
export function drawingBounds(
  points: PlanStation[],
  routes: WaterRoute[],
  focus?: PlanFeature,
): Viewport {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  function include([x, z]: Coordinate) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, z);
    bottom = Math.max(bottom, z);
  }
  if (focus) {
    if ("path" in focus) focus.path.forEach(include);
    else include(focus.xz);
  } else {
    points.forEach((p) => include(p.xz));
    routes.forEach((r) => r.path.forEach(include));
  }
  if (!Number.isFinite(left)) return { cx: 0, cy: 0, width: 60, height: 40 };
  return {
    cx: (left + right) / 2,
    cy: (top + bottom) / 2,
    width: Math.max(focus ? 36 : 60, right - left + 9),
    height: Math.max(focus ? 24 : 40, bottom - top + 8),
  };
}
export function clampCenter(
  value: number,
  center: number,
  span: number,
  zoom: number,
) {
  const travel = (span - span / zoom) / 2;
  return Math.max(center - travel, Math.min(value, center + travel));
}
