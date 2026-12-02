import { withDashboardValue } from './helpers/dashboardFinancialFixture';
import { describe, expect, it } from 'vitest';
import { buildCommercialDashboardSnapshot, resolveDashboardLotValue } from '../features/commercial-map/dashboard/commercialDashboardAnalytics';
import { commercialSalesProgress } from '../features/commercial-map/dashboard/commercialSalesProgressMetrics';
import {
  formatDashboardArea,
  formatDashboardAreaWithCoverage,
  formatDashboardCurrency,
  formatDashboardInteger,
  formatDashboardPercentage,
} from '../features/commercial-map/dashboard/commercialDashboardFormatters';
import type { CommercialMapSegmentId } from '../features/commercial-map/data/commercialMapSegments';
import type { CommercialLot, MapEntity } from '../features/commercial-map/types';
import { applyPackageComponentStatus } from '../features/commercial-map/utils/commercialPackage';

function entity(id: string, segmentId: CommercialMapSegmentId | null = null, overrides: Partial<MapEntity> = {}): MapEntity {
  return {
    id,
    projectId: 'test-project',
    layerId: 'commercial',
    parentEntityId: null,
    segmentId,
    segmentSource: segmentId ? 'database' : undefined,
    publicIdentifier: `UNIT-${id}`,
    name: `Unidade ${id}`,
    description: null,
    classification: 'SELLABLE_LOT',
    verificationStatus: 'VERIFIED',
    isSellable: true,
    isArchived: false,
    geometry: {
      id: `geometry-${id}`,
      type: 'Polygon',
      coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]],
      elevation: 0,
      extrusionHeight: 0,
      rotation: 0,
      geometryVersion: 1,
      calibrationVersion: null,
    },
    metadata: {},
    ...overrides,
  };
}

function lot(id: string, entityId: string, overrides: Partial<CommercialLot> = {}): CommercialLot {
  const source: CommercialLot = {
    id,
    entityId,
    publicIdentifier: `UNIT-${id}`,
    block: null,
    lotNumber: null,
    levelLabel: null,
    displayName: `Lote ${id}`,
    description: null,
    status: 'AVAILABLE',
    officialAreaSqm: 10,
    calculatedAreaSqm: null,
    areaValidationStatus: 'VALIDATED',
    frontageMeters: null,
    depthMeters: null,
    pricingMode: 'FIXED_TOTAL',
    basePrice: null,
    pricePerSqm: null,
    askingPrice: 1_000,
    minimumPrice: null,
    infrastructure: [],
    hasElectricity: false,
    hasWater: false,
    hasInternet: false,
    isCorner: false,
    isCovered: false,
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
    ...overrides,
  };
  return withDashboardValue(source, source.askingPrice);
}

