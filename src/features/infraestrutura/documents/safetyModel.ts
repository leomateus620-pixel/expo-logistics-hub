import type { Option, Page } from "../domain";
export const scopeStatuses = {
  undefined: "Critérios a definir",
  blocked: "Mobilização impedida",
  no_provider: "Sem prestador",
  pending: "Pendências",
  expiring: "Vencimento próximo",
  reviewed: "Documentação conferida",
};
export const fileStatuses = {
  missing: "Documento pendente",
  review: "Em revisão",
  expired: "Vencido",
  future: "Vigência futura",
  correction: "Em correção",
  rejected: "Recusado",
  approved: "Conferido",
  undefined: "Critérios a definir",
  no_provider: "Sem prestador",
};
export const effects = {
  inform: "Informar pendência",
  block: "Impedir mobilização",
};
export const decisions = {
  approved: "Aprovar documento",
  correction: "Devolver para correção",
  rejected: "Recusar documento",
};
export interface Submission {
  id: string;
  version: number;
  file_id: string;
  valid_from: string;
  valid_until: string;
  submitted_by: string;
  at: string;
  state?: keyof typeof decisions;
  opinion?: string;
  reviewed_at?: string;
  reviewer_name?: string;
}
export interface Requirement {
  id: string;
  label: string;
  mandatory: boolean;
  effect: keyof typeof effects;
  lead_days: number;
  reviewer: string;
  person_ref?: string;
  supplier?: string;
  work?: string;
  sector?: string;
  work_id?: string;
  supplier_id?: string;
}
export interface Item extends Requirement {
  set_id: string;
  status: keyof typeof fileStatuses;
  warning: boolean;
  blocking: boolean;
  submissions: Submission[];
  invite_id?: string;
  expires_at?: string;
}
export interface Matrix {
  id: string;
  title: string;
  discipline_id: string;
  version: number;
  valid_from: string;
  valid_until?: string;
  published_at?: string;
  retired_at?: string;
  publication_reason?: string;
  lines: Requirement[];
}
export interface Pair {
  work_id: string;
  work: string;
  work_state: keyof typeof import("../works/model").workStates;
  place: string;
  discipline: string;
  sector: string;
  due?: string;
  discipline_id: string;
  supplier_id?: string;
  supplier?: string;
  status: keyof typeof scopeStatuses;
  blocking: boolean;
  warning: boolean;
  requirements: Item[];
}
export interface Inspection {
  id: string;
  work_id: string;
  work: string;
  owner: string;
  request_id?: string;
  file_id?: string;
  finding: string;
  action: string;
  due: string;
  closed_at?: string;
  result?: string;
}
export interface SafetyPage extends Page<Pair> {
  sets: Matrix[];
  reviewers: Option[];
  inspections: Inspection[];
  date: string;
}
export interface Provider {
  id: string;
  version: number;
  supplier_id: string;
  supplier: string;
  source: string;
  external_id?: string;
  source_version?: string;
  verified: boolean;
  at: string;
}

export const frontKey = (p: Pair) => p.work_id + "/" + (p.supplier_id ?? "");
export function frontSummary(p: Pair) {
  const required = p.requirements;
  const approved = required.filter((item) => item.status === "approved").length;
  const pending = required.filter((item) => item.status === "missing").length;
  const reviewing = required.filter((item) => item.status === "review").length;
  const attention = required
    .filter((item) => item.warning || item.status === "expired")
    .sort((a, b) =>
      (a.submissions[0]?.valid_until ?? "").localeCompare(
        b.submissions[0]?.valid_until ?? "",
      ),
    )[0];
  const left = required.length - approved - pending - reviewing;
  const notes = [
    pending && (pending === 1 ? "1 faltante" : pending + " faltantes"),
    reviewing && reviewing + " em revisão",
    left && left + " a regularizar",
  ].filter(Boolean);
  return { approved, notes, attention };
}
