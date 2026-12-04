import { COMMERCIAL_MAP_SEGMENTS, buildCommercialMapSegmentIndex, type CommercialMapSegmentId } from '../data/commercialMapSegments';
import type { CommercialLot, CommercialMapData, CommercialStatus, MapEntity } from '../types';
import type { LotPricingStage } from '../utils/lotPricing2028';
import { COMMERCIAL_PAVILION_DEFINITIONS, type CommercialPavilionPublicIdentifier } from '../utils/commercialPavilions';
import { classifyDashboardLot } from './commercialDashboardClassification';
import type {
  CommercialDashboardSnapshot,
  CommercialSegmentDashboardSnapshot,
  DashboardAggregate,
  DashboardLotRecord,
  DashboardStatusBreakdown,
  DashboardStatusSummary,
} from './commercialDashboardTypes';

const COMMERCIAL_STATUSES: readonly CommercialStatus[] = [
  'SOLD', 'SALE_OPEN', 'AVAILABLE', 'RESERVED', 'IN_NEGOTIATION', 'BLOCKED',
];
const ALL_STATUSES: readonly CommercialStatus[] = [...COMMERCIAL_STATUSES, 'UNAVAILABLE', 'CEDED'];
/** commercial_lots.official_area_sqm is numeric(14,4). */
const AREA_UNITS_PER_SQM = 10_000;

interface MutableStatusSummary {
  lotCount: number;
  areaLotCount: number;
  areaUnits: number;
  valueCents: number;
  areaPendingCount: number;
  pricePendingCount: number;
  pricedLotCount: number;
}

interface MutableAggregate {
  records: DashboardLotRecord[];
  byStatus: Record<CommercialStatus, MutableStatusSummary>;
}

function validCommercialAmount(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) && value >= 0
    ? Math.round((value + Number.EPSILON) * 100) / 100
    : null;
}

function validOfficialArea(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) && value > 0 ? value : null;
}

function tracksOfficialArea(lot: CommercialLot): boolean {
  return lot.commercialUnit !== 'FOOD_POINT' && lot.commercialUnit !== 'FIXED_PACKAGE';
}

function componentSaleStatus(lot: CommercialLot): 'SOLD' | 'SALE_OPEN' | null {
  if (lot.commercialPackageRole !== 'COMPONENT' || lot.archivedAt != null) return null;
  const status = lot.commercialPackageRecordedStatus ?? lot.status;
  return status === 'SOLD' || status === 'SALE_OPEN' ? status : null;
}

/**
 * One amount per lot: persisted sale for open/confirmed sales, otherwise the
 * selected official stage total (already including overrides). Never receipts.
 */
export function resolveDashboardLotValue(lot: CommercialLot, stage: LotPricingStage = 'RENOVACAO'): number | null {
  if (lot.status === 'UNAVAILABLE' || lot.status === 'CEDED') return null;
  if (lot.status === 'SALE_OPEN' || lot.status === 'SOLD') {
    const status = lot.status === 'SALE_OPEN' ? 'OPEN' : 'CONFIRMED';
    const sales = lot.sales?.filter((sale) => sale.status === status && sale.lotId === lot.id) ?? [];
    // Ambiguous or RLS-hidden records stay pending; do not substitute table prices.
    return sales.length === 1 ? validCommercialAmount(sales[0].pixNetAmount ?? sales[0].negotiatedValue) : null;
  }
  const pricing = lot.officialPricing2028;
  if (!pricing || pricing.lotId !== lot.id || pricing.entityId !== lot.entityId || pricing.resolutionStatus === 'EXCLUIDO') return null;
  return validCommercialAmount(stage === 'RENOVACAO' ? pricing.renovacaoTotal : pricing.segundaTotal);
}

function makeMutableStatusSummary(): MutableStatusSummary {
  return { lotCount: 0, areaLotCount: 0, areaUnits: 0, valueCents: 0, areaPendingCount: 0, pricePendingCount: 0, pricedLotCount: 0 };
}

function makeAccumulator(): MutableAggregate {
  return {
    records: [],
    byStatus: {
      SOLD: makeMutableStatusSummary(),
      SALE_OPEN: makeMutableStatusSummary(),
      AVAILABLE: makeMutableStatusSummary(),
      RESERVED: makeMutableStatusSummary(),
      IN_NEGOTIATION: makeMutableStatusSummary(),
      BLOCKED: makeMutableStatusSummary(),
      UNAVAILABLE: makeMutableStatusSummary(),
      CEDED: makeMutableStatusSummary(),
    },
  };
}

function addRecord(accumulator: MutableAggregate, record: DashboardLotRecord): void {
  accumulator.records.push(record);
  const bucket = accumulator.byStatus[record.lot.status];
  bucket.lotCount += 1;
  if (tracksOfficialArea(record.lot)) {
    bucket.areaLotCount += 1;
    if (record.officialAreaSqm === null) bucket.areaPendingCount += 1;
    else bucket.areaUnits += Math.round(record.officialAreaSqm * AREA_UNITS_PER_SQM);
  }
  if (record.value === null) bucket.pricePendingCount += 1;
  else {
    bucket.pricedLotCount += 1;
    bucket.valueCents += Math.round(record.value * 100);
  }
}

