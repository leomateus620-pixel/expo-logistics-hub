import type { CommercialLot, CommercialStatus } from '../types';
import type { PublicLot } from './publicMapTypes';

const AVAILABILITY_TO_STATUS: Record<PublicLot['availability'], CommercialStatus> = {
  AVAILABLE: 'AVAILABLE',
  RESERVED: 'BLOCKED',
  SALE_OPEN: 'SOLD',
  SOLD: 'SOLD',
  UNAVAILABLE: 'BLOCKED',
};

/** The scene receives status and geometry identifiers. Approved buyer identity belongs to the detail panel. */
export function toCanvasLot(lot: PublicLot): CommercialLot {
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
    publicSaleConfirmed: lot.availability === 'SOLD' && !lot.cession,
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
    currentBuyer: null,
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
