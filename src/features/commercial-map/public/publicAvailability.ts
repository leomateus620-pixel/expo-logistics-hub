import { PUBLIC_AVAILABILITY_LABEL, type PublicLot, type PublicLotAvailability } from './publicMapTypes';
import { PACKAGE_RECONCILIATION_LABEL } from '../utils/commercialPackage';

/** Presentation compatibility with old RPC deployments; internal sale state is untouched. */
export function publicAvailability(value: PublicLotAvailability, cession?: PublicLot['cession']): 'AVAILABLE' | 'SOLD' | 'UNAVAILABLE' | 'CEDED' {
  if (cession) return 'CEDED';
  if (value === 'AVAILABLE') return 'AVAILABLE';
  if (value === 'SOLD' || value === 'SALE_OPEN') return 'SOLD';
  return 'UNAVAILABLE';
}

export function publicAvailabilityLabel(lot: PublicLot): string {
  if (lot.cession) return lot.cession.marker === 'FENASOJA' ? 'Uso Fenasoja' : 'Cedido';
  if (lot.packageReconciliationPending) return PACKAGE_RECONCILIATION_LABEL;
  if (lot.packageRole && lot.availability === 'SALE_OPEN') return 'Venda em aberto';
  return PUBLIC_AVAILABILITY_LABEL[lot.availability];
}

export function publicSecondStageOffer(lot: PublicLot) {
  const pricing = lot.pricing;
  if (lot.availability !== 'AVAILABLE' || lot.cession || lot.packageRole ||
    pricing?.resolutionStatus !== 'OK' || typeof pricing.segundaTotal !== 'number' ||
    !Number.isFinite(pricing.segundaTotal) || pricing.segundaTotal <= 0) return null;
  const rate = pricing.segundaPricePerSqm;
  return {
    total: pricing.segundaTotal,
    perSqm: typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null,
  };
}
