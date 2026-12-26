import { presentCommercialMapData } from "@/features/commercial-map/utils/presentCommercialMapData";
import type {
  CommercialMapData,
  MapEntity,
  CommercialLot,
  MapCalibration,
  Coordinate,
} from "@/features/commercial-map/types";
import type { ParkStore } from "@/features/commercial-map/state/useCommercialMapStore";
import type { PublicNavigation } from "@/features/commercial-map/public/publicNavigation";
import type { Filters } from "../domain";
import type { Work } from "../works/model";
import type { Drawing, Linkage, StationKind } from "./atlas";
export type XZ = Coordinate;
export type InventoryLot = Pick<
  CommercialLot,
  | "id"
  | "entityId"
  | "publicIdentifier"
  | "block"
  | "lotNumber"
  | "displayName"
  | "officialAreaSqm"
  | "frontageMeters"
  | "depthMeters"
  | "commercialUnit"
  | "isCovered"
>;
export interface ParkData {
  project: string;
  width: number;
  height: number;
  revision: string;
  version: number;
  reference: string;
  entities: MapEntity[];
  lots: InventoryLot[];
  calibration: MapCalibration | null;
}
export function physicalLot(lot: InventoryLot): CommercialLot {
  // The legacy renderer requires these fields. No financial/availability
  // inference is surfaced. AVAILABLE is its neutral, unhatched material.
  return {
    ...lot,
    description: null,
    levelLabel: null,
    status: "AVAILABLE",
    calculatedAreaSqm: null,
    areaValidationStatus: "UNVALIDATED",
    pricingMode: "NOT_FOR_SALE",
    basePrice: null,
    pricePerSqm: null,
    askingPrice: null,
    minimumPrice: null,
    infrastructure: [],
    hasElectricity: false,
    hasWater: false,
    hasInternet: false,
    isCorner: false,
    accessibilityNotes: null,
    commercialNotes: null,
    internalNotes: null,
    currentBuyer: null,
    reservationExpiresAt: null,
    saleDate: null,
    salespersonName: null,
    activeContractNumber: null,
    archivedAt: null,
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
  };
}
// This is the same pure geometry presentation as Gestão. In particular,
// the adjoining C2 and C3 cadastral units share a single visible restaurant.
// No map queries, buyer data or publication state are needed in this adapter.
export function physicalPresentation(source: ParkData): ParkData {
  const data: CommercialMapData = {
    source: "database",
    sourceMessage: null,
    calibration: source.calibration,
    layers: [],
    project: {
      id: source.project,
      orgId: null,
      name: "Mapa da Infraestrutura",
      description: null,
      coordinateSystem: "LOCAL_NORMALIZED",
      referenceWidth: source.width,
      referenceHeight: source.height,
      activeVersion: source.version,
      isPublished: false,
      referenceRevision: source.reference,
    },
    entities: source.entities,
    lots: source.lots.map(physicalLot),
  };
  const view = presentCommercialMapData(data);
  return { ...source, entities: view.entities, lots: view.lots };
}
const writable = {
  requests: ["Demandas", "#3036ce", "D"],
  teams: ["Equipes", "#7342b0", "E"],
  works: ["Obras", "#3349C3", "O"],
  power: ["Energia", "#955800", "⚡"],
  water: ["Água", "#00699b", "A"],
  hydrants: ["Hidrantes", "#b01934", "H"],
  food: ["Alimentação", "#086241", "P"],
  resources: ["Suprimentos", "#00615f", "S"],
  alerts: ["Alertas", "#b12822", "!"],
} as const;
export const drawingKeys = Object.keys(writable) as (keyof typeof writable)[];
export const layers = {
  ...writable,
  transformers: ["Transformadores", "#9c5205", "T"],
  poles: ["Postes", "#B64D0A", "P"],
  wires: ["Vãos estimados", "#945A08", "R"],
  wells: ["Poços", "#134EAA", "P"],
  irrigation: ["Irrigação", "#00755E", "I"],
  legacy: ["Referências antigas", "#605d76", "R"],
  secondary: ["Planta A2", "#5450a0", "A"],
} as const;
export type Layer = keyof typeof layers;
export const keys = Object.keys(layers) as Layer[];
export const profiles: Record<string, Layer[]> = {
  Montagem: ["works", "requests", "teams", "alerts", "resources"],
  Elétrica: ["transformers", "poles", "wires", "power", "food", "alerts"],
  Hidráulica: ["water", "hydrants", "wells", "irrigation", "alerts"],
  Obras: ["works", "resources", "alerts"],
  "Somente base": [],
};
// Network highlights are independent overlays in the same park scene.
// The complementary A2 survey stays a separate, explicitly selected source.
export const networkLayers: Record<"electric" | "hydraulic", Layer[]> = {
  electric: ["transformers", "poles", "wires", "power"],
  hydraulic: ["water", "hydrants", "wells", "irrigation"],
};
export type NetworkHighlight = keyof typeof networkLayers;
export function networkState(enabled: Layer[], network: NetworkHighlight) {
  const group = networkLayers[network];
  if (group.every((layer) => enabled.includes(layer))) return true;
  if (group.some((layer) => enabled.includes(layer))) return "mixed";
  return false;
}
export function withNetwork(
  enabled: Layer[],
  network: NetworkHighlight,
  on: boolean,
) {
  const group = networkLayers[network];
  return on
    ? Array.from(new Set([...enabled, ...group]))
    : enabled.filter((layer) => !group.includes(layer));
}

