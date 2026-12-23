import {
  address,
  base,
  idSchema,
  number,
  parseFilters,
  type Filters,
} from "../domain";
export const itemKinds = {
  consumable: "Consumível",
  reusable: "Reutilizável",
  tool: "Ferramenta",
  equipment: "Equipamento",
};
export const depotKinds = {
  depot: "Depósito",
  room: "Sala",
  box: "Caixa",
  shelf: "Prateleira",
  bin: "Posição",
};
export const conditions = {
  fit: "Apto",
  inspection: "Em vistoria",
  damaged: "Avariado",
  lost: "Extraviado",
};
export const finalConditions = {
  ...conditions,
  written_off: "Baixado",
  consumed: "Consumido",
};
export const custody = {
  depot: "No depósito",
  field: "Em campo",
  loan: "Emprestado",
  installed: "Instalado",
  lost: "Extraviado",
  written_off: "Baixado",
  returned: "Devolvido ao fornecedor",
  previous: "Transferido a outra edição",
};
export const changeKinds = {
  asset: "Patrimônio inicial",
  count: "Inventário",
  transfer: "Transferência",
  field: "Uso provisório",
  loan: "Entrega ao tomador",
  return_loan: "Devolução ao depósito",
  consume: "Consumo",
  collect: "Recolhimento",
  condition: "Mudança de condição",
  write_off: "Baixa",
  receipt: "Recebimento",
  return: "Devolução ao fornecedor",
  install: "Instalação",
  remove: "Retirada",
  reverse: "Estorno",
  carry_in: "Entrada de outra edição",
  carry_out: "Envio a outra edição",
};
export const statuses = {
  short: "Falta suprir",
  overdue: "Devolução vencida",
  field: "Fora do depósito",
  uncounted: "Contagem incompleta",
};
export const orderStates = {
  open: "Pendentes",
  late: "Atrasados",
  done: "Recebidos",
};
export const loanStates = {
  draft: "Em preparação",
  issued: "Com o tomador",
  closed: "Encerrado",
  cancelled: "Cancelado",
};
export const countStates = {
  pending: "Em revisão",
  approved: "Aprovada",
  rejected: "Para recontagem",
};
export const requestPhases = { plan: "Previsão", request: "Requisição" };
export const qty = (value: number, unit: string) =>
  number(value, 3) + " " + unit;
export const precision = (digits?: number) =>
  digits == null ? 0.001 : 10 ** -digits;
