import { supabase } from '@/integrations/supabase/client';
import { registerPrivateContractUpload } from '../../services/contractUpload';
import { validateContractFile } from '../../utils/contracts';
import type { CommercialUnit } from '../../types';
import type { PixContractTerms } from './PixContractPayment';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export type SaleRecordKind = 'ORDER' | 'LEGACY';
export type SaleItemContractState = 'PENDING_SIGNATURE' | 'SIGNED' | 'CANCELLED' | 'LEGACY_UNVERIFIED';

export interface SaleOrderSummary {
  recordId: string;
  kind: SaleRecordKind;
  orderId: string | null;
  saleId: string | null;
  reference: string;
  createdAt: string;
  status: string;
  buyerName: string;
  buyerTradeName: string | null;
  displayName: string;
  negotiatedTotal: number | null;
  spacesSubtotal: number | null;
  feesTotal: number | null;
  paymentMethod: string | null;
  installmentCount: number | null;
  itemCount: number;
  activeCount: number;
  signedCount: number;
  pendingCount: number;
  cancelledCount: number;
  legacyCount: number;
  activeItemsTotal: number | null;
  lotIds: string[];
  /** null quando o usuário não pode consultar contratos. */
  documentCount: number | null;
  paidInstallments: number;
  foodPoints?: { name: string; structure: string }[];
}

export interface SaleOrdersFilters {
  search: string;
  status: '' | 'PENDING' | 'PARTIAL' | 'SIGNED' | 'CANCELLED_PARTIAL' | 'LEGACY';
  hasDocument: '' | 'yes' | 'no';
  paymentMethod: string;
  from: string;
  to: string;
  segment?: string;
}

export const EMPTY_SALE_FILTERS: SaleOrdersFilters = { search: '', status: '', hasDocument: '', paymentMethod: '', from: '', to: '', segment: '' };
export const SALE_ORDERS_PAGE_SIZE = 20;

export interface SaleOrdersPage {
  total: number;
  rows: SaleOrderSummary[];
  documentsAccessible: boolean;
}

const num = (value: unknown): number | null => (value === null || value === undefined || value === '' ? null : Number(value));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapSummaryRow(row: any, documentsAccessible: boolean): SaleOrderSummary {
  return {
    recordId: row.record_id,
    kind: row.kind,
    orderId: row.order_id ?? null,
    saleId: row.sale_id ?? null,
    reference: row.reference,
    createdAt: row.created_at,
    status: row.status,
    buyerName: row.buyer_name ?? '',
    buyerTradeName: row.buyer_trade_name ?? null,
    displayName: row.display_name || row.buyer_name || '—',
    negotiatedTotal: num(row.negotiated_total),
    spacesSubtotal: num(row.spaces_subtotal),
    feesTotal: num(row.fees_total),
    paymentMethod: row.payment_method ?? null,
    installmentCount: num(row.installment_count),
    itemCount: Number(row.item_count ?? 0),
    activeCount: Number(row.active_count ?? 0),
    signedCount: Number(row.signed_count ?? 0),
    pendingCount: Number(row.pending_count ?? 0),
    cancelledCount: Number(row.cancelled_count ?? 0),
    legacyCount: Number(row.legacy_count ?? 0),
    activeItemsTotal: num(row.active_items_total),
    lotIds: (row.lot_ids ?? []).filter(Boolean),
    documentCount: documentsAccessible ? Number(row.documents_visible ?? row.document_count ?? 0) : null,
    paidInstallments: Number(row.paid_installments ?? 0),
    foodPoints: row.food_points ?? [],
  };
}

