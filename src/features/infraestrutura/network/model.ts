import type { Page } from "../domain";
export const networks = {
  power: "Energia",
  distribution: "Abastecimento",
  hydrant_supply: "Hidrantes",
  sewage: "Esgoto",
};
export const electric = {
  main: "Entrada principal",
  pole: "Poste",
  transformer: "Transformador",
  connection: "Conexão",
  point: "Ponto de energia",
  generator: "Gerador",
  circuit: "Circuito do parque",
};
export const hydraulic = {
  supply: "Abastecimento",
  hydrant: "Hidrante",
  valve: "Registro",
  tap: "Torneira",
  reservoir: "Reservatório",
  pump: "Bomba de recalque",
  well: "Poço artesiano",
  irrigation: "Irrigação",
  connection: "Conexão",
  other: "Outro ponto",
};
export const sanitary = {
  outlet: "Saída de esgoto",
  pump: "Bomba",
  connection: "Conexão",
  other: "Outro ponto",
};
export const kinds = { ...hydraulic, ...electric, ...sanitary, pipe: "Trecho" };
export const mounts = {
  pole: "Em poste",
  ground: "Em base",
  facade: "Fachada",
  reception: "Recepção",
  unconfirmed: "A confirmar",
};
export const originalModes = {
  FACADE_RECEPTION: "Recepção na fachada",
  GROUND_TRANSFORMER: "Base no solo",
  FACADE_POLE: "Poste de fachada",
  GROUND_POLE: "Poste no solo",
};
export const conditions = {
  fit: "Apto",
  damaged: "Avariado",
  inspection: "Em vistoria",
  lost: "Extraviado",
  written_off: "Baixado",
};
export const reasons = {
  first: "Primeira leitura",
  gap: "Lacuna",
  reset: "Reinicialização",
  replacement: "Troca de aparelho",
};
export const localTime = (iso?: string) =>
  iso
    ? new Date(Date.parse(iso) - 3 * 3600000).toISOString().slice(0, 16)
    : undefined;
