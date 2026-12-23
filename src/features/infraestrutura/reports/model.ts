import {
  dateKey,
  money,
  number,
  percent,
  reasons,
  services,
  stamp,
  states,
  textLabel,
  type Filters,
  type Metric,
  type Metrics,
  type Page,
  type Scope,
} from "../domain";

// Safari does not focus a clicked button. Preserve a usable return target for dialogs.
export function focusTrigger(event: React.MouseEvent) {
  const target =
    event.target instanceof Element ? event.target.closest("button") : null;
  if (target && document.activeElement !== target)
    target.focus({ preventScroll: true });
}

export const areas = {
  resumo: "Resumo",
  atendimento: "Atendimento",
  equipes: "Equipes",
  obras: "Obras e custos",
  materiais: "Materiais",
  redes: "Redes",
  controle: "Documentos",
  comparar: "Comparar",
};
export type Area = keyof typeof areas;
export const labels = {
  received: "Pedidos recebidos",
  completed: "Conclusões no período",
  cohort_done: "Concluídos entre os recebidos",
  consolidated: "Contatos consolidados",
  pending: "Pedidos pendentes",
  queue: "Fila no corte",
  peak_queue: "Pico da fila",
  initial_queue: "Fila inicial",
  visits: "Visitas realizadas",
  returns: "Pedidos com retorno",
  first_closed: "Primeiras visitas encerradas",
  first_resolved: "Resolvidos na primeira visita",
  reasons: "Visitas impedidas",
  first: "Até a primeira visita",
  total: "Até a conclusão",
  waiting: "Espera por passagem na fila",
  service: "Duração do serviço",
  exhibitor: "Espera pelo expositor",
  internal: "Espera pela feira",
  shifts: "Turnos das equipes",
  portfolio: "Carteira de obras",
  milestones: "Marcos, medições e trechos",
  finance: "Gasto realizado",
  procurement: "Fornecedores e entregas",
  stock: "Inventário e consumo",
  loans: "Empréstimos",
  power: "Pontos de energia",
  entries: "Entradas elétricas",
  meters: "Medidores por tipo",
  readings: "Consumo do parque",
  networks: "Ativos das redes",
  prevention: "Segurança do Trabalho",
  office: "Ofícios e solicitações",
};
export type Kind = keyof typeof labels;
export const subsets: Partial<Record<Kind, Record<string, string>>> = {
  portfolio: {
    active: "Obras ativas",
    critical: "Obras críticas",
    overdue: "Obras em atraso",
    measured: "Obras com medição",
    collection: "Recolhimento pendente",
  },
  finance: {
    approved: "Orçamento aprovado",
    study: "Orçamento em estudo",
    committed: "Compromissos em aberto",
  },
  stock: {
    short: "Materiais em falta",
    field: "Materiais fora do depósito",
    overdue: "Materiais com devolução vencida",
    uncounted: "Contagem incompleta",
  },
  loans: { overdue: "Empréstimos vencidos" },
  procurement: { open: "Pedidos por receber", late: "Entregas em atraso" },
  power: {
    complete: "Declarações completas",
    undeclared: "Declarações pendentes",
    unplanned: "Pontos sem plano",
    unmetered: "Pontos com instalação pendente",
    conflict: "Ocupação a conferir",
  },
  entries: {
    approved: "Entradas aprovadas",
    required: "Entradas com medidor exigido",
  },
  meters: { shortage: "Déficit de medidores" },
  prevention: {
    applicable: "Requisitos aplicáveis",
    approved: "Requisitos aprovados",
    pending: "Requisitos pendentes",
    rejected: "Requisitos recusados",
    expired: "Requisitos vencidos",
    warning: "Vigência a conferir",
    undefined: "Frentes sem critérios",
  },
  office: {
    draft: "Minutas",
    review: "Ofícios em revisão",
    numbering: "Ofícios sem número",
    signature: "Aguardando assinatura",
    signed: "Ofícios assinados",
    issued: "Ofícios emitidos",
    sent: "Enviados sem resposta",
    answered: "Ofícios respondidos",
    closed: "Ofícios encerrados",
    cancelled: "Ofícios cancelados",
    overdue: "Ofícios em atraso",
  },
};
export const activeStates = [
  "received",
  "queued",
  "assigned",
  "working",
  "exhibitor",
  "internal",
] as const;
export const priorities = ["Normal", "Alta", "Urgente"];
export const times = [
  "first",
  "waiting",
  "service",
  "exhibitor",
  "internal",
  "total",
] as const;
export const series = {
  arrivals: "Entradas",
  visits: "Visitas",
  completions: "Conclusões",
  peak: "Pico da fila",
};
export type Series = keyof typeof series;
export type Slot = Metrics["hours"][number] & { change: number };
export type Distribution = {
  service: keyof typeof services;
  priority: number;
  received: number;
  pending: number;
  completed: number;
  queued: number;
};
export const unitNames = {
  needed: "Falta",
  received: "Recebido líquido",
  consumed: "Consumo definitivo",
  physical: "Físico apto",
  reserved: "Reservado",
  free: "Livre",
  field: "Em campo",
  installed: "Instalado",
  collected: "Recolhido",
  loaned: "Emprestado",
  overdue: "Vencido",
  damaged: "Avariado",
  lost: "Perdido",
};
type Unit = { unit: string } & Record<keyof typeof unitNames, number>;
export interface Report extends Omit<Metrics, "hours"> {
  hours: Slot[];
  distribution: Distribution[];
  oldest_wait: number | null;
  paint?: { unit: string; planned: number; applied: number }[];
  declared?: number | null;
  measured?: number | null;
  portfolio: {
    active: number;
    critical: number;
    total: number;
    progress: number | null;
    measured: number;
    overdue: number;
    collection: number;
  };
  finance?: {
    approved: number | null;
    study: number | null;
    executed: number;
    committed: number;
    balance: number | null;
    free: number | null;
    by_discipline: { label: string; amount: number }[];
    by_supplier: { label: string; amount: number }[];
  };
  power?: {
    eligible: number;
    complete: number;
    undeclared: number;
    unplanned: number;
    entries: number;
    approved: number;
    points_unmetered: number;
    required: number;
    installed: number;
    shortage: number;
    conflicts: number;
  };
  procurement?: {
    suppliers: number;
    orders: number;
    open: number;
    late: number;
  };
  prevention?: {
    applicable: number;
    approved: number;
    pending: number;
    expired: number;
    rejected: number;
    undefined: number;
    warning: number;
  };
  office?: Record<string, number>;
  stock?: {
    pending: number;
    unreviewed: number;
    overdue: number;
    field: number;
    by_unit: Unit[];
  };
}
export type Cell = string | number | null;
export type Row = { id: string; link: string | null; cells: Cell[] };
export interface Extract extends Page<Row> {
  section: Kind;
  columns: string[];
  clock: string;
  units: string;
}
export type Slice = {
  section: Kind;
  subset?: string;
  cause?: keyof typeof reasons;
  priority?: number;
  state?: keyof typeof states;
  service?: keyof typeof services | "";
  unit?: string;
  team?: string;
  hour?: string;
  q?: string;
};
export type Open = (section: Kind, options?: Omit<Slice, "section">) => void;
export interface Board {
  v: Report;
  open: Open;
  go: (area: Area) => void;
  at: string;
}
export type WindowFilter = {
  from?: string;
  to?: string;
  sector?: string;
  service?: string;
};
export const canRead = (s: Pick<Scope, "rights">, section: Kind) => {
  const has = (...role: string[]) => role.some((x) => s.rights.includes(x));
  switch (section) {
    case "shifts":
      return has("coord", "central", "technical", "audit", "field");
    case "finance":
      return has("cost");
    case "procurement":
      return has("cost", "coord", "stock", "audit");
    case "stock":
      return has("cost", "coord", "stock", "audit", "adjust", "technical");
    case "loans":
      return has("stock", "audit");
    case "power":
    case "entries":
    case "networks":
    case "readings":
      return has("technical", "coord", "audit");
    case "meters":
      return has("technical", "coord", "audit", "stock");
    case "prevention":
      return has("safety");
    case "office":
      return has("office", "issue");
    default:
      return has("view");
  }
};
export function sectionArea(kind: Kind): Area {
  switch (kind) {
    case "portfolio":
    case "milestones":
    case "finance":
      return "obras";
    case "procurement":
    case "stock":
    case "loans":
      return "materiais";
    case "meters":
    case "networks":
    case "entries":
    case "power":
    case "readings":
      return "redes";
    case "prevention":
    case "office":
      return "controle";
    case "shifts":
      return "equipes";
    default:
      return "atendimento";
  }
}
export const isService = (k: Kind) =>
  ["atendimento", "equipes"].includes(sectionArea(k));
