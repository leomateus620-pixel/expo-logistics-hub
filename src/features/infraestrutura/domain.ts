import { z } from "zod";

export const base = "/comissoes/infraestrutura";
export const mapPath = "mapa-da-infraestrutura";
export const services = {
  energy: "Ligação de energia",
  fault: "Falha em ligação existente",
  water: "Água ou torneira",
  sewage: "Esgoto",
  maintenance: "Manutenção",
  other: "Outro atendimento",
};
export const states = {
  received: "Recebida",
  queued: "Na fila",
  assigned: "Atribuída",
  working: "Em atendimento",
  exhibitor: "Aguardando expositor",
  internal: "Aguardando Infraestrutura",
  done: "Concluída",
  refused: "Recusada",
  cancelled: "Cancelada",
  merged: "Consolidada",
  review: "Em conferência",
};
export const reasons = {
  access: "Acesso bloqueado",
  cabling: "Cabeamento",
  not_ready: "Estande em preparação",
  absent: "Responsável ausente",
  material: "Falta de material",
  technical: "Condição técnica",
  internal_access: "Acesso da feira",
  other: "Outro motivo",
};
export const channels = {
  public: "Formulário público",
  phone: "Telefone",
  whatsapp: "WhatsApp",
  desk: "Presencial",
  commission: "Comissão",
  field: "Equipe de campo",
};
export const events = {
  open: "Pedido recebido",
  repeat: "Novo contato no mesmo pedido",
  consolidated: "Contato consolidado",
  merge: "Protocolos vinculados",
  reconcile: "Local validado",
  queue: "Entrada na fila",
  priority: "Prioridade revisada",
  claim: "Equipe despachada",
  arrive: "Chegada registrada",
  start: "Serviço iniciado",
  finish: "Visita encerrada",
  ready: "Acesso liberado",
  resume: "Pendência resolvida",
  unassign: "Retorno ao despacho",
  cancel: "Cancelamento registrado",
  refuse: "Recusa registrada",
  reopen: "Reabertura",
  rectify: "Retificação",
};
export const zone = "America/Sao_Paulo";
export const idSchema = z.string().uuid();
export const filters = z.object({
  edicao: z
    .string()
    .regex(/^2\d{3}$/)
    .optional()
    .catch(undefined),
  setor: z.string().max(120).optional().catch(undefined),
  estado: z
    .string()
    .regex(/^[a-z_]{1,40}$/)
    .optional()
    .catch(undefined),
  de: z.string().date().optional().catch(undefined),
  ate: z.string().date().optional().catch(undefined),
  tipo: z
    .enum([
      "demanda",
      "obra",
      "local",
      "rede",
      "ativo",
      "ponto",
      "equipe",
      "alerta",
      "material",
      "planta",
      "lote",
    ])
    .optional()
    .catch(undefined),
  fonte: z
    .string()
    .regex(
      /^(?:corsan-entry|exporural-r34-transformer-assembly|(?:a0|tap|hydrant|reservoir-(?:elevated|cooperative|isolated)|well|register|technical-tl|hydro-(?:junction|distribution|hydrant-feed)|irrigation|hydraulic-a0|pole-a0|pole-ref|transformer-ref)-\d{1,5})$/,
    )
    .optional()
    .catch(undefined),
  camada: z
    .enum([
      "water",
      "hydrants",
      "power",
      "poles",
      "transformers",
      "wells",
      "irrigation",
      "secondary",
      "legacy",
      "wires",
    ])
    .optional()
    .catch(undefined),
  id: idSchema.optional().catch(undefined),
  causa: z
    .enum([
      "access",
      "cabling",
      "not_ready",
      "absent",
      "material",
      "technical",
      "internal_access",
      "other",
    ])
    .optional()
    .catch(undefined),
  especialidade: z
    .string()
    .refine((x) => x === "all" || Object.hasOwn(services, x))
    .optional()
    .catch(undefined),
  meus: z.literal("1").optional().catch(undefined),
  servico: z
    .string()
    .refine((x) => Object.hasOwn(services, x))
    .optional()
    .catch(undefined),
  disciplina: idSchema.optional().catch(undefined),
  modo: z
    .enum(["recurring", "permanent", "temporary"])
    .optional()
    .catch(undefined),
  origem: z
    .enum([
      "obras",
      "avanco-fisico",
      "mapa",
      "demandas",
      "materiais",
      "energia",
      "hidraulica",
      "fornecedores",
      "relatorios",
      "dashboard",
      "equipes",
      "seguranca-do-trabalho",
      "anexos",
      "oficios",
    ])
    .optional()
    .catch(undefined),
  foco: z
    .enum(["atendimento", "obras", "recursos"])
    .optional()
    .catch(undefined),
});
export type Filters = z.infer<typeof filters>;
export const parseFilters = (search: string) =>
  filters.parse(Object.fromEntries(new URLSearchParams(search)));
export const specialties = { all: "Multidisciplinar", ...services };
export function scopeTags(f: Filters, crew: boolean) {
  return [f.setor, f.de, f.ate, crew && f.especialidade, crew && f.meus].filter(
    Boolean,
  ).length;
}
export function specialtyLabel(s: string) {
  return Object.hasOwn(specialties, s)
    ? specialties[s as keyof typeof specialties]
    : undefined;
}

