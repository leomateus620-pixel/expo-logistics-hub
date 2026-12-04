import type { LotPricingStage } from '../utils/lotPricing2028';
import type { CommercialUnit } from '../types';

export type SalesStage = LotPricingStage;

/** Métodos aceitos em novas vendas. */
export const SALES_PAYMENT_METHODS = ['PIX', 'BOLETO_AVISTA', 'BOLETO_PARCELADO'] as const;
export type SalesPaymentMethod = (typeof SALES_PAYMENT_METHODS)[number];

export const SALES_PAYMENT_METHOD_LABELS: Record<SalesPaymentMethod, string> = {
  PIX: 'Pix à vista',
  BOLETO_AVISTA: 'Boleto à vista',
  BOLETO_PARCELADO: 'Boleto parcelado',
};

/** Rótulos para leitura de vendas antigas (inclui métodos não mais oferecidos). */
const LEGACY_METHOD_LABELS: Record<string, string> = {
  ...SALES_PAYMENT_METHOD_LABELS,
  PIX: 'Pix',
  BOLETO: 'Boleto',
  TRANSFERENCIA: 'Transferência',
  CARTAO: 'Cartão',
  OUTRO: 'Outro',
};

export function paymentMethodLabel(method: string | null | undefined): string {
  if (!method) return '—';
  return LEGACY_METHOD_LABELS[method] ?? method;
}

export const SALES_STAGE_LABELS: Record<SalesStage, string> = {
  RENOVACAO: 'Renovação',
  SEGUNDA_ETAPA: '2ª Etapa',
};

export const MAX_INSTALLMENTS = 36;

/** Identificação mínima guardada ao clicar num espaço. O preço vem sempre do servidor. */
export interface SalesSelectionEntry {
  lotId: string;
  publicIdentifier: string;
  displayName: string;
  /** Contexto de origem: pavilhão (módulo interno) ou quadra externa. */
  context: string | null;
  /** Display-only official identity; refreshed by lot ID when inventory changes. */
  title?: string;
  location?: string | null;
  area?: string | null;
  commercialUnit?: CommercialUnit;
  includedPoints?: readonly { id: string; label: string }[];
}

export interface SalesBuyerDraft {
  buyerName: string;
  /** Nome fantasia opcional; nunca substitui a razão social. */
  tradeName: string;
  documentNumber: string;
  phone: string;
  email: string;
  notes: string;
}

export interface SalesFeesDraft {
  adminCents: number;
  ppciCents: number;
  cleaningCents: number;
}

export interface SalesDueDateDraft {
  dueDate: string;
  /** Ausente em cronogramas sem origem registrada. */
  dueDateMode?: 'MONTHLY' | 'CUSTOM';
}

export interface SalesInstallmentDraft extends SalesDueDateDraft {
  amountCents: number;
  manualAmount?: boolean;
}

export interface SalesPaymentDraft {
  paymentMethod: SalesPaymentMethod;
  /** Quantidade digitada (aplicada só ao clicar em "Aplicar parcelas"). */
  countInput: string;
  installments: SalesInstallmentDraft[];
  /** true quando algum valor foi editado à mão — não recalcular sozinho. */
  manualAmounts: boolean;
  /** Entrada ainda não confirmada; o cronograma conserva a última data válida. */
  firstDueDateInput?: string;
  previousDueDates?: SalesDueDateDraft[];
}

export interface SalesInstallment {
  number: number;
  dueDate: string;
  amount: number;
}

export interface SalesOrderPayload {
  projectId: string;
  operatorId: string;
  expectedPrices: Record<string, number>;
  idempotencyKey: string;
  stage: SalesStage;
  lotIds: string[];
  buyer: SalesBuyerDraft;
  exhibitorId: string | null;
  paymentMethod: SalesPaymentMethod;
  fees: SalesFeesDraft;
  installments: SalesInstallment[];
  expectedTotal: number;
}

export function feesTotalCents(fees: SalesFeesDraft): number {
  return fees.adminCents + fees.ppciCents + fees.cleaningCents;
}