export function visibleAreas(s: Scope) {
  return (Object.keys(areas) as Area[]).filter(
    (x) =>
      x === "resumo" ||
      x === "comparar" ||
      x === "equipes" ||
      Object.keys(labels).some(
        (k) => sectionArea(k as Kind) === x && canRead(s, k as Kind),
      ),
  );
}
export function library(s: Scope): Slice[] {
  return (Object.keys(labels) as Kind[])
    .filter((k) => canRead(s, k))
    .flatMap((section) => [
      { section },
      ...Object.keys(subsets[section] ?? {}).map((subset) => ({
        section,
        subset,
      })),
    ]);
}
export function label(x: Slice) {
  const title = x.subset ? subsets[x.section]?.[x.subset] : undefined;
  return [
    title ?? labels[x.section],
    x.state && states[x.state],
    x.cause && reasons[x.cause],
    x.priority != null && "Prioridade " + priorities[x.priority].toLowerCase(),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function scopeLabel(x: Slice) {
  return [
    x.unit,
    x.team,
    x.service && services[x.service],
    x.hour && shortStamp(x.hour),
    x.q && "Busca “" + x.q + "”",
  ]
    .filter(Boolean)
    .join(" · ");
}
export function detailKey(area: Area, x: Slice) {
  return [
    area,
    x.section,
    x.subset ||
      x.state ||
      (x.priority != null
        ? ["normal", "alta", "urgente"][x.priority]
        : undefined),
  ]
    .filter(Boolean)
    .join("__");
}
export function route(s: Scope, f: Filters) {
  const [name, kind, part] = f.estado?.split("__") ?? [];
  const area = visibleAreas(s).find((k) => name === k) ?? "resumo";
  if (!kind || !Object.hasOwn(labels, kind)) return { area };
  const section = kind as Kind;
  if (!canRead(s, section)) return { area, denied: true };
  const priority = ["normal", "alta", "urgente"].indexOf(part);
  const x: Slice = { section };
  if (part) {
    if (Object.hasOwn(subsets[section] ?? {}, part)) x.subset = part;
    else if (section === "pending" && activeStates.some((k) => k === part))
      x.state = part as keyof typeof states;
    else if (
      priority >= 0 &&
      ["pending", "received", "completed"].includes(section)
    )
      x.priority = priority;
    else return { area };
  }
  if (f.causa && section === "reasons") x.cause = f.causa;
  return { area, detail: x };
}
export function lineParams(f: WindowFilter, x: Slice) {
  const { hour, ...source } = x;
  const base = {
    ...f,
    ...source,
    service: isService(x.section)
      ? (x.service ?? f.service) || undefined
      : undefined,
  };
  if (hour && /^\d{4}-\d{2}-\d{2}T\d{2}$/.test(hour)) {
    const start = new Date(hour + ":00:00-03:00").getTime();
    if (Number.isFinite(start))
      return {
        ...base,
        from: new Date(start).toISOString(),
        to: new Date(start + 3600000).toISOString(),
      };
  }
  return base;
}
export function contextFor(section: Kind, id: string): Filters {
  switch (section) {
    case "stock":
      return { tipo: "material", id };
    case "procurement":
      return { estado: "orders" };
    case "power":
    case "entries":
      return { tipo: "ponto", id };
    case "meters":
      return { estado: "meters" };
    case "networks":
      return { tipo: "rede", id };
    default:
      return {};
  }
}
export const periodLabel = (f: WindowFilter) => {
  const start = f.from && stamp(f.from),
    end = f.to && stamp(new Date(Date.parse(f.to) - 1).toISOString());
  return start && end
    ? start.slice(0, 10) === end.slice(0, 10)
      ? start.slice(0, 10)
      : start.slice(0, 10) + " a " + end.slice(0, 10)
    : start
      ? "Desde " + start.slice(0, 10)
      : end
        ? "Até " + end.slice(0, 10)
        : "Toda a edição";
};
export const activeFilters = (s: Filters) =>
  !!(s.setor || s.ate || s.de || s.servico);
export const ratio = (x: number | null, y: number | null) =>
  x == null || y == null || !y ? "Sem base" : percent(x, y);
export const percentValue = (v: number | null) =>
  v == null ? "Sem medição" : number(v, 2) + "%";
export const amount = (v: number | null) =>
  v == null ? "Sem orçamento" : money(v);
export const lengthLabel = (sec: number | null) => {
  if (sec == null) return "Sem medição";
  if (sec < 1 && sec > 0) return "< 1 s";
  if (sec < 60) return number(sec, 0) + " s";
  if (sec < 3600) return number(sec / 60, 1) + " min";
  const min = Math.round(sec / 60);
  return (
    Math.floor(min / 60) + " h" + (min % 60 ? " " + (min % 60) + " min" : "")
  );
};
export const cellText = (x: Cell, name: string) =>
  x == null
    ? "—"
    : typeof x === "number"
      ? name.includes("(R$)")
        ? money(x)
        : number(x, name.includes("(s)") ? 6 : 3)
      : x;
export const stateText = (x: string) => textLabel(states, x);
export const shortStamp = (key: string) =>
  key.slice(8, 10) + "/" + key.slice(5, 7) + " · " + key.slice(11, 13) + "h";
export const serviceText = (x: string) => textLabel(services, x);
export const sample = (m: Metric) => [m.n, m.mean, m.median, m.p90];
export const localDay = (at: string) => dateKey(new Date(at));
export function distribution(
  rows: Distribution[],
  filter: (x: Distribution) => boolean,
) {
  const result = { received: 0, completed: 0, pending: 0, queued: 0 };
  for (const x of rows)
    if (filter(x)) {
      result.received += x.received;
      result.completed += x.completed;
      result.pending += x.pending;
      result.queued += x.queued;
    }
  return result;
}
export const searchText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