export function entryLayers(saved: Layer[], filters: Filters): Layer[] {
  const origin = filters.origem;
  const network =
    origin === "energia"
      ? "electric"
      : origin === "hidraulica"
        ? "hydraulic"
        : undefined;
  // Earlier overview links used power/water as shorthand for the entire network.
  const overview =
    network &&
    !filters.tipo &&
    (!filters.camada ||
      filters.camada === (network === "electric" ? "power" : "water"));
  if (overview) return withNetwork(saved, network, true);
  return filters.camada ? [filters.camada] : saved;
}
export const shapes = { point: "Ponto", line: "Trajeto", area: "Área" };
export const accuracy = {
  visual: "Referência visual",
  field: "Conferido em campo",
  survey: "Levantamento técnico",
};
export const condition = {
  planned: "Previsto",
  done: "Executado",
  deferred: "Adiado",
  removed: "Removido",
  reused: "Reaproveitado",
};
export type Shape = keyof typeof shapes;
export interface Mark {
  id: string;
  layer: Layer;
  label: string;
  sector: string;
  shape?: Shape;
  path?: XZ[];
  version?: number;
  work_id?: string;
  mode?: Work["mode"];
  section_id?: string;
  request_id?: string;
  entity_id?: string;
  lot_id?: string;
  location_id?: string;
  node_id?: string;
  asset_id?: string;
  team?: string;
  state?: string;
  discipline?: string;
  place?: string;
  progress?: number | null;
  critical?: boolean;
  due?: string;
  work_title?: string;
  service?: string;
  interior_id?: string;
  floor_label?: string;
  source?: string;
  accuracy?: keyof typeof accuracy;
  disposition?: keyof typeof condition;
  technical?: {
    code: string;
    kind: StationKind | "route" | "wire" | "assembly";
    drawing: Drawing | "photo";
    support?: string;
    suggestedSupport?: string;
    mount?: Linkage["mount"];
    lot?: string;
    original?: XZ;
    mm?: number;
  };
  outdated?: boolean;
  fromEdition?: number;
  at?: string;
  hint?: string;
}
export interface Layers {
  links?: Linkage[];
  features: Mark[];
  tickets: Mark[];
  objects?: Mark[];
  works?: Mark[];
}
export interface Draft {
  shape: Shape;
  path: XZ[];
  initial?: Mark;
  link?: Mark;
  entity?: MapEntity;
  lot?: InventoryLot;
  edit?: number;
  review?: boolean;
}
export interface MapMemory {
  origin?: import("./return").ParkOrigin;
  store?: ParkStore;
  revision?: string;
  pose?: PublicNavigation;
  profile?: string;
  selection?: string;
  query?: string;
}
export interface Located extends Mark {
  anchor?: XZ;
  altitude?: number;
  heights?: number[];
}
export function center(points: XZ[] | undefined): XZ | undefined {
  if (!points?.length) return;
  const xs = points.map(([x]) => x),
    zs = points.map(([, z]) => z);
  return [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...zs) + Math.max(...zs)) / 2,
  ];
}
export function anchor(m: Mark, entities: Map<string, MapEntity>): Located {
  const place = m.entity_id ? entities.get(m.entity_id) : undefined;
  const ref = place?.metadata.gastronomyMarkerPosition;
  const tagged =
    Array.isArray(ref) && ref.length === 3 && ref.every(Number.isFinite)
      ? ([ref[0], ref[2]] as XZ)
      : undefined;
  const parent = place?.parentEntityId
    ? entities.get(place.parentEntityId)
    : undefined;
  const exact = center(place?.geometry.coordinates[0]);
  const position =
    (m.shape === "line" && m.path?.length ? midway(m.path) : center(m.path)) ??
    tagged ??
    exact ??
    center(parent?.geometry.coordinates[0]);
  const base = exact ? place : parent;
  return {
    ...m,
    interior_id:
      m.interior_id ??
      (m.work_id && place?.metadata.pavilionModuleKey ? parent?.id : undefined),
    anchor: m.outdated ? undefined : position,
    altitude:
      (base?.geometry.elevation ?? 0) + (base?.geometry.extrusionHeight ?? 0),
    hint:
      m.hint ??
      (!m.path && !tagged && !exact && position
        ? "Âncora da estrutura · conferir posição do ponto"
        : undefined),
  };
}
export function objects(data: Layers) {
  const works = new Map(data.works?.map((w) => [w.id, w]));
  const tickets = new Map(data.tickets.map((t) => [t.id, t]));
  const marked = new Set<string>();
  const marks = data.features.flatMap((m): Mark[] => {
    if (m.work_id) {
      const w = works.get(m.work_id);
      if (!w) return [];
      marked.add(w.id);
      return [
        {
          ...w,
          ...m,
          work_title: w.label,
          location_id: m.location_id ?? w.location_id,
        },
      ];
    }
    if (m.request_id) {
      const t = tickets.get(m.request_id);
      if (!t) return [];
      marked.add(t.id);
      return [{ ...t, ...m, location_id: m.location_id ?? t.location_id }];
    }
    return [m];
  });
  const free = [...works.values(), ...tickets.values()].filter(
    (m) => !marked.has(m.id),
  );
  return [...marks, ...free, ...(data.objects ?? [])];
}
export type Stage = "running" | "waiting" | "done" | "blocked" | "cancelled";
export const stages = {
  running: { label: "Em andamento", color: "#263DCA" },
  waiting: { label: "Planejadas", color: "#965100" },
  done: { label: "Concluídas", color: "#007452" },
  blocked: { label: "Com impedimento", color: "#B3233B" },
  cancelled: { label: "Canceladas", color: "#4B5D74" },
};
export function stage(m: Mark): Stage {
  const state = m.state as Work["state"] | undefined;
  if (state === "done" || state === "cancelled") return state;
  if (state === "running") return state;
  if (state === "supplier" || state === "material" || state === "paused")
    return "blocked";
  if (!state && m.disposition === "done") return "done";
  return "waiting";
}
export function color(m: Mark): string {
  return m.fromEdition
    ? "#7439BE"
    : m.layer === "works"
      ? stages[stage(m)].color
      : layers[m.layer][1];
}
// A single ticket can be visible via several filters. It still represents a
// single target even if it is both blocked and assigned to a team.
export function inLayer(m: Located, k: Layer) {
  return (
    m.layer === k ||
    (!!m.request_id &&
      ((k === "teams" && !!m.team) ||
        (k === "alerts" && ["internal", "exhibitor"].includes(m.state ?? ""))))
  );
}
export function inView(m: Located, enabled: Layer[]): Located | undefined {
  if (enabled.includes("alerts") && inLayer(m, "alerts"))
    return m.layer === "alerts" ? m : { ...m, layer: "alerts" };
  if (enabled.includes(m.layer)) return m;
  if (enabled.includes("teams") && inLayer(m, "teams"))
    return { ...m, layer: "teams" };
}
export function midway(path: XZ[]): XZ | undefined {
  if (path.length < 2) return path[0];
  const lengths = path
    .slice(1)
    .map(([x, z], i) => Math.hypot(x - path[i][0], z - path[i][1]));
  let rest = lengths.reduce((a, b) => a + b, 0) / 2;
  for (const [i, n] of lengths.entries()) {
    if (n > 0 && rest <= n) {
      const [x, z] = path[i];
      return [
        x + ((path[i + 1][0] - x) * rest) / n,
        z + ((path[i + 1][1] - z) * rest) / n,
      ];
    }
    rest -= n;
  }
  return path[0];
}
export function isTarget(m: Mark, f: Filters) {
  if (!f.id) return false;
  switch (f.tipo) {
    case "demanda":
      return m.request_id === f.id;
    case "obra":
      return m.work_id === f.id;
    case "local":
    case "ponto":
      return m.location_id === f.id || m.lot_id === f.id;
    case "rede":
      return m.node_id === f.id;
    case "ativo":
    case "material":
      return m.asset_id === f.id;
    default:
      return m.id === f.id;
  }
}
/** Fit XZ extents inside the visible part of the perspective viewport.
 * Only an explicit locate operation calls this. The sheet opening or closing
 * on a direct tap never resets the user's camera or projection matrix.
 */