export async function fetchSaleOrdersPage(projectId: string, filters: SaleOrdersFilters, page: number): Promise<SaleOrdersPage> {
  const { data, error } = await db.rpc('list_commercial_sale_orders', {
    p_project_id: projectId,
    p_search: filters.search.trim() || null,
    p_status: filters.status || null,
    p_has_document: filters.hasDocument === '' ? null : filters.hasDocument === 'yes',
    p_payment_method: filters.paymentMethod || null,
    p_from: filters.from || null,
    p_to: filters.to || null,
    p_limit: SALE_ORDERS_PAGE_SIZE,
    p_offset: page * SALE_ORDERS_PAGE_SIZE,
    ...(filters.segment ? { p_segment_slug: filters.segment } : {}),
  });
  if (error) throw error;
  const rawTotal: unknown = data?.total;
  // A successful transport response without a count is not an observed zero.
  // Validate here so the dashboard summary and the dedicated list agree.
  const total = typeof rawTotal === 'number'
    ? rawTotal : typeof rawTotal === 'string' && rawTotal.trim() !== '' ? Number(rawTotal) : NaN;
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error('Consulta de vendas indisponível: total de registros inválido ou ausente.');
  }
  const documentsAccessible = Boolean(data?.documentsAccessible);
  return {
    total,
    rows: (data?.rows ?? []).map((row: unknown) => mapSummaryRow(row, documentsAccessible)),
    documentsAccessible,
  };
}

export interface SaleOrderItemDetail {
  itemId: string | null;
  saleId?: string | null;
  lotId: string;
  entityId: string | null;
  publicIdentifier: string;
  lotNumber: string | null;
  displayName: string | null;
  areaSnapshot: number | null;
  itemTotal: number | null;
  commercialUnit?: CommercialUnit;
  unitQuantity?: number | null;
  structureIdentifier?: string | null;
  structureName?: string | null;
  pricingStage?: string | null;
  contractState: SaleItemContractState;
  signedAt?: string | null;
  cancelledAt?: string | null;
  lotStatus: string;
}

export interface SaleContractVersion {
  id: string; version: number; storagePath: string; originalName: string; mimeType: string;
  fileSize: number; uploadedAt: string; supersededAt: string | null;
  uploadedBy?: string | null;
  uploadedByName?: string | null;
  coveredLotIds?: string[] | null;
  pixTerms?: PixContractTerms | null;
}

export interface SaleContract {
  isActive?: boolean;
  contractId: string;
  scope: 'LOT' | 'ORDER_ITEMS';
  contractNumber: string | null;
  activeVersion: number;
  createdAt: string;
  lotIds: string[];
  historicalLotIds?: string[];
  versions: SaleContractVersion[];
}

export interface SaleOrderDetail {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  header: Record<string, any>;
  items: SaleOrderItemDetail[];
  installments: { number: number; dueDate: string; amount: number; paymentStatus: string; paidAt: string | null }[];
  /** null = sem permissão para consultar documentos (não significa ausência). */
  contracts: SaleContract[] | null;
  documentsAccessible: boolean;
}

export async function fetchSaleOrderDetail(record: Pick<SaleOrderSummary, 'orderId' | 'saleId'>): Promise<SaleOrderDetail> {
  const { data, error } = await db.rpc('get_commercial_sale_order_detail', {
    p_order_id: record.orderId, p_sale_id: record.orderId ? null : record.saleId,
  });
  if (error) throw error;
  return {
    header: data?.header ?? {},
    items: (data?.items ?? []).map((item: SaleOrderItemDetail) => ({
      ...item,
      areaSnapshot: num(item.areaSnapshot),
      itemTotal: num(item.itemTotal),
    })),
    installments: (data?.installments ?? []).map((row: { amount: unknown }) => ({ ...row, amount: Number(row.amount) })),
    contracts: data?.documentsAccessible ? (data?.contracts ?? []).map((c: SaleContract) => ({
      ...c,
      lotIds: (c.lotIds ?? []).filter(Boolean),
      versions: (c.versions ?? []).map((v) => ({ ...v, fileSize: Number(v.fileSize) })),
    })) : null,
    documentsAccessible: Boolean(data?.documentsAccessible),
  };
}

/** Documentos compartilhados aparecem uma vez; contratos por lote também, deduplicados por ID. */
export function uniqueContracts(contracts: readonly SaleContract[]): SaleContract[] {
  const seen = new Map<string, SaleContract>();
  contracts.forEach((contract) => { if (!seen.has(contract.contractId)) seen.set(contract.contractId, contract); });
  return Array.from(seen.values());
}

