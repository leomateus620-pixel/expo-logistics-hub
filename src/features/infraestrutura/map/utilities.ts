import { EXPORURAL_SCENE_CORRECTIONS } from "@/features/commercial-map/data/exporuralSceneCorrections";
import { type Located, type Layer, midway } from "./model";
import {
  referenceName,
  shortLot,
  poleName,
  type Atlas,
  type Linkage,
  type Station,
} from "./atlas";
import type { Grid } from "./grid";
import type { InventoryLot } from "./model";
import { mounts } from "../network/model";
const powerLayers: Partial<Record<Station["kind"], Layer>> = {
  pole: "poles",
  transformer: "transformers",
  hydrant: "hydrants",
  well: "wells",
  irrigation: "irrigation",
};
export function utilities(
  atlas: Atlas,
  grid: Grid | undefined,
  links: Linkage[],
  lots: InventoryLot[],
): Located[] {
  const bound = new Map(links.map((v) => [v.code, v]));
  const parcels = new Map(lots.map((v) => [v.publicIdentifier, v.id]));
  const points: Located[] = atlas.points.map((p) => {
    const approved = bound.get(p.code);
    const site = grid?.positions.get(p.code);
    const drawing = p.drawing;
    const layer =
      drawing === "A2" ? "secondary" : (powerLayers[p.kind] ?? "water");
    const support = site?.bracket?.host ?? undefined;
    const mount = approved?.mount;
    const label =
      approved && approved.label !== p.label
        ? p.label + " · " + approved.label
        : p.label;
    const hint = mount
      ? mounts[mount.mode] + (mount.pole ? " · " + poleName(mount.pole) : "")
      : p.kind === "transformer"
        ? (support ? poleName(support) : "Suporte do conjunto") +
          " · representação visual"
        : undefined;
    const anchor = site?.renderPosition ?? p.xz;
    return {
      id: "plan-" + p.code,
      layer,
      label,
      node_id: approved?.node,
      sector: approved?.sector ?? shortLot(p.lot) ?? referenceName(drawing),
      lot_id: p.lot ? parcels.get(p.lot) : undefined,
      hint,
      anchor,
      altitude: site ? site.groundElevation + site.node.height : 0.15,
      technical: {
        kind: p.kind,
        code: p.code,
        drawing,
        mount,
        lot: p.lot,
        support,
        original: p.xz,
      },
      outdated: !!approved?.stale,
    };
  });
  for (const r of atlas.routes) {
    const secondary = r.drawing === "A2";
    points.push({
      id: "plan-" + r.code,
      layer: secondary
        ? "secondary"
        : r.network === "distribution"
          ? "water"
          : "hydrants",
      label: r.label,
      shape: "line",
      path: r.path,
      anchor: midway(r.path),
      altitude: 0.18,
      technical: { code: r.code, kind: "route", drawing: r.drawing, mm: r.mm },
      sector:
        r.network === "distribution"
          ? "Abastecimento"
          : "Alimentação dos hidrantes",
      hint: r.mm
        ? "Diâmetro anotado · " + r.mm + " mm"
        : referenceName(r.drawing),
    });
  }
  if (grid?.layout.independentAssemblyY != null) {
    const x = EXPORURAL_SCENE_CORRECTIONS.transformer;
    points.push({
      id: "plan-" + x.id,
      layer: "transformers",
      label: "Transformador da ExpoRural",
      sector: "Quadra R · Lote 34",
      anchor: x.position,
      altitude:
        grid.layout.independentAssemblyY +
        x.dimensions.platformHeight +
        x.dimensions.equipmentHeight,
      technical: {
        code: x.id,
        kind: "assembly",
        drawing: "photo",
        lot: x.lotIdentifier,
      },
      lot_id: parcels.get(x.lotIdentifier),
      hint: "Conjunto em dois postes · referência fotográfica",
    });
  }
  if (grid) {
    const byId = new Map(grid.layout.placements.map((p) => [p.node.id, p]));
    for (const span of grid.connections) {
      if (span.kind !== "PRIMARY_ALIGNMENT") continue;
      const a = byId.get(span.fromNodeId),
        b = byId.get(span.toNodeId);
      if (!a || !b) continue;
      const path = [a.renderPosition, b.renderPosition];
      points.push({
        id: "plan-" + span.id,
        layer: "wires",
        label:
          poleName(a.node.sourceMarkerId) +
          " → " +
          poleName(b.node.sourceMarkerId),
        sector: "Rede elétrica",
        shape: "line",
        path,
        anchor: midway(path),
        heights: [
          a.groundElevation + a.node.height - 0.08,
          b.groundElevation + b.node.height - 0.08,
        ],
        altitude:
          Math.max(a.groundElevation, b.groundElevation) + a.node.height,
        technical: { kind: "wire", code: span.id, drawing: "A3" },
        hint: "Vão estimado pelo alinhamento da rede existente",
      });
    }
  }
  return points;
}