export interface Source {
  historical?: boolean;
  co_located_hydrant?: string;
  mount_reviewed?: boolean;
  drawing: "A0" | "A2" | "A3";
  cad_layer?: string;
  lot_ref?: string;
  display_support?: string;
  id: string;
  code: string;
  label: string;
  kind: keyof typeof kinds;
  network: keyof typeof networks;
  source_version: string;
  original_mode?: keyof typeof originalModes;
  x: number;
  z: number;
  end_x?: number;
  end_z?: number;
  diameter_mm?: number;
  source_node?: string;
  target_node?: string;
  registered?: string;
}
export interface Node {
  id: string;
  code: string;
  label: string;
  sector: string;
  condition: string;
  version: number;
  responsible: string;
  source_id?: string;
  kind: keyof typeof kinds;
  network: keyof typeof networks;
  maintenance_on?: string;
  license_until?: string;
  last_test?: string;
  mount?: keyof typeof mounts;
  specification?: string;
  capacity?: number;
  capacity_unit?: string;
  linked_id?: string;
  location_id?: string;
  pump_type?: string;
  flow?: number;
  flow_unit?: string;
  pressure?: number;
  pressure_unit?: string;
  depth_m?: number;
}
export interface Mount {
  id: string;
  mode: keyof typeof mounts;
  pole?: string;
  pole_source?: string;
  height_m?: number;
  orientation_deg?: number;
  offset_m?: number;
  support?: string;
  reason: string;
  plan_x: number;
  plan_z: number;
  field_x?: number;
  field_z?: number;
  at: string;
  stale: boolean;
  precision_note: string;
}
export interface NodeDetail extends Node {
  base_revision: string;
  source?: Source;
  limited?: boolean;
  events: {
    id: string;
    kind: string;
    at: string;
    reason: string;
    actor: string;
    condition: string;
  }[];
  mounts: Mount[];
  tests: {
    id: string;
    tested_on: string;
    technician: string;
    description: string;
    file_id: string;
    flow?: number;
    flow_unit?: string;
    pressure?: number;
    pressure_unit?: string;
  }[];
  licenses: {
    id: string;
    kind: string;
    document: string;
    starts_on: string;
    ends_on: string;
    file_id?: string;
  }[];
  edges: {
    id: string;
    from: string;
    to: string;
    diameter_mm?: number;
    feature_id: string;
  }[];
}
export interface Reading {
  id: string;
  node_id: string;
  code: string;
  at: string;
  device: string;
  kwh: number;
  delta: number | null;
  issue?: keyof typeof reasons;
  notes?: string;
}
export interface Site {
  id: string;
  point_id?: string;
  lot_id?: string;
  sector: string;
  code: string;
  label: string;
  conflict: boolean;
  stale: boolean;
  load_state: string;
  watts?: number;
  partial: boolean;
  entries: number;
  approved: number;
  required_meters: number;
  installed: number;
  needs_plan: boolean;
  latest_id?: string;
}
export interface EnergyPage extends Page<Site> {
  eligible: number;
  complete: number;
  plans_missing: number;
  points_unmetered: number;
  entries: number;
  approved: number;
  required: number;
  installed: number;
  conflicts: number;
}
export interface Occupancy {
  id: string;
  code: string;
  label: string;
  operator: string;
  operator_id: string;
  conflict: boolean;
  since_date?: string;
  until_date?: string;
  sector?: string;
  point_id?: string;
  stale?: boolean;
  read_at: string;
}
export interface Food {
  id: string;
  code: string;
  label: string;
  entity_id: string;
  structure_id?: string;
  structure_code?: string;
  structure_name?: string;
  physical_reference?: string;
  source_precision?: string;
  anchor: "marker" | "structure" | "unlocated";
  anchor_id?: string;
  position_xz?: [number, number];
  read_at: string;
}
export interface ElectricalEntry {
  id: string;
  version: number;
  point_id: string;
  code: string;
  declared_w?: number;
  specification?: string;
  analysis: string;
  source_id?: string;
  source?: string;
  water?: string;
  sewage?: string;
  technician: string;
  at: string;
  approved_at?: string;
  requires_meter: boolean;
  meter_type?: string;
  exception?: string;
  cable_plan?: string;
  starts_at: string;
  ends_at: string;
  meters: {
    id: string;
    asset_id: string;
    code: string;
    serial: string;
    capacity: number;
    capacity_unit: string;
    installed_at?: string;
    released_at?: string;
    reason?: string;
  }[];
  history: {
    id: string;
    reason: string;
    at: string;
    version: number;
    snapshot: ElectricalEntry;
  }[];
}
export interface Point {
  id: string;
  location_id: string;
  lot_id?: string;
  entity_id?: string;
  code: string;
  place: string;
  sector: string;
  operator: string;
  external: boolean;
  current: boolean;
  default_metering: boolean;
  invitations: {
    id: string;
    issued_at: string;
    revoked_at?: string;
    expires_at: string;
    reviewed_contact: string;
    declaration_id?: string;
    events: { at: string; action: string; reason?: string }[];
  }[];
  declarations: {
    id: string;
    version: number;
    at: string;
    watts: number | null;
    partial: boolean;
    accepted: boolean;
    review?: string;
  }[];
  entries: ElectricalEntry[];
}
export interface Coverage {
  meter_type: string;
  at_time: string;
  needed: number;
  installed: number;
  reserved: number;
  free: number;
  unavailable: number;
  missing: number;
}
export interface Device {
  id: string;
  code: string;
  serial: string;
  condition: keyof typeof conditions;
  custody: string;
  meter_type: string;
  capacity: number;
  capacity_unit: string;
  depot?: string;
  available: boolean;
}
export interface Meters extends Page<Device> {
  coverage: Coverage[];
}
