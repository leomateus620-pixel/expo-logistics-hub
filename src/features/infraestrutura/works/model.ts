import type { Page, Option } from "../domain";
export const modes = {
  temporary: "Provisória",
  permanent: "Permanente",
  recurring: "Recorrente",
};
export const modeText = {
  temporary:
    "Monte uma estrutura de uso temporário e acompanhe a desmontagem e o recolhimento.",
  permanent:
    "Acompanhe o projeto, os responsáveis técnicos, os marcos, os custos e o aceite final.",
  recurring:
    "Planeje um serviço que se repete a cada edição ou intervalo de calendário.",
};
export const workStates = {
  planned: "Planejada",
  running: "Em andamento",
  material: "Aguardando material",
  supplier: "Aguardando fornecedor",
  paused: "Pausada",
  done: "Concluída",
  cancelled: "Cancelada",
};
export const risks = {
  safety: "Segurança",
  access: "Acesso",
  operation: "Operação",
};
export const issues = {
  ...risks,
  ...workStates,
  unassigned: "Sem executor",
  milestone: "Marco vencido",
  overdue: "Em atraso",
};
export const methods = {
  checklist: "Checklist por etapas",
  direct: "Percentual medido",
  weighted: "Etapas com peso",
  quantity: "Quantidades por trecho",
};
export const frequencies = {
  edition: "Por edição",
  month: "Mensal",
  year: "Anual",
};
export const mobilization = {
  undefined: "Critérios a definir",
  blocked: "Mobilização impedida",
  pending: "Documentação pendente",
  expiring: "Vencimento durante o serviço",
  reviewed: "Documentação conferida",
};
export const events = {
  work: "Cadastro ou revisão",
  convert: "Demanda vinculada",
  work_state: "Situação alterada",
  prepare: "Preparada por recorrência",
  paint: "Trecho medido",
  progress: "Avanço registrado",
  milestone: "Marco atualizado",
  collect: "Recolhimento",
};
export const pct = (n?: number | null) =>
  n == null
    ? "Sem medição"
    : n.toLocaleString("pt-BR", { maximumFractionDigits: 3 }) + "%";
export interface Work {
  criterion?: string;
  method?: keyof typeof methods;
  planned_start?: string;
  started_at?: string;
  finished_at?: string;
  amounts?: Pick<
    Area,
    "planned" | "applied" | "balance" | "unit" | "deferred"
  > & { sections: number; complete: number };
  trend?: [string, number][];
  spots?: number;
  plan?: { steps: number; complete: number; next_due?: string };
  id: string;
  title: string;
  version: number;
  state: keyof typeof workStates;
  mode: keyof typeof modes;
  sector: string;
  place: string;
  discipline: string;
  owner_name: string;
  executor?: string;
  impact?: keyof typeof risks;
  critical: boolean;
  issues: (keyof typeof issues)[];
  action_needed?: string;
  reason?: string;
  due?: string;
  last_step?: string;
  next_step?: string;
  progress?: number;
  updated_at: string;
  collection?: string;
  entity_id?: string;
  location_id?: string;
}
export interface WorkList extends Page<Work> {
  counts: Record<"all" | "running" | "critical" | "material" | "done", number>;
  critical: number;
  running: number;
  materials: number;
  measured: number;
  average: number;
  centers?: Option[];
  disciplines: Option[];
}
export interface Step {
  id: string;
  title: string;
  due?: string;
  mandatory: boolean;
  weight?: number;
  progress: number;
  completed_on?: string;
  completed_name?: string;
  files?: number;
}
export interface Area {
  id: string;
  place: string;
  unit: string;
  planned: number;
  applied: number;
  deferred: number;
  balance: number;
  reason?: string;
  carry_over: number;
}
export interface WorkDetail extends Work {
  scope?: string;
  planned_start?: string;
  started_at?: string;
  finished_at?: string;
  technician?: string;
  owner_id?: string;
  external_owner?: string;
  can_check?: boolean;
  requester?: string;
  team_id?: string;
  center_id?: string;
  area_m2?: number;
  method: keyof typeof methods;
  criterion?: string;
  periodicity?: keyof typeof frequencies;
  lead_days?: number;
  occurrence?: string;
  previous_context?: string;
  previous_work?: string;
  steps: Step[];
  sections: Area[];
  measurements: {
    id: string;
    previous?: number;
    current_value: number;
    person: string;
    reference_date: string;
    place?: string;
    step?: string;
    observation?: string;
    correction?: string;
    file_id?: string;
  }[];
  history: {
    id: string;
    action: string;
    state: string;
    reason?: string;
    result?: string;
    at: string;
    person: string;
  }[];
  suppliers: (Option & { role: string })[];
  requests: Option[];
  mobilization: string;
}
export const revision = (work: Work) => ({
  id: work.id,
  version: work.version,
});