export async function attachOrderContract(params: {
  orgId: string; orderId: string; lotIds: string[]; file: File; contractNumber?: string; contractId?: string | null;
  onProgress?: (phase: 'upload' | 'register' | 'done') => void;
}) {
  const validationError = validateContractFile(params.file);
  if (validationError) throw new Error(validationError);
  if (params.lotIds.length === 0) throw new Error('Selecione ao menos um espaço.');
  const registration = await registerPrivateContractUpload({
    dir: `${params.orgId}/orders/${params.orderId}`,
    file: params.file,
    operation: 'attach_order_contract',
    onProgress: params.onProgress,
    args: {
      p_order_id: params.orderId,
      p_lot_ids: [...new Set(params.lotIds)].sort(),
      p_contract_number: params.contractNumber?.trim() || null,
      p_contract_id: params.contractId ?? null,
    },
  });
  params.onProgress?.('done');
  return registration as { contractId: string; version: number; versionId: string };
}

export function describeSalesError(error: unknown): string {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
  if (message.includes('MAP_PERMISSION_DENIED') || message.includes('row-level security')) return 'Você não tem permissão para esta ação.';
  if (message.includes('ITEM_NOT_IN_ORDER')) return 'Algum espaço selecionado não pertence a esta venda.';
  if (message.includes('SALE_CHANGED')) return 'A venda deste ponto foi alterada. Atualize os dados antes de anexar o contrato.';
  if (message.includes('CONTRACT_OBJECT_NOT_FOUND')) return 'O arquivo não foi confirmado no armazenamento. Tente novamente.';
  if (message.includes('COMMERCIAL_PACKAGE_PDF_REQUIRED')) return 'Envie o PDF assinado da locação do parque.';
  if (message.includes('COMMERCIAL_PACKAGE_CONTRACT_EXISTS')) return 'O pedido já tem um contrato. Abra o documento para registrar uma nova versão.';
  if (/COMMERCIAL_PACKAGE_(COMPONENT|CONTRACT_SCOPE)|USE_COMMERCIAL_PACKAGE_CHECKOUT/.test(message)) {
    return 'Anexe um único documento ao pedido do Parque Stallonne para abranger os pontos incluídos.';
  }
  if (message.includes('INVALID_CONTRACT_FILE')) return 'Envie um PDF ou DOCX de até 15 MB.';
  if (message.includes('ORDER_NOT_FOUND')) return 'Venda não encontrada.';
  if (message.includes('Failed to fetch') || message.includes('NetworkError')) return 'Falha de conexão. Verifique a internet e tente novamente.';
  return message || 'Não foi possível concluir a operação.';
}

export interface ReviseSaleOrderParams {
  orderId: string;
  addLotIds: string[];
  removeItemIds: string[];
  fees?: { admin: number; ppci: number; cleaning: number } | null;
  installmentCount?: number | null;
  reason?: string;
  expectedUpdatedAt?: string | null;
}

/** Troca/adição/retirada de lotes numa operação transacional no servidor (revalida permissão e disponibilidade). */
export async function reviseSaleOrder(params: ReviseSaleOrderParams) {
  const reason = params.reason?.trim();
  if (!reason) throw new Error('A alteração precisa de uma descrição automática para auditoria.');
  const { data, error } = await db.rpc('revise_sale_order_items', {
    p_order_id: params.orderId,
    p_add_lot_ids: params.addLotIds,
    p_remove_item_ids: params.removeItemIds,
    p_fee_admin: params.fees?.admin ?? null,
    p_fee_ppci: params.fees?.ppci ?? null,
    p_fee_cleaning: params.fees?.cleaning ?? null,
    p_installment_count: params.installmentCount ?? null,
    p_reason: reason,
    p_expected_updated_at: params.expectedUpdatedAt ?? null,
  });
  if (error) throw error;
  return data as { orderId: string; before: Record<string, unknown>; after: Record<string, unknown> };
}

