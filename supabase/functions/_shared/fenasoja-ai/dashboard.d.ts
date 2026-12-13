/** Only fields actually consumed by the two pure selectors in the generated edge bundle. */
type Status =
  | 'AVAILABLE'
  | 'IN_NEGOTIATION'
  | 'RESERVED'
  | 'BLOCKED'
  | 'SOLD'
  | 'SALE_OPEN'
  | 'CEDED'
  | 'UNAVAILABLE';
interface Sale {
  lotId: string;
  status: string;
  pixNetAmount?: number | null;
  negotiatedValue?: number | null;
}
interface Pricing {
  lotId: string;
  entityId: string;
  resolutionStatus: string;
  renovacaoTotal: number | null;
  segundaTotal: number | null;
}
interface Lot {
  id: string;
  entityId: string;
  status: Status;
  commercialUnit: string;
  sales?: Sale[];
  officialPricing2028?: Pricing | null;
}
export function resolveDashboardLotValue(lot: Lot, stage?: 'RENOVACAO' | 'SEGUNDA'): number | null;
export function aggregateDashboardRecords(
  records: readonly { lot: Lot; value: number | null; officialAreaSqm: number | null }[],
): {
  commercialLots: number;
  commercialAreaLots: number;
  lotsWithoutOfficialArea: number;
  totalAreaSqm: number;
  soldAreaSqm: number;
  soldLots: number;
  saleOpenLots: number;
  blockedLots: number;
  availableLots: number;
  lotsWithoutPrice: number;
  soldValue: number;
  totalKnownValue: number;
  byStatus: Record<Status, { pricePendingCount: number; lotCount: number }>;
};
