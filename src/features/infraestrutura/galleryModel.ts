import type { Page } from "./domain";

export interface Evidence {
  id: string;
  kind: string;
  caption: string;
  mime: string;
  byte_count: number;
  created_at: string;
  author: string;
  restricted: boolean;
  request_id?: string;
  protocol?: string;
  location_id?: string;
  location_name?: string;
  visit_id?: string;
  work_id?: string;
  work_name?: string;
  milestone_name?: string;
  milestone_id?: string;
  loan_id?: string;
  letter_id?: string;
  supplier_name?: string;
  supplier_id?: string;
  asset_code?: string;
  item_code?: string;
  item_name?: string;
  loan_code?: string;
  notice_id?: string;
  import_id?: string;
  node_id?: string;
  declaration_id?: string;
  point_id?: string;
  item_id?: string;
  asset_id?: string;
  order_id?: string;
  previous_id?: string;
  next_id?: string;
  thumbnail?: string;
  comment_count?: number;
  comments?: { author?: string; body: string; at: string }[];
}
export const categories: Record<string, string> = {
  network: "Rede elétrica",
  hydraulic: "Água e hidrantes",
  meter: "Medidor",
  load: "Declaração de carga",
  reading: "Leitura do parque",
  notice: "Aviso preventivo",
  photo: "Foto",
  work: "Obra",
  visit: "Visita",
  public: "Solicitante",
  safety: "Segurança do Trabalho",
  letter: "Ofício",
  loan: "Empréstimo",
  stock: "Estoque",
  cost: "Custos",
  receipt: "Recebimento",
  quote: "Cotação",
  order: "Pedido de compra",
  history: "Histórico",
};
export const category = (item: Evidence) =>
  categories[item.kind] ?? "Evidência";
export const context = (item: Evidence) =>
  [
    item.protocol,
    item.work_name,
    item.milestone_name,
    item.location_name,
    item.supplier_name,
    item.loan_code,
    item.asset_code,
    item.item_name,
  ]
    .filter(Boolean)
    .join(" · ");

export interface Album extends Page<Evidence> {
  photos: number;
}
export const formats: Record<string, string> = {
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "application/pdf": "PDF",
  "text/csv": "CSV",
};
export const isPhoto = (item: Evidence) => item.mime.startsWith("image/");
export const format = (item: Evidence) => formats[item.mime] ?? "Arquivo";
export const size = (item: Evidence) =>
  item.byte_count < 1048576
    ? Math.ceil(item.byte_count / 1024) + " KB"
    : (item.byte_count / 1048576).toLocaleString("pt-BR", {
        maximumFractionDigits: 1,
      }) + " MB";

// Match infra.file_rights per category. Reading a photo for a quote or an
// audit does not imply permission to comment or to add a new version.
export function canWrite(kind: string, can: (...tasks: string[]) => boolean) {
  switch (kind) {
    case "safety":
      return can("safety");
    case "letter":
      return can("office");
    case "loan":
    case "stock":
      return can("stock");
    case "order":
    case "receipt":
    case "cost":
    case "history":
    case "quote":
      return can("cost");
    case "load":
    case "network":
    case "reading":
    case "notice":
    case "hydraulic":
    case "meter":
      return can("technical");
    case "visit":
    case "public":
    case "photo":
      return can("central", "technical", "field");
    case "work":
      return can("coord", "central", "technical");
    default:
      return false;
  }
}
export function canRevise(
  item: Evidence,
  can: (...tasks: string[]) => boolean,
) {
  return (
    !item.next_id &&
    !item.restricted &&
    !["safety", "letter", "loan", "history"].includes(item.kind) &&
    canWrite(item.kind, can)
  );
}
