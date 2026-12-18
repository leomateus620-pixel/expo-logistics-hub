import type { MunicipalityOriginSummary, OriginsConnectionMethod } from './types';

const CNPJ_WEIGHTS_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const CNPJ_WEIGHTS_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

/**
 * Normalizes and validates a complete 14-digit Brazilian CNPJ without dropping leading zeros.
 * Returns the 14-digit string when valid, or null otherwise.
 */
export function normalizeAndValidateCnpj(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 14) return null;
  if (/^(\d)\1{13}$/.test(digits)) return null;

  let sum1 = 0;
  for (let i = 0; i < 12; i++) sum1 += Number(digits[i]) * CNPJ_WEIGHTS_1[i];
  const rem1 = sum1 % 11;
  const d1 = rem1 < 2 ? 0 : 11 - rem1;
  if (Number(digits[12]) !== d1) return null;

  let sum2 = 0;
  for (let i = 0; i < 13; i++) sum2 += Number(digits[i]) * CNPJ_WEIGHTS_2[i];
  const rem2 = sum2 % 11;
  const d2 = rem2 < 2 ? 0 : 11 - rem2;
  if (Number(digits[13]) !== d2) return null;

  return digits;
}

export function isCpfDocument(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const digits = raw.replace(/\D/g, '');
  return digits.length === 11 && !/^(\d)\1{10}$/.test(digits);
}

export function formatCnpj(cnpj14OrRaw: string | null | undefined): string {
  if (!cnpj14OrRaw) return '—';
  const digits = cnpj14OrRaw.replace(/\D/g, '');
  if (digits.length !== 14) return cnpj14OrRaw;
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
}

/** Pure commercial item record used for audit/reconciliation verification. */
export interface CommercialSaleOriginSourceItem {
  orderId: string;
  orderStatus: 'CONFIRMED' | 'REVERTED';
  orderRevertedAt: string | null;
  itemContractState: 'PENDING_SIGNATURE' | 'SIGNED' | 'CANCELLED' | 'LEGACY_UNVERIFIED';
  itemCancelledAt: string | null;
  saleStatus: 'OPEN' | 'CONFIRMED' | 'REVERTED';
  saleRevertedAt: string | null;
  lotId: string;
  lotArchivedAt: string | null;
  lotCessionId: string | null;
  contractedDocument: string | null;
  currentExhibitorDocument?: string | null;
  buyerName: string;
  buyerTradeName?: string | null;
}

export interface CnpjOriginLookupRecord {
  cnpj14: string;
  resolutionStatus: 'CONFIRMED' | 'PENDING_CONFIRMATION' | 'RFB_MAPPING_DIVERGENCE' | 'MISSING_ADDRESS';
  ibgeCode: string | null;
  municipalityName: string | null;
  uf: string | null;
  razaoSocial?: string | null;
  nomeFantasia?: string | null;
}

export interface ConsolidatedOriginResult {
  confirmedCnpjOrders: number;
  confirmedCpfOrders: number;
  confirmedInvalidDocOrders: number;
  confirmedDistinctCnpjs: number;
  locatedDistinctCnpjs: number;
  unconfirmedMunicipalityCnpjs: number;
  divergentExhibitorDocOrders: number;
  confirmedCnpjLots: number;
  byIbgeCode: Map<string, {
    ibgeCode: string;
    name: string;
    uf: string;
    cnpjs: Set<string>;
    orders: Set<string>;
    lots: Set<string>;
  }>;
  pendingMunicipalityCnpjs: Set<string>;
}

/**
 * Mirrors the server SQL consolidation rules for deterministic verification and reconciliation tests:
 * - Includes ONLY items where order is CONFIRMED & non-reverted, item is SIGNED & non-cancelled,
 *   sale is CONFIRMED & non-reverted, lot is non-archived & non-ceded.
 * - Preserves the contracted CNPJ (flags divergence against current exhibitor doc without replacing it).
 * - Counts distinct 14-digit CNPJs (same establishment with multiple orders/lots counts once; matriz != filial).
 * - Groups strictly by 7-digit canonical IBGE code (homonymous cities in different UFs never collide).
 * - Never invents a map pin for unconfirmed/missing addresses.
 */