export function describeReviseError(error: unknown): string {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
  const tail = (code: string) => message.split(`${code}:`)[1]?.trim();
  if (message.includes('LOT_NOT_AVAILABLE')) return `O espaço ${tail('LOT_NOT_AVAILABLE') ?? ''} não está mais disponível. Atualize e escolha outro.`;
  if (message.includes('LOT_PRICE_UNAVAILABLE')) return `O espaço ${tail('LOT_PRICE_UNAVAILABLE') ?? ''} não tem preço oficial definido.`;
  if (message.includes('LOT_NOT_IN_PROJECT')) return 'Algum espaço escolhido não pertence a este mapa.';
  if (message.includes('ORDER_WOULD_BE_EMPTY')) return 'A venda precisa manter ao menos um espaço. Para encerrar, cancele a venda.';
  if (message.includes('TOTAL_BELOW_PAID')) return 'O novo total ficaria abaixo do valor já recebido.';
  if (message.includes('PIX_PAID_TOTAL_CHANGED')) return 'O Pix desta venda já foi recebido. Confira o pagamento no Financeiro antes de alterar o total.';
  if (message.includes('INVALID_INSTALLMENT_COUNT')) return 'Quantidade de parcelas inválida para os valores já recebidos.';
  if (message.includes('LOT_OUTSIDE_ORDER_SCOPE')) return 'Escolha um espaço na mesma estrutura ou no mesmo recorte comercial da venda.';
  if (message.includes('LOT_CONTRACT_ORIGIN_UNCERTAIN')) return 'Há um contrato ativo cuja venda de origem precisa ser conferida.';
  if (message.includes('ITEM_NOT_ACTIVE') || message.includes('INVALID_REPLACEMENTS')) return 'Confira os módulos da venda e escolha destinos diferentes e disponíveis.';
  if (message.includes('ORDER_CHANGED')) return 'A venda foi alterada por outra pessoa. Reabra e tente novamente.';
  if (message.includes('ORDER_NOT_ACTIVE')) return 'Esta venda não está ativa.';
  if (message.includes('NOTHING_TO_CHANGE')) return 'Nenhuma alteração para salvar.';
  if (message.includes('REASON_REQUIRED')) return 'Informe o motivo da alteração.';
  return describeSalesError(error);
}

export interface SaleOrderRevision {
  id: string; createdAt: string; reason: string; actorName: string | null;
  before: { lots?: string[]; negotiated_total?: number; installment_count?: number };
  after: { migration_version?: string | null; lots?: string[]; negotiated_total?: number; installment_count?: number };
}

/** Revisões da venda + versão atual (trava otimista da edição). */
export async function fetchSaleOrderRevisions(orderId: string): Promise<{ updatedAt: string; revisions: SaleOrderRevision[] }> {
  const { data, error } = await db.rpc('get_sale_order_revisions', { p_order_id: orderId });
  if (error) throw error;
  return { updatedAt: data?.updatedAt, revisions: data?.revisions ?? [] };
}

export async function fetchPackageRevisionReview(orderId: string): Promise<{ operator: string; updatedAt: string; possibleOverlaps: number }> {
  const { data, error } = await db.rpc('get_commercial_package_revision_review', { p_order_id: orderId });
  if (error) throw error;
  if (!data?.operator || !data.updatedAt || !Number.isInteger(data.possibleOverlaps)) {
    throw new Error('A sessão ou a conferência de origem da venda está incompleta.');
  }
  return data;
}

export async function relocateSignedModules(orderId: string, updatedAt: string, replacements: { item_id: string; lot_id: string }[], reason: string) {
  const { error } = await supabase.rpc('revise_sale_order_items', {
    p_order_id: orderId, p_expected_updated_at: updatedAt, p_replacements: replacements, p_reason: reason,
  });
  if (error) throw error;
}

export async function cancelEntireOrder(orderId: string, updatedAt: string, itemIds: string[], reason: string) {
  const { error } = await supabase.rpc('cancel_sale_order_items', {
    p_order_id: orderId, p_expected_updated_at: updatedAt, p_item_ids: itemIds, p_reason: reason,
  });
  if (error) throw error;
}

export async function archiveSaleContract(orderId: string, contract: SaleContract) {
  const { error } = await supabase.rpc('archive_sale_contract', {
    p_order_id: orderId, p_contract_id: contract.contractId, p_expected_version: contract.activeVersion,
  });
  if (error) throw error;
}