describe('Commercial Dashboard analytics', () => {
  it('removes only explicitly ceded lots from both stage denominators', () => {
    const lots = [
      lot('assigned', 'v1', { status: 'CEDED', askingPrice: 9500 }),
      lot('free', 'r1', { status: 'AVAILABLE', askingPrice: 0 }),
      lot('neighbor', 'v6', { status: 'AVAILABLE', askingPrice: 1200 }),
    ];
    const entities = lots.map(item => entity(item.entityId, 'exporural'));
    for (const stage of ['RENOVACAO', 'SEGUNDA_ETAPA'] as const) {
      expect(resolveDashboardLotValue(lots[0], stage)).toBeNull();
      const { overall } = buildCommercialDashboardSnapshot({ lots, entities }, stage);
      expect(overall).toMatchObject({ commercialLots: 2, availableLots: 2, commercialAreaLots: 2, soldLots: 0 });
    }
  });

  it('moves Stallonne from the predecessor to one Gastronomia sale and updates the common progress denominator', () => {
    const park = entity('park', null, { classification: 'ATTRACTION', isSellable: false });
    const balloon = entity('balloon', null, { classification: 'FOOD_AREA', isSellable: false });
    const principal = lot('park-sale', 'park-sale', {
      commercialUnit: 'FIXED_PACKAGE', commercialPackageRole: 'PRINCIPAL', commercialPackageAnchorEntityId: park.id,
      status: 'BLOCKED', askingPrice: 252_280,
    });
    const components = [19_040, 22_560, 10_680].map((price, index) => lot(`park-food-${index}`, `park-food-${index}`, {
      commercialUnit: 'FOOD_POINT', commercialPackageRole: 'COMPONENT', commercialPackagePrincipalLotId: principal.id,
      status: 'SOLD', askingPrice: price,
    }));
    const independent = lot('balloon-food', 'balloon-food', { commercialUnit: 'FOOD_POINT', askingPrice: 2_815 });
    const entities = [park, balloon,
      entity(principal.entityId, 'gastronomia', { parentEntityId: park.id }),
      ...components.map((component) => entity(component.entityId, 'gastronomia', { classification: 'FOOD_POINT', parentEntityId: park.id })),
      entity(independent.entityId, 'gastronomia', { classification: 'FOOD_POINT', parentEntityId: balloon.id })];

    const before = buildCommercialDashboardSnapshot({ entities, lots: applyPackageComponentStatus([principal, ...components, independent]) });
    expect(before.overall).toMatchObject({ commercialLots: 4, soldLots: 3, soldValue: 52_280, totalKnownValue: 55_095 });

    const withdrawn = components.map((component): CommercialLot => ({
      ...component, status: 'BLOCKED', sales: component.sales?.map((sale) => ({ ...sale, status: 'REVERTED' })),
    }));
    const packageOpened = withDashboardValue({ ...principal, status: 'SALE_OPEN' }, 252_280);
    const pending = buildCommercialDashboardSnapshot({ entities, lots: applyPackageComponentStatus([packageOpened, ...withdrawn, independent]) });
    expect(pending.overall).toMatchObject({ commercialLots: 2, saleOpenLots: 1, soldLots: 0, soldValue: 0, saleOpenValue: 252_280 });

    const packageSigned = withDashboardValue({ ...principal, status: 'SOLD' }, 252_280);
    const after = buildCommercialDashboardSnapshot({ entities, lots: applyPackageComponentStatus([packageSigned, ...withdrawn, independent]) });
    const gastronomy = after.segments.find((segment) => segment.segmentId === 'gastronomia');
    expect(after.overall).toMatchObject({ commercialLots: 2, commercialAreaLots: 0, soldLots: 1, soldValue: 252_280, totalKnownValue: 255_095 });
    expect(gastronomy).toMatchObject({ commercialLots: 2, soldLots: 1, soldValue: 252_280, availableValue: 2_815 });
    expect(after.gastronomyStructures.find(({ structure }) => structure.id === park.id)?.records.map(({ lot: record }) => record.id)).toEqual([principal.id]);
    expect(commercialSalesProgress(after.overall).confirmed).toBeCloseTo(252_280 / 255_095 * 100);
  });

  it('reads persisted checkout/individual open amounts before signature and retains them on confirmation', () => {
    const source = withDashboardValue(lot('workflow', 'workflow', { status: 'SALE_OPEN', askingPrice: 99_999 }), 845.75, 2000);
    source.sales = [
      { id: 'old-sale', lotId: source.id, status: 'REVERTED', negotiatedValue: 6000 },
      { id: 'open-sale', lotId: source.id, status: 'OPEN', negotiatedValue: 845.75 },
    ];
    const entities = [entity(source.entityId, 'exporural')];
    const snapshot = buildCommercialDashboardSnapshot({ entities, lots: [source, source] });
    expect(snapshot.overall).toMatchObject({ saleOpenLots: 1, saleOpenValue: 845.75, totalKnownValue: 845.75, knownValueLots: 1 });
    expect(buildCommercialDashboardSnapshot({ entities, lots: [source] }, 'SEGUNDA_ETAPA').overall.saleOpenValue).toBe(845.75);
    const confirmed: CommercialLot = { ...source, status: 'SOLD', sales: source.sales.map((sale) => sale.status === 'OPEN' ? { ...sale, status: 'CONFIRMED' } : sale) };
    const after = buildCommercialDashboardSnapshot({ entities, lots: [confirmed] });
    expect(after.overall).toMatchObject({ saleOpenLots: 0, saleOpenValue: 0, soldLots: 1, soldValue: 845.75, totalKnownValue: 845.75 });
    const cancelled: CommercialLot = { ...source, status: 'AVAILABLE', sales: source.sales.map((sale) => ({ ...sale, status: 'REVERTED' })) };
    expect(buildCommercialDashboardSnapshot({ entities, lots: [cancelled] }, 'SEGUNDA_ETAPA').overall).toMatchObject({ saleOpenLots: 0, soldLots: 0, totalKnownValue: 2000 });
  });

  it('does not estimate missing, hidden or ambiguous sales from cadastral prices', () => {
    const source = withDashboardValue(lot('open', 'open', { status: 'SALE_OPEN' }), 1000);
    const sale = source.sales![0];
    for (const sales of [undefined, [], [{ ...sale, negotiatedValue: null }], [{ ...sale, negotiatedValue: -1 }],
      [{ ...sale, negotiatedValue: Number.NaN }], [sale, { ...sale, id: 'second-active' }], [{ ...sale, lotId: 'other' }]]) {
      const aggregate = buildCommercialDashboardSnapshot({ entities: [entity(source.entityId)], lots: [{ ...source, sales }] }).overall;
      expect(aggregate).toMatchObject({ saleOpenLots: 1, saleOpenValue: 0, knownValueLots: 0, lotsWithoutPrice: 1 });
    }
    expect(resolveDashboardLotValue({ ...source, status: 'SOLD' })).toBeNull();
    expect(resolveDashboardLotValue({ ...source, sales: [{ ...sale, negotiatedValue: 0 }] })).toBe(0);
  });

  it('soma o líquido rateado do Pix, com taxas, sem alterar o valor integral dos lotes', () => {
    const sold = lot('pix-sold', 'pix-sold', { status: 'SOLD' });
    const open = lot('pix-open', 'pix-open', { status: 'SALE_OPEN' });
    sold.sales = [{ id: 'sale-1', lotId: sold.id, status: 'CONFIRMED', negotiatedValue: 700, pixNetAmount: 642.67 }];
    open.sales = [{ id: 'sale-2', lotId: open.id, status: 'OPEN', negotiatedValue: 350, pixNetAmount: 321.34 }];
    const aggregate = buildCommercialDashboardSnapshot({ entities: [entity(sold.id), entity(open.id)], lots: [sold, open] }).overall;
    expect(aggregate).toMatchObject({ soldValue: 642.67, saleOpenValue: 321.34, totalKnownValue: 964.01 });
    expect(sold.sales[0].negotiatedValue).toBe(700);
    expect(open.sales[0].negotiatedValue).toBe(350);
  });

  it('mixes recorded sales with stage totals across all commercial statuses, excluding unavailable', () => {
    const statuses: CommercialLot['status'][] = ['SALE_OPEN', 'SOLD', 'AVAILABLE', 'RESERVED', 'IN_NEGOTIATION', 'BLOCKED', 'UNAVAILABLE'];
    const rows = statuses.map((status, index) => withDashboardValue(lot(`money-${index}`, `money-${index}`, { status }), index + 1, (index + 1) * 10));
    const source = { entities: rows.map((row) => entity(row.entityId)), lots: rows };
    expect(buildCommercialDashboardSnapshot(source).overall).toMatchObject({ commercialLots: 6, totalKnownValue: 21, knownValueLots: 6, saleOpenValue: 1, soldValue: 2, blockedValue: 6 });
    const segunda = buildCommercialDashboardSnapshot(source, 'SEGUNDA_ETAPA').overall;
    expect(segunda).toMatchObject({ commercialLots: 6, totalKnownValue: 183, knownValueLots: 6, saleOpenValue: 1, soldValue: 2, blockedValue: 60 });
    expect(segunda.byStatus.UNAVAILABLE.value).toBe(0);
  });

  it('uses one status breakdown and official area denominator, with unavailable outside the offer', () => {
    const rows = [
      lot('sold', 'sold', { status: 'SOLD', officialAreaSqm: 60, askingPrice: 10_000 }),
      lot('available', 'available', { status: 'AVAILABLE', officialAreaSqm: 20, askingPrice: 1_000 }),
      lot('reserved', 'reserved', { status: 'RESERVED', officialAreaSqm: 10, askingPrice: 2_000 }),
      lot('negotiation', 'negotiation', { status: 'IN_NEGOTIATION', officialAreaSqm: 5, askingPrice: 3_000 }),
      lot('blocked', 'blocked', { status: 'BLOCKED', officialAreaSqm: 5, askingPrice: 4_000 }),
      lot('unavailable', 'unavailable', { status: 'UNAVAILABLE', officialAreaSqm: 900, askingPrice: 9_000 }),
    ];
    const snapshot = buildCommercialDashboardSnapshot({
      entities: rows.map((row) => entity(row.entityId, 'exporural')),
      lots: rows,
    });
    const { overall } = snapshot;

    expect(overall.totalLots).toBe(6);
    expect(overall.commercialLots).toBe(5);
    expect(overall.totalAreaSqm).toBe(100);
    expect(overall.soldAreaSqm).toBe(60);
    expect(overall.soldAreaPercentage).toBe(60);
    expect(overall.byStatus.SOLD.areaPercentage).toBe(overall.soldAreaPercentage);
    expect(overall.availableAreaSqm).toBe(20);
    expect(overall.unavailableAreaSqm).toBe(900);
    expect(overall.byStatus.UNAVAILABLE.areaPercentage).toBe(0);
    expect(overall.soldValue).toBe(10_000);
    expect(overall.totalKnownValue).toBe(20_000);
    expect(overall.knownValueLots).toBe(5);
    expect(overall.soldValuePercentage).toBe(50);
    expect(overall.pendingValue).toBe(6_000);
    expect(overall.blockedValue).toBe(4_000);
    expect(overall.byStatus.SOLD.pricedLotCount).toBe(1);
    expect(snapshot.segments[0].soldAreaPercentage).toBe(60);
    expect(Object.isFrozen(overall)).toBe(true);
  });

  it('keeps missing official area and price pending instead of using calculated area or artificial zero', () => {
    const snapshot = buildCommercialDashboardSnapshot({
      entities: [entity('a'), entity('b'), entity('c')],
      lots: [
        lot('a', 'a', { status: 'SOLD', officialAreaSqm: null, calculatedAreaSqm: 80, askingPrice: null, basePrice: null }),
        lot('b', 'b', { officialAreaSqm: Number.NaN, askingPrice: null, basePrice: null }),
        lot('c', 'c', { status: 'UNAVAILABLE', officialAreaSqm: null, askingPrice: null, basePrice: null }),
      ],
    });
    expect(snapshot.overall.totalAreaSqm).toBe(0);
    expect(snapshot.overall.soldAreaPercentage).toBe(0);
    expect(snapshot.overall.lotsWithoutOfficialArea).toBe(2);
    expect(snapshot.overall.lotsWithoutPrice).toBe(2);
    expect(snapshot.overall.totalKnownValue).toBe(0);
    expect(snapshot.overall.soldValuePercentage).toBeNull();
    expect(snapshot.overall.byStatus.SOLD.areaPendingCount).toBe(1);
    expect(snapshot.overall.byStatus.SOLD.pricePendingCount).toBe(1);
    expect(snapshot.overall.byStatus.UNAVAILABLE.areaPendingCount).toBe(1);
    expect(snapshot.overall.records[0].officialAreaSqm).toBeNull();
    expect(snapshot.overall.records[0].value).toBeNull();
  });

  it('uses official stage totals including overrides without recalculating geometry or legacy prices', () => {
    const source = withDashboardValue(lot('official', 'official', {
      pricingMode: 'PRICE_PER_SQUARE_METER', askingPrice: 999_999,
      officialAreaSqm: null, calculatedAreaSqm: 100, pricePerSqm: 999,
    }), 250, 400);
    source.officialPricing2028 = { ...source.officialPricing2028!, renovacaoIsManual: true };
    expect(resolveDashboardLotValue(source)).toBe(250);
    expect(resolveDashboardLotValue(source, 'SEGUNDA_ETAPA')).toBe(400);
    expect(resolveDashboardLotValue({ ...source, officialPricing2028: null })).toBeNull();
    expect(resolveDashboardLotValue({ ...source, officialPricing2028: { ...source.officialPricing2028!, resolutionStatus: 'EXCLUIDO' } })).toBeNull();
    expect(resolveDashboardLotValue({ ...source, officialPricing2028: { ...source.officialPricing2028!, resolutionStatus: 'REGRA_AMBIGUA', segundaTotal: null } })).toBe(250);
    expect(resolveDashboardLotValue({ ...source, officialPricing2028: { ...source.officialPricing2028!, lotId: 'other' } })).toBeNull();
    expect(resolveDashboardLotValue(withDashboardValue(source, 0))).toBe(0);
  });

  it('assigns each lot to at most one official segment and retains unclassified lots in the overview', () => {
    const entities = [
      entity('r', 'exporural'),
      entity('i', 'industria-comercio-servicos'),
      entity('a', 'espaco-automovel'),
      entity('outside'),
      entity('archived-entity', 'exporural', { isArchived: true }),
    ];
    const lots = [
      lot('r', 'r', { status: 'SOLD' }),
      lot('i', 'i'),
      lot('a', 'a'),
      lot('outside', 'outside'),
      lot('archived-lot', 'r', { archivedAt: '2026-01-01' }),
      lot('archived-entity', 'archived-entity'),
      lot('orphan', 'missing'),
    ];
    const snapshot = buildCommercialDashboardSnapshot({ entities, lots });
    expect(snapshot.overall.totalLots).toBe(4);
    expect(snapshot.unclassifiedLots).toBe(1);
    expect(snapshot.segments.map((segment) => segment.totalLots)).toEqual([1, 1, 1]);
    expect(snapshot.segments[0].records[0]).toBe(snapshot.overall.records[0]);
    expect(snapshot.overall.records.find((record) => record.lot.id === 'outside')?.segmentId).toBeNull();
  });

  it('rebuilds status, area, price and segment together after map-query data changes', () => {
    const before = buildCommercialDashboardSnapshot({
      entities: [entity('move', 'exporural')],
      lots: [lot('move', 'move', { status: 'AVAILABLE', officialAreaSqm: 40, askingPrice: 10_000 })],
    });
    const after = buildCommercialDashboardSnapshot({
      entities: [entity('move', 'industria-comercio-servicos')],
      lots: [lot('move', 'move', { status: 'SOLD', officialAreaSqm: 45, askingPrice: 12_000 })],
    });
    expect(before.overall.availableLots).toBe(1);
    expect(before.overall.soldAreaPercentage).toBe(0);
    expect(before.segments[0].totalLots).toBe(1);
    expect(after.overall.availableLots).toBe(0);
    expect(after.overall.soldLots).toBe(1);
    expect(after.overall.totalAreaSqm).toBe(45);
    expect(after.overall.soldAreaPercentage).toBe(100);
    expect(after.overall.soldValue).toBe(12_000);
    expect(after.segments[0].totalLots).toBe(0);
    expect(after.segments[1].totalLots).toBe(1);
    expect(after.segments[1].records[0].lot.status).toBe('SOLD');
  });

  it('moves the same lot through available, reserved and negotiation without changing area or double-counting potential', () => {
    const entities = [entity('workflow', 'exporural')];
    const snapshotFor = (status: CommercialLot['status']) => buildCommercialDashboardSnapshot({
      entities,
      lots: [lot('workflow', 'workflow', { status, officialAreaSqm: 20, askingPrice: 500 })],
    });
    const available = snapshotFor('AVAILABLE');
    const reserved = snapshotFor('RESERVED');
    const negotiation = snapshotFor('IN_NEGOTIATION');

    expect(available.overall.byStatus.AVAILABLE).toMatchObject({ lotCount: 1, areaSqm: 20, value: 500 });
    expect(reserved.overall.byStatus.RESERVED).toMatchObject({ lotCount: 1, areaSqm: 20, value: 500 });
    expect(negotiation.overall.byStatus.IN_NEGOTIATION).toMatchObject({ lotCount: 1, areaSqm: 20, value: 500 });
    for (const snapshot of [available, reserved, negotiation]) {
      expect(snapshot.overall.totalLots).toBe(1);
      expect(snapshot.overall.totalAreaSqm).toBe(20);
      expect(snapshot.overall.pendingValue).toBe(500);
      expect(snapshot.overall.soldAreaPercentage).toBe(0);
      expect(snapshot.segments[0].records[0].lot.status).toBe(snapshot.overall.records[0].lot.status);
    }
    expect(reserved.overall.availableLots).toBe(0);
    expect(negotiation.overall.reservedLots).toBe(0);
    expect(negotiation.overall.negotiationLots).toBe(1);
  });

  it('recalculates area and value independently from updated lot data', () => {
    const entities = [entity('sold', 'exporural'), entity('available', 'exporural')];
    const sold = lot('sold', 'sold', { status: 'SOLD', officialAreaSqm: 60, askingPrice: 10_000 });
    const available = lot('available', 'available', { officialAreaSqm: 40, askingPrice: 10_000 });
    const baseline = buildCommercialDashboardSnapshot({ entities, lots: [sold, available] });
    const areaEdited = buildCommercialDashboardSnapshot({
      entities,
      lots: [sold, { ...available, officialAreaSqm: 45 }],
    });
    const priceEdited = buildCommercialDashboardSnapshot({
      entities,
      lots: [sold, withDashboardValue(available, 12_000)],
    });

    expect(baseline.overall.soldAreaPercentage).toBe(60);
    expect(areaEdited.overall.totalAreaSqm).toBe(105);
    expect(areaEdited.overall.soldAreaPercentage).toBeCloseTo((60 / 105) * 100);
    expect(areaEdited.overall.availableAreaSqm).toBe(45);
    expect(areaEdited.overall.pendingValue).toBe(baseline.overall.pendingValue);
    expect(priceEdited.overall.totalAreaSqm).toBe(100);
    expect(priceEdited.overall.soldAreaPercentage).toBe(60);
    expect(priceEdited.overall.pendingValue).toBe(12_000);
    expect(priceEdited.overall.byStatus.AVAILABLE.value).toBe(12_000);
    expect(priceEdited.segments[0].availableValue).toBe(12_000);
  });

  it('sums money by cents and formats area, percentage and missing values consistently', () => {
    const snapshot = buildCommercialDashboardSnapshot({
      entities: [entity('a'), entity('b'), entity('c')],
      lots: [
        lot('a', 'a', { askingPrice: 0.1, officialAreaSqm: 0.1 }),
        lot('b', 'b', { askingPrice: 0.2, officialAreaSqm: 0.2 }),
        lot('c', 'c', { askingPrice: null, basePrice: null, officialAreaSqm: 0.3 }),
      ],
    });
    expect(snapshot.overall.availableValue).toBe(0.3);
    expect(snapshot.overall.lotsWithoutPrice).toBe(1);
    expect(formatDashboardCurrency(null)).toBe('—');
    expect(formatDashboardCurrency(1_250_000)).toContain('1.250.000,00');
    expect(formatDashboardCurrency(1_250_000, true)).toBe('R$ 1,25 mi');
    expect(formatDashboardArea(1_420.5)).toBe('1.420,50 m²');
    expect(formatDashboardArea(null)).toBe('—');
    expect(formatDashboardAreaWithCoverage(0, 1, 1, 2)).toBe('Área pendente');
    expect(formatDashboardAreaWithCoverage(0, 0, 0, 2)).toBe('0,00 m²');
    expect(formatDashboardPercentage(68.4283742)).toBe('68,4%');
    expect(formatDashboardInteger(1_234)).toBe('1.234');
  });
});