function finishAccumulator(accumulator: MutableAggregate): DashboardAggregate {
  const buckets = accumulator.byStatus;
  const commercialLots = COMMERCIAL_STATUSES.reduce((sum, status) => sum + buckets[status].lotCount, 0);
  const commercialAreaLots = COMMERCIAL_STATUSES.reduce((sum, status) => sum + buckets[status].areaLotCount, 0);
  const totalAreaUnits = COMMERCIAL_STATUSES.reduce((sum, status) => sum + buckets[status].areaUnits, 0);
  const totalAreaSqm = totalAreaUnits / AREA_UNITS_PER_SQM;
  const lotsWithoutOfficialArea = COMMERCIAL_STATUSES.reduce((sum, status) => sum + buckets[status].areaPendingCount, 0);
  const lotsWithoutPrice = COMMERCIAL_STATUSES.reduce((sum, status) => sum + buckets[status].pricePendingCount, 0);
  const knownValueCents = COMMERCIAL_STATUSES.reduce((sum, status) => sum + buckets[status].valueCents, 0);
  const knownValueLots = COMMERCIAL_STATUSES.reduce((sum, status) => sum + buckets[status].pricedLotCount, 0);

  const byStatus = {} as Record<CommercialStatus, DashboardStatusSummary>;
  for (const status of ALL_STATUSES) {
    const bucket = buckets[status];
    const participates = COMMERCIAL_STATUSES.includes(status);
    byStatus[status] = Object.freeze({
      lotCount: bucket.lotCount,
      areaLotCount: bucket.areaLotCount,
      areaSqm: bucket.areaUnits / AREA_UNITS_PER_SQM,
      value: bucket.valueCents / 100,
      areaPendingCount: bucket.areaPendingCount,
      pricePendingCount: bucket.pricePendingCount,
      pricedLotCount: bucket.pricedLotCount,
      areaPercentage: participates && totalAreaUnits > 0 ? (bucket.areaUnits / totalAreaUnits) * 100 : 0,
      lotPercentage: participates && commercialLots > 0 ? (bucket.lotCount / commercialLots) * 100 : 0,
    });
  }
  const statusSummary = Object.freeze(byStatus) as DashboardStatusBreakdown;
  return Object.freeze({
    records: Object.freeze(accumulator.records),
    byStatus: statusSummary,
    totalLots: accumulator.records.length,
    commercialLots,
    commercialAreaLots,
    commercialFoodPoints: commercialLots - commercialAreaLots,
    soldLots: buckets.SOLD.lotCount,
    saleOpenLots: buckets.SALE_OPEN.lotCount,
    availableLots: buckets.AVAILABLE.lotCount,
    reservedLots: buckets.RESERVED.lotCount,
    negotiationLots: buckets.IN_NEGOTIATION.lotCount,
    blockedLots: buckets.BLOCKED.lotCount,
    unavailableLots: buckets.UNAVAILABLE.lotCount,
    totalAreaSqm,
    soldAreaSqm: statusSummary.SOLD.areaSqm,
    saleOpenAreaSqm: statusSummary.SALE_OPEN.areaSqm,
    availableAreaSqm: statusSummary.AVAILABLE.areaSqm,
    reservedAreaSqm: statusSummary.RESERVED.areaSqm,
    negotiationAreaSqm: statusSummary.IN_NEGOTIATION.areaSqm,
    blockedAreaSqm: statusSummary.BLOCKED.areaSqm,
    unavailableAreaSqm: statusSummary.UNAVAILABLE.areaSqm,
    soldAreaPercentage: statusSummary.SOLD.areaPercentage,
    soldLotPercentage: statusSummary.SOLD.lotPercentage,
    soldValue: statusSummary.SOLD.value,
    saleOpenValue: statusSummary.SALE_OPEN.value,
    availableValue: statusSummary.AVAILABLE.value,
    reservedValue: statusSummary.RESERVED.value,
    negotiationValue: statusSummary.IN_NEGOTIATION.value,
    blockedValue: statusSummary.BLOCKED.value,
    totalKnownValue: knownValueCents / 100,
    knownValueLots,
    soldValuePercentage: knownValueCents > 0 ? (buckets.SOLD.valueCents / knownValueCents) * 100 : null,
    pendingValue: (buckets.AVAILABLE.valueCents + buckets.RESERVED.valueCents + buckets.IN_NEGOTIATION.valueCents + buckets.SALE_OPEN.valueCents) / 100,
    lotsWithoutOfficialArea,
    lotsWithoutPrice,
  });
}

export function aggregateDashboardRecords(records: readonly DashboardLotRecord[]): DashboardAggregate {
  const accumulator = makeAccumulator();
  for (const record of records) addRecord(accumulator, record);
  return finishAccumulator(accumulator);
}

/**
 * Builds one spatial and financial snapshot from the map query's in-memory data.
 * Segment membership is resolved once with the map's canonical index; each lot
 * contributes once to the overview and at most once to a segment.
 */
