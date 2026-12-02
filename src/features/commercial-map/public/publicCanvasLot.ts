import type { CommercialLot, CommercialStatus } from '../types';
import type { PublicLot } from './publicMapTypes';

const AVAILABILITY_TO_STATUS: Record<PublicLot['availability'], CommercialStatus> = {
  AVAILABLE: 'AVAILABLE',
  RESERVED: 'BLOCKED',
  SALE_OPEN: 'SOLD',
  SOLD: 'SOLD',
  UNAVAILABLE: 'BLOCKED',
};

/**
 * Converte o lote público no formato que o canvas já conhece, sem inventar
 * dados internos: somente o comprador de lote vendido é publicável.
 */
export function toCanvasLot(lot: PublicLot, includeBuyerName = true): CommercialLot {
  return {
    id: lot.id,
    entityId: lot.entityId,
    publicIdentifier: lot.publicIdentifier,
    block: lot.block ?? null,
    lotNumber: lot.lotNumber ?? null,
    levelLabel: lot.levelLabel ?? null,
    displayName: lot.displayName,
    description: null,
    cession: lot.cession ? {
      marker: lot.cession.marker,
      beneficiary: lot.cession.beneficiary ?? '',
      purpose: lot.cession.purpose ?? '',
    } : null,
    status: lot.cession ? 'CEDED' : AVAILABILITY_TO_STATUS[lot.availability],
    commercialUnit: lot.commercialUnit,
    commercialPackageRole: lot.packageRole,
    commercialPackagePrincipalLotId: lot.packagePrincipalLotId,
    commercialPackageReconciliationPending: lot.packageReconciliationPending,
    officialAreaSqm: lot.officialAreaSqm ?? null,
    calculatedAreaSqm: null,
    areaValidationStatus: 'UNVALIDATED',
    frontageMeters: null,
    depthMeters: null,
    pricingMode: 'PRICE_PER_SQUARE_METER',
    basePrice: null,
    pricePerSqm: null,
    askingPrice: null,
    minimumPrice: null,
    infrastructure: lot.infrastructure ?? [],
    hasElectricity: lot.hasElectricity === true,
    hasWater: lot.hasWater === true,
    hasInternet: lot.hasInternet === true,
    isCorner: lot.isCorner === true,
    isCovered: lot.isCovered === true,
    accessibilityNotes: null,
    commercialNotes: null,
    internalNotes: null,
    currentBuyer: !lot.packageRole && includeBuyerName && lot.availability === 'SOLD' ? lot.buyerName?.trim() || null : null,
    reservationExpiresAt: null,
    saleDate: null,
    salespersonName: null,
    activeContractNumber: null,
    archivedAt: null,
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
  };
}