export function frame(
  points: XZ[],
  { w, h, bottom }: { w: number; h: number; bottom: boolean },
  height = 0.35,
): PublicNavigation | undefined {
  const at = center(points);
  if (!at || w <= 0 || h <= 0) return;
  const fov = 38,
    focus = h / (2 * Math.tan((fov * Math.PI) / 360));
  const left = 34,
    right = bottom ? w - 34 : Math.max(w * 0.38, w - 450);
  const top = Math.min(99, h * 0.24),
    base = bottom ? h * 0.49 - 36 : h - 86;
  const u = (left + right - w) / (2 * focus),
    v = (h - top - base) / (2 * focus);
  const halfWidth = Math.max(48, (right - left) / 2) / focus,
    halfHeight = Math.max(42, (base - top) / 2) / focus;
  // Maintain the park's conventional orientation. Right and back are unit
  // vectors on the park plane. Positive v is toward the top of the viewport.
  const angle = Math.atan2(0.16, 0.5),
    tilt = Math.atan2(0.87, Math.hypot(0.16, 0.5));
  const sx = Math.sin(angle),
    cz = Math.cos(angle),
    rise = Math.sin(tilt),
    run = Math.cos(tilt);
  const vertical = v / (rise - v * run),
    depthFactor = 1 + vertical * run;
  let distance = 9.25;
  for (const [x, z] of points) {
    const dx = x - at[0],
      dz = z - at[1];
    const across = dx * cz - dz * sx,
      back = dx * sx + dz * cz,
      depth = back * run;
    const minDepth = Math.max(
      Math.abs(across + u * depth) / halfWidth,
      Math.abs(-back * rise + v * depth) / halfHeight,
    );
    distance = Math.max(distance, (minDepth + depth) / depthFactor);
  }
  const shiftRight = -u * distance * depthFactor,
    shiftBack = vertical * distance;
  const x = at[0] + shiftRight * cz + shiftBack * sx,
    z = at[1] - shiftRight * sx + shiftBack * cz;
  return {
    savedAt: Date.now(),
    target: [x, height, z],
    position: [
      x + sx * distance * run,
      height + rise * distance,
      z + cz * distance * run,
    ],
    fov,
    zoom: 1,
  };
}
export function match(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
export function pathPlacement(path: XZ[], p: XZ, i?: number) {
  const point = p.map((n) => +n.toFixed(6)) as XZ;
  return i == null
    ? [...path, point]
    : path.map((v, k) => (k === i ? point : v));
}
export function optionsFrom(key: string, title: string) {
  let selected = profiles[title] ?? profiles.Montagem;
  if (title === "Somente base") return [];
  try {
    const saved = JSON.parse(localStorage.getItem(key + ":" + title) ?? "null");
    if (Array.isArray(saved)) selected = saved.filter((v) => keys.includes(v));
  } catch {
    /* private browsing uses defaults */
  }
  return selected;
}
export type Cell = { x: number; y: number; ids: number[] };
// Bucket in CSS pixels only for decluttering. This never changes saved coordinates.
export function clusters(
  entries: { x: number; y: number; i: number }[],
  radius = 36,
) {
  const grid = new Map<string, Cell[]>(),
    result: Cell[] = [];
  for (const { x, y, i } of entries) {
    const a = Math.floor(x / radius),
      b = Math.floor(y / radius);
    let group: Cell | undefined;
    for (let u = a - 1; u <= a + 1 && !group; u++)
      for (let v = b - 1; v <= b + 1 && !group; v++)
        group = grid
          .get(u + "," + v)
          ?.find((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < radius * radius);
    if (group) group.ids.push(i);
    else {
      const k = a + "," + b,
        t = { x, y, ids: [i] };
      grid.set(k, [...(grid.get(k) ?? []), t]);
      result.push(t);
    }
  }
  return result;
}