export function consolidateConfirmedOriginItems(
  items: readonly CommercialSaleOriginSourceItem[],
  originLookup: ReadonlyMap<string, CnpjOriginLookupRecord>,
): ConsolidatedOriginResult {
  const cnpjOrders = new Set<string>();
  const cpfOrders = new Set<string>();
  const invalidDocOrders = new Set<string>();
  const allCnpjs = new Set<string>();
  const locatedCnpjs = new Set<string>();
  const pendingMunicipalityCnpjs = new Set<string>();
  const divergentOrders = new Set<string>();
  const cnpjLots = new Set<string>();
  const byIbgeCode = new Map<string, {
    ibgeCode: string;
    name: string;
    uf: string;
    cnpjs: Set<string>;
    orders: Set<string>;
    lots: Set<string>;
  }>();

  for (const item of items) {
    const eligible =
      item.orderStatus === 'CONFIRMED' &&
      !item.orderRevertedAt &&
      item.itemContractState === 'SIGNED' &&
      !item.itemCancelledAt &&
      item.saleStatus === 'CONFIRMED' &&
      !item.saleRevertedAt &&
      !item.lotArchivedAt &&
      !item.lotCessionId;
    if (!eligible) continue;

    const cnpj14 = normalizeAndValidateCnpj(item.contractedDocument);
    if (!cnpj14) {
      if (isCpfDocument(item.contractedDocument)) cpfOrders.add(item.orderId);
      else invalidDocOrders.add(item.orderId);
      continue;
    }

    cnpjOrders.add(item.orderId);
    allCnpjs.add(cnpj14);
    cnpjLots.add(item.lotId);

    const exhibitorDigits = item.currentExhibitorDocument?.replace(/\D/g, '') || null;
    if (exhibitorDigits && exhibitorDigits !== cnpj14) {
      divergentOrders.add(item.orderId);
    }

    const origin = originLookup.get(cnpj14);
    if (!origin || origin.resolutionStatus !== 'CONFIRMED' || !origin.ibgeCode || !origin.municipalityName || !origin.uf) {
      pendingMunicipalityCnpjs.add(cnpj14);
      continue;
    }

    locatedCnpjs.add(cnpj14);
    let bucket = byIbgeCode.get(origin.ibgeCode);
    if (!bucket) {
      bucket = {
        ibgeCode: origin.ibgeCode,
        name: origin.municipalityName,
        uf: origin.uf,
        cnpjs: new Set(),
        orders: new Set(),
        lots: new Set(),
      };
      byIbgeCode.set(origin.ibgeCode, bucket);
    }
    bucket.cnpjs.add(cnpj14);
    bucket.orders.add(item.orderId);
    bucket.lots.add(item.lotId);
  }

  return {
    confirmedCnpjOrders: cnpjOrders.size,
    confirmedCpfOrders: cpfOrders.size,
    confirmedInvalidDocOrders: invalidDocOrders.size,
    confirmedDistinctCnpjs: allCnpjs.size,
    locatedDistinctCnpjs: locatedCnpjs.size,
    unconfirmedMunicipalityCnpjs: pendingMunicipalityCnpjs.size,
    divergentExhibitorDocOrders: divergentOrders.size,
    confirmedCnpjLots: cnpjLots.size,
    byIbgeCode,
    pendingMunicipalityCnpjs,
  };
}

export interface OriginsKpiMetrics {
  municipalityCount: number;
  stateCount: number;
  cnpjCount: number;
  orderCount: number;
  lotCount: number;
  santaRosaCnpjCount: number;
  otherCitiesCnpjCount: number;
  otherCitiesCount: number;
  maxDistance: {
    km: number;
    municipalityName: string;
    uf: string;
    ibgeCode: string;
    method: OriginsConnectionMethod;
    methodLabel: string;
    durationSeconds: number | null;
  } | null;
}

/**
 * Computes all 4 KPIs strictly from the active slice (filtered or global).
 * Switching method ('geodesic' vs 'road') recalculates the maximum and can switch origin city.
 */
export function computeOriginsKpis(
  municipalities: readonly MunicipalityOriginSummary[],
  method: OriginsConnectionMethod,
): OriginsKpiMetrics {
  const states = new Set<string>();
  let cnpjCount = 0;
  let orderCount = 0;
  let lotCount = 0;
  let santaRosaCnpjCount = 0;
  let otherCitiesCnpjCount = 0;
  let otherCitiesCount = 0;
  let maxDistance: OriginsKpiMetrics['maxDistance'] = null;

  for (const m of municipalities) {
    states.add(m.uf);
    cnpjCount += m.cnpjCount;
    orderCount += m.orderCount;
    lotCount += m.lotCount;
    if (m.isHeadquarters) {
      santaRosaCnpjCount += m.cnpjCount;
    } else {
      otherCitiesCnpjCount += m.cnpjCount;
      otherCitiesCount += 1;
      const dist = method === 'road' ? m.roadDistanceKm : m.geodesicDistanceKm;
      if (dist !== null && Number.isFinite(dist) && dist > 0) {
        if (!maxDistance || dist > maxDistance.km) {
          maxDistance = {
            km: dist,
            municipalityName: m.name,
            uf: m.uf,
            ibgeCode: m.ibgeCode,
            method,
            methodLabel: method === 'road' ? 'Rota rodoviária' : 'Linha reta geodésica',
            durationSeconds: method === 'road' ? m.roadDurationSeconds : null,
          };
        }
      }
    }
  }

  return {
    municipalityCount: municipalities.length,
    stateCount: states.size,
    cnpjCount,
    orderCount,
    lotCount,
    santaRosaCnpjCount,
    otherCitiesCnpjCount,
    otherCitiesCount,
    maxDistance,
  };
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