export function buildCommercialDashboardSnapshot(
  data: Pick<CommercialMapData, 'entities' | 'lots'>,
  pricingStage: LotPricingStage = 'RENOVACAO',
): CommercialDashboardSnapshot {
  const entityById = new Map(data.entities.map((entity) => [entity.id, entity]));
  const segmentIndex = buildCommercialMapSegmentIndex(data.entities, data.lots);
  const overall = makeAccumulator();
  const external = makeAccumulator();
  const internal = makeAccumulator();
  const unclassified = makeAccumulator();
  const pavilionDefinitions = Object.values(COMMERCIAL_PAVILION_DEFINITIONS).sort((a, b) => a.pavilionNumber - b.pavilionNumber);
  const pavilionAccumulators = new Map(pavilionDefinitions.map((definition) => [definition.publicIdentifier, makeAccumulator()]));
  const segmentAccumulators = new Map<CommercialMapSegmentId, MutableAggregate>(
    COMMERCIAL_MAP_SEGMENTS.map((segment) => [segment.id, makeAccumulator()]),
  );
  const foodStructures = new Map<string, { structure: MapEntity; aggregate: MutableAggregate }>();
  // Keep the prior sale visible until reconciliation closes the component
  // sales. The package and the predecessor never contribute to one snapshot.
  const predecessorPackageIds = new Set(data.lots.flatMap((lot) =>
    lot.commercialPackagePrincipalLotId && componentSaleStatus(lot)
      && !entityById.get(lot.entityId)?.isArchived ? [lot.commercialPackagePrincipalLotId] : []));
  let orphanLots = 0;
  const seenLotIds = new Set<string>();

  for (const sourceLot of data.lots) {
    const entity = entityById.get(sourceLot.entityId);
    if (sourceLot.archivedAt != null || entity?.isArchived || seenLotIds.has(sourceLot.id)) continue;
    seenLotIds.add(sourceLot.id);
    if (!entity) { orphanLots += 1; continue; }
    const historicalStatus = componentSaleStatus(sourceLot);
    if ((sourceLot.commercialPackageRole === 'COMPONENT' && !historicalStatus)
      || predecessorPackageIds.has(sourceLot.id)) continue;
    const lot = historicalStatus && historicalStatus !== sourceLot.status
      ? { ...sourceLot, status: historicalStatus } : sourceLot;

    const segmentId = segmentIndex.get(entity.id)?.id ?? null;
    const record: DashboardLotRecord = Object.freeze({
      lot,
      entity,
      segmentId,
      value: resolveDashboardLotValue(lot, pricingStage),
      officialAreaSqm: tracksOfficialArea(lot) ? validOfficialArea(lot.officialAreaSqm) : null,
      ...classifyDashboardLot(entity, lot, entityById, segmentId),
    });
    addRecord(overall, record);
    if (record.category === 'internal' && record.pavilion) {
      addRecord(internal, record);
      addRecord(pavilionAccumulators.get(record.pavilion.publicIdentifier.trim().toUpperCase() as CommercialPavilionPublicIdentifier)!, record);
    } else if (record.category === 'food' && record.foodStructure) {
      const structure = record.foodStructure;
      if (!foodStructures.has(structure.id)) foodStructures.set(structure.id, { structure, aggregate: makeAccumulator() });
      addRecord(foodStructures.get(structure.id)!.aggregate, record);
      addRecord(segmentAccumulators.get('gastronomia')!, record);
    } else if (record.category === 'external' && segmentId) {
      addRecord(external, record);
      addRecord(segmentAccumulators.get(segmentId)!, record);
    } else addRecord(unclassified, record);
  }

  const segments = COMMERCIAL_MAP_SEGMENTS.filter((segment) => segment.id !== 'gastronomia' || segmentAccumulators.get(segment.id)!.records.length)
    .map((segment): CommercialSegmentDashboardSnapshot => Object.freeze({
    ...finishAccumulator(segmentAccumulators.get(segment.id)!),
    segment,
    segmentId: segment.id,
  }));
  return Object.freeze({
    overall: finishAccumulator(overall),
    external: finishAccumulator(external),
    internal: finishAccumulator(internal),
    unclassified: finishAccumulator(unclassified),
    pavilions: Object.freeze(pavilionDefinitions.map((definition) => Object.freeze({
      ...finishAccumulator(pavilionAccumulators.get(definition.publicIdentifier)!),
      definition,
      entity: data.entities.find((entity) => !entity.isArchived && entity.publicIdentifier.trim().toUpperCase() === definition.publicIdentifier) ?? null,
    }))),
    orphanLots,
    segments: Object.freeze(segments),
    gastronomyStructures: Object.freeze([...foodStructures.values()]
      .sort((a, b) => a.structure.publicIdentifier.localeCompare(b.structure.publicIdentifier))
      .map(({ structure, aggregate }) => Object.freeze({ ...finishAccumulator(aggregate), structure }))),
    unclassifiedLots: unclassified.records.length,
  });
}