export const variant = (
  x: Pick<Item, "label" | "code" | "specification" | "unit">,
) => [x.code, x.label, x.specification, x.unit].filter(Boolean).join(" · ");
export interface Target {
  work_id?: string;
  request_id?: string;
}
export interface StockSize {
  physical: number;
  free: number;
  reserved: number;
  inspection: number;
  damaged: number;
}
export interface Totals extends StockSize {
  unit: string;
  field: number;
  installed: number;
  loaned: number;
  consumed: number;
  collected: number;
  lost: number;
  overdue: number;
  needed: number;
  received: number;
}
export interface Summary {
  pending: number;
  overdue: number;
  field: number;
  unreviewed: number;
  by_unit: Totals[];
}
export interface Depot {
  id: string;
  code: string;
  label: string;
  kind: keyof typeof depotKinds;
  parent_id?: string;
  owner_id: string;
  owner: string;
  access_rule: string;
  active: boolean;
  version: number;
  path: string;
  covered: number;
  expected: number;
  counted: boolean;
}
export interface Position extends StockSize {
  depot_id: string;
  label: string;
  code: string;
  counted: boolean;
  cutoff?: string;
}
export interface Reservation extends Target {
  id: string;
  quantity: number;
  depot_id: string;
  pickup: string;
  asset_id?: string;
  asset_code?: string;
  current_depot_id?: string;
  needs_transfer: boolean;
  ready: boolean;
  purpose: "work" | "loan" | "meter";
  starts_at: string;
  ends_at?: string;
}
export interface Item extends Totals {
  id: string;
  catalog_id: string;
  code: string;
  label: string;
  category: string;
  kind: keyof typeof itemKinds;
  digits: number;
  specification: string;
  serialized: boolean;
  planned: number;
  requested: number;
  ordered: number;
  outstanding: number;
  written_off: number;
  addresses: Position[];
  reservations: Reservation[];
  last_photo_id?: string;
  next_due?: string;
  covered: number;
  expected_depots: number;
}
export interface Asset {
  id: string;
  item_id: string;
  code: string;
  label: string;
  serial?: string;
  specification: string;
  condition: keyof typeof finalConditions;
  custody: keyof typeof custody;
  depot_id?: string;
  depot?: string;
  location_id?: string;
  version: number;
  meter_type?: string;
  capacity?: number;
  capacity_unit?: string;
  available: boolean;
  value?: number;
  last_photo_id?: string;
}
export interface Count {
  id: string;
  item_id: string;
  code: string;
  label: string;
  unit: string;
  depot_id: string;
  depot: string;
  counted: number;
  expected: number;
  difference: number;
  cutoff: string;
  reason: string;
  state: keyof typeof countStates;
  version: number;
  review_reason?: string;
  reviewed_at?: string;
  value?: number;
}
export interface Need extends Target {
  id: string;
  item_id: string;
  label: string;
  code: string;
  unit: string;
  quantity: number;
  phase: keyof typeof requestPhases;
  needed_on?: string;
  reason: string;
  work?: string;
  ordered: number;
  received: number;
  outstanding: number;
  version: number;
}
export interface GoodsReceipt {
  id: string;
  document: string;
  quantity: number;
  depot_id: string;
  returned: number;
  lot_code?: string;
  at: string;
}
export interface OrderLine {
  id: string;
  item_id: string;
  label: string;
  code: string;
  unit: string;
  quantity: number;
  serialized: boolean;
  received: number;
  outstanding: number;
  amount?: number;
  receipts: GoodsReceipt[];
}
export interface Order extends Target {
  id: string;
  supplier_id: string;
  supplier: string;
  work?: string;
  document: string;
  due: string;
  open: boolean;
  late: boolean;
  lines: OrderLine[];
}
export interface Movement extends Target {
  id: string;
  item_id: string;
  label: string;
  code: string;
  unit: string;
  quantity: number;
  kind: keyof typeof changeKinds;
  asset_id?: string;
  asset_code?: string;
  depot_id?: string;
  depot?: string;
  destination_id?: string;
  destination?: string;
  reason?: string;
  document?: string;
  loan_id?: string;
  location_id?: string;
  author: string;
  at: string;
  prior?: keyof typeof finalConditions;
  condition?: keyof typeof finalConditions;
  reversed_id?: string;
  reversible: boolean;
  basis?: number;
  basis_partial?: boolean;
}
export interface LoanList extends Target {
  id: string;
  code: string;
  borrower: string;
  recipient: string;
  due_at: string;
  issued_at?: string;
  closed_at?: string;
  state: keyof typeof loanStates;
  overdue: boolean;
  version: number;
}
export interface LoanLine {
  id: string;
  item_id: string;
  code: string;
  label: string;
  specification: string;
  unit: string;
  quantity: number;
  remaining: number;
  asset_id?: string;
  asset_code?: string;
  depot_id: string;
  depot: string;
  notes?: string;
}
export interface Loan extends LoanList {
  contact: string;
  purpose: string;
  location_id?: string;
  template?: {
    id: string;
    title: string;
    body: string;
    version: number;
    approved_at: string;
    verified_at?: string;
  };
  file_id?: string;
  lines: LoanLine[];
  returns: {
    id: string;
    loan_item_id: string;
    quantity: number;
    condition: keyof typeof conditions;
    depot?: string;
    notes?: string;
    at: string;
    author: string;
  }[];
  notes: { reason: string; at: string; author: string }[];
}
export interface Collection extends Target {
  id: string;
  kind: "field" | "loan" | "installed";
  item_id: string;
  code: string;
  label: string;
  quantity: number;
  unit: string;
  sector: string;
  place: string;
  location_id?: string;
  asset_id?: string;
  asset_code?: string;
  loan_id?: string;
  assignment_id?: string;
  custodian?: string;
}
export interface Forecast {
  item_id: string;
  code: string;
  label: string;
  unit: string;
  source: string;
  physical: number;
  held: number;
  free: number;
  firm: number;
  applied: number;
  recovered: number;
  lost: number;
  moved: number;
  peak: number;
  demand: number;
  margin: number;
  required: number;
  buy: number;
  early?: number;
  lead_days: number;
  quote_by?: string;
  coverage_complete: boolean;
}
export type LabelType = "material" | "ativo" | "endereco";
export function labelPath(type: LabelType, id: string, edition: number) {
  return address("materiais", {
    edicao: String(edition),
    id,
    ...(type === "endereco"
      ? { estado: "depots" }
      : { tipo: type, estado: type === "ativo" ? "assets" : "stock" }),
  });
}
// A label may point only to an authenticated, typed record in the current portal.
// Rebuild the path rather than navigate to decoded input.
export function fromLabel(input: string, origin: string) {
  try {
    const url = new URL(input, origin);
    if (
      url.origin !== origin ||
      url.username ||
      url.password ||
      url.pathname !== base + "/materiais" ||
      url.hash
    )
      return;
    const { edicao, id, tipo, estado } = parseFilters(url.search);
    if (!edicao || !idSchema.safeParse(id).success || !id) return;
    const type =
      tipo === "material" || tipo === "ativo"
        ? tipo
        : !tipo && estado === "depots"
          ? "endereco"
          : undefined;
    if (!type) return;
    const expected = new URL(labelPath(type, id, Number(edicao)), origin);
    const params = [...url.searchParams];
    if (
      params.length !== expected.searchParams.size ||
      [...expected.searchParams].some(
        ([key, value]) => url.searchParams.get(key) !== value,
      )
    )
      return;
    return expected.pathname + expected.search;
  } catch {
    return;
  }
}
export function contextTarget(f: Filters): Target {
  return f.tipo === "obra" && f.id
    ? { work_id: f.id }
    : f.tipo === "demanda" && f.id
      ? { request_id: f.id }
      : {};
}