export function address(section: string, values: Filters = {}) {
  const clean = filters.parse(values);
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(clean)) if (v) q.set(k, v);
  return base + "/" + section + (q.size ? "?" + q : "");
}
export const dateKey = (x: Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(x);
export function period(f: Filters) {
  const to = f.ate ? new Date(f.ate + "T00:00:00-03:00") : null;
  if (to) to.setUTCDate(to.getUTCDate() + 1);
  return {
    sector: f.setor || undefined,
    from: f.de ? f.de + "T00:00:00-03:00" : undefined,
    to: to?.toISOString(),
  };
}
export const stamp = (v?: string | null) =>
  v
    ? new Date(v.length === 10 ? v + "T12:00:00-03:00" : v).toLocaleString(
        "pt-BR",
        {
          timeZone: zone,
          dateStyle: "short",
          ...(v.length > 10 ? { timeStyle: "short" } : {}),
        },
      )
    : "Sem data";
export const time = (v?: string | null) =>
  v
    ? new Date(v).toLocaleTimeString("pt-BR", {
        timeZone: zone,
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
export const number = (v?: number | null, digits = 2) =>
  v == null
    ? "Sem medição"
    : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: digits });
export const money = (v?: number | null) =>
  v == null
    ? "Sem valor informado"
    : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const elapsed = (from: string, to: string) =>
  Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 60000));
export const duration = (sec: number | null) =>
  sec == null
    ? "Sem medição"
    : sec < 60
      ? number(sec, 0) + " s"
      : number(sec / 60, 1) + " min";
export const percent = (n: number, d: number) =>
  d > 0 ? number((n / d) * 100, 1) + "%" : "Sem base";
export type Params = Record<string, unknown>;
export interface Receipt {
  id: string;
  version?: number;
  protocol?: string;
  state?: string;
  duplicate?: boolean;
  receipt?: string;
  purpose?: string;
  file_id?: string;
}
export interface Scope {
  id: string;
  edition: number;
  project_id: string;
  rights: string[];
  opens_on?: string;
  closes_on?: string;
  intake: boolean;
}
export interface ResponseData<T> {
  mount_revision?: number;
  server_at: string;
  revision: number;
  data: T;
}
export interface Page<T> {
  rows: T[];
  total: number;
}
export interface Option {
  id: string;
  label: string;
}
export interface Place extends Option {
  code: string;
  sector: string;
  lot_id?: string;
  entity_id?: string;
}
export interface Shift {
  id: string;
  starts_at: string;
  ends_at: string;
  active: boolean;
  mine: boolean;
  people: string[];
  external_people?: string[];
}
export interface Team {
  id: string;
  name: string;
  specialty: string;
  responsible: string;
  responsible_id?: string | null;
  external_lead?: boolean;
  contractor?: string;
  available: boolean;
  version: number;
  shifts: Shift[];
  request_id?: string;
  busy?: boolean;
  place?: string;
  sector?: string;
  protocol?: string;
  service?: keyof typeof services;
  request_state?: keyof typeof states;
}
export interface Ticket {
  id: string;
  protocol: string;
  service: keyof typeof services;
  state: keyof typeof states;
  priority: number;
  priority_reason?: string;
  sector: string;
  place: string;
  location_id?: string;
  entry_code?: string;
  version: number;
  created_at: string;
  updated_at: string;
  closed_at?: string;
  entered_at?: string;
  ready: boolean;
  team?: string;
  mine: boolean;
  cause?: keyof typeof reasons;
  visit_count: number;
  repeat_count: number;
  sequence?: number;
}
export interface TicketDetail extends Ticket {
  different?: boolean;
  description: string;
  contacts?: {
    reference?: string | null;
    id: string;
    contact: string;
    phone: string;
    company: string;
    email: string;
    origin: keyof typeof channels;
    main: boolean;
    description: string;
  }[];
  visits: {
    id: string;
    dispatched_at: string;
    arrived_at?: string;
    started_at?: string;
    finished_at?: string;
    team: string;
    remedy?: string;
    owner?: string;
    materials?: string;
    meter_code?: string;
    no_photo_reason?: string;
  }[];
  events: {
    id: string;
    action: keyof typeof events;
    at: string;
    author: string;
    state: keyof typeof states;
    reply?: string;
    note?: string;
    origin?: keyof typeof channels;
    cause?: keyof typeof reasons;
    visit_id?: string;
  }[];
  messages?: {
    id: string;
    contact_id: string;
    created_at: string;
    current: boolean;
    message: string;
    state: "prepared" | "manual" | "failed" | "accepted" | "delivered";
    attempts: number;
  }[];
  links?: {
    id: string;
    contact_id: string;
    purpose: string;
    expires_at: string;
  }[];
}
export interface Metric {
  n: number;
  mean: number | null;
  median: number | null;
  p90: number | null;
}
export interface Metrics {
  received: number;
  completed: number;
  cohort_done: number;
  consolidated: number;
  queue: number;
  pending: number;
  initial_queue: number;
  visits: number;
  returns: number;
  first_resolved: number;
  first_closed: number;
  first: Metric;
  total: Metric;
  waiting: Metric;
  service: Metric;
  exhibitor: Metric;
  internal: Metric;
  reasons: Partial<Record<keyof typeof reasons, number>>;
  states: Partial<Record<keyof typeof states, number>>;
  hours: {
    hour: string;
    peak: number;
    arrivals: number;
    visits: number;
    completions: number;
  }[];
  teams: {
    name: string;
    service: keyof typeof services;
    n: number;
    duration: Metric;
  }[];
}
export const fileLimit = 4 * 1024 * 1024;
export function keyMaterial() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function fingerprint(secret: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export const privateURL = (path: string, secret: string) =>
  location.origin + "/infra/" + path + "#" + secret;
export function textLabel(dict: Record<string, string>, key?: string | null) {
  return key && Object.hasOwn(dict, key) ? dict[key] : "—";
}
