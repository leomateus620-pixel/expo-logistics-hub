import { describe, expect, it } from 'vitest';
import {
  computeOriginsKpis,
  consolidateConfirmedOriginItems,
  formatCnpj,
  isCpfDocument,
  normalizeAndValidateCnpj,
  type CnpjOriginLookupRecord,
  type CommercialSaleOriginSourceItem,
} from './cnpj';
import type { MunicipalityOriginSummary } from './types';

function makeSyntheticCnpj(base12: string): string {
  const digits = base12.replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(digits[i]) * w1[i];
  const d1 = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  sum = 0;
  const withD1 = `${digits}${d1}`;
  for (let i = 0; i < 13; i += 1) sum += Number(withD1[i]) * w2[i];
  const d2 = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  return `${withD1}${d2}`;
}

describe('normalizeAndValidateCnpj & formatCnpj', () => {
  it('preserves leading zeros and validates check digits', () => {
    const leadingZero = makeSyntheticCnpj('001234560001');
    expect(leadingZero.startsWith('00')).toBe(true);
    expect(normalizeAndValidateCnpj(formatCnpj(leadingZero))).toBe(leadingZero);
    expect(formatCnpj(leadingZero)).toMatch(/^00\.123\.456\/0001-\d{2}$/);
  });

  it('rejects invalid check digits, repeated digits, and CPFs', () => {
    const valid = makeSyntheticCnpj('123456780001');
    const badDigit = `${valid.slice(0, 13)}${(Number(valid[13]) + 1) % 10}`;
    expect(normalizeAndValidateCnpj(badDigit)).toBeNull();
    expect(normalizeAndValidateCnpj('11.111.111/1111-11')).toBeNull();
    expect(normalizeAndValidateCnpj('123.456.789-01')).toBeNull();
    expect(isCpfDocument('123.456.789-01')).toBe(true);
    expect(isCpfDocument(valid)).toBe(false);
  });
});

describe('consolidateConfirmedOriginItems (reconciliação comercial)', () => {
  const cnpjSantaRosa = makeSyntheticCnpj('004001000001');
  const cnpjMatriz = makeSyntheticCnpj('112223330001');
  const cnpjFilial = makeSyntheticCnpj('112223330002');
  const cnpjHomonymRs = makeSyntheticCnpj('223334440001');
  const cnpjHomonymMt = makeSyntheticCnpj('334445550001');
  const cnpjPendingAddr = makeSyntheticCnpj('445556660001');
  const cnpjDivergent = makeSyntheticCnpj('556667770001');

  const registry = new Map<string, CnpjOriginLookupRecord>([
    [cnpjSantaRosa, { cnpj14: cnpjSantaRosa, ibgeCode: '4317202', municipalityName: 'Santa Rosa', uf: 'RS', resolutionStatus: 'CONFIRMED' }],
    [cnpjMatriz, { cnpj14: cnpjMatriz, ibgeCode: '4317905', municipalityName: 'Santo Cristo', uf: 'RS', resolutionStatus: 'CONFIRMED' }],
    [cnpjFilial, { cnpj14: cnpjFilial, ibgeCode: '4204202', municipalityName: 'Chapecó', uf: 'SC', resolutionStatus: 'CONFIRMED' }],
    [cnpjHomonymRs, { cnpj14: cnpjHomonymRs, ibgeCode: '4304002', municipalityName: 'Campo Novo', uf: 'RS', resolutionStatus: 'CONFIRMED' }],
    [cnpjHomonymMt, { cnpj14: cnpjHomonymMt, ibgeCode: '5102637', municipalityName: 'Campo Novo do Parecis', uf: 'MT', resolutionStatus: 'CONFIRMED' }],
    [cnpjDivergent, { cnpj14: cnpjDivergent, ibgeCode: '4106902', municipalityName: 'Curitiba', uf: 'PR', resolutionStatus: 'CONFIRMED' }],
  ]);

  const baseConfirmed = (overrides: Partial<CommercialSaleOriginSourceItem>): CommercialSaleOriginSourceItem => ({
    orderId: 'ord-default',
    orderStatus: 'CONFIRMED',
    orderRevertedAt: null,
    itemContractState: 'SIGNED',
    itemCancelledAt: null,
    saleStatus: 'CONFIRMED',
    saleRevertedAt: null,
    lotId: 'lot-default',
    lotArchivedAt: null,
    lotCessionId: null,
    contractedDocument: cnpjSantaRosa,
    currentExhibitorDocument: cnpjSantaRosa,
    buyerName: 'Empresa Exemplo Ltda',
    ...overrides,
  });

  it('handles repeated buyers, matriz vs filial, mixed orders, reversals, cessions, CPF, homonyms, unconfirmed address and divergence', () => {
    const items: CommercialSaleOriginSourceItem[] = [
      // Repeated buyer in Santa Rosa across 2 orders and 3 lots -> counts ONCE in CNPJs, 2 orders, 3 lots
      baseConfirmed({ orderId: 'ord-1', lotId: 'lot-1', contractedDocument: formatCnpj(cnpjSantaRosa), currentExhibitorDocument: cnpjSantaRosa }),
      baseConfirmed({ orderId: 'ord-1', lotId: 'lot-2', contractedDocument: cnpjSantaRosa, currentExhibitorDocument: cnpjSantaRosa }),
      baseConfirmed({ orderId: 'ord-2', lotId: 'lot-3', contractedDocument: cnpjSantaRosa, currentExhibitorDocument: cnpjSantaRosa }),

      // Mixed-state order: 1 SIGNED lot + 1 PENDING_SIGNATURE lot + 1 cancelled lot -> only SIGNED contributes
      baseConfirmed({ orderId: 'ord-mixed', lotId: 'lot-4', contractedDocument: cnpjMatriz, currentExhibitorDocument: cnpjMatriz }),
      baseConfirmed({ orderId: 'ord-mixed', lotId: 'lot-5', itemContractState: 'PENDING_SIGNATURE', saleStatus: 'OPEN', contractedDocument: cnpjMatriz }),
      baseConfirmed({ orderId: 'ord-mixed', lotId: 'lot-6', itemCancelledAt: '2026-12-10T10:00:00Z', contractedDocument: cnpjMatriz }),

      // Filial of same root CNPJ in another UF -> counted as distinct establishment in SC
      baseConfirmed({ orderId: 'ord-filial', lotId: 'lot-7', contractedDocument: cnpjFilial, currentExhibitorDocument: cnpjFilial }),

      // Reverted order -> excluded
      baseConfirmed({ orderId: 'ord-reverted', lotId: 'lot-8', orderStatus: 'REVERTED', orderRevertedAt: '2026-12-12T10:00:00Z', contractedDocument: makeSyntheticCnpj('998887770001') }),

      // Space cession -> excluded
      baseConfirmed({ orderId: 'ord-cession', lotId: 'lot-9', lotCessionId: 'cess-1', contractedDocument: makeSyntheticCnpj('887776660001') }),

      // CPF order -> excluded from geographic CNPJ analysis, counted in CPF reconciliation
      baseConfirmed({ orderId: 'ord-cpf', lotId: 'lot-10', contractedDocument: '123.456.789-01', currentExhibitorDocument: '12345678901' }),

      // Homonymous municipalities in RS vs MT -> kept strictly separate by IBGE code
      baseConfirmed({ orderId: 'ord-hom-rs', lotId: 'lot-11', contractedDocument: cnpjHomonymRs, currentExhibitorDocument: cnpjHomonymRs }),
      baseConfirmed({ orderId: 'ord-hom-mt', lotId: 'lot-12', contractedDocument: cnpjHomonymMt, currentExhibitorDocument: cnpjHomonymMt }),

      // Unconfirmed address -> counted as pending confirmation with NO map pin
      baseConfirmed({ orderId: 'ord-unconfirmed', lotId: 'lot-13', contractedDocument: cnpjPendingAddr, currentExhibitorDocument: cnpjPendingAddr }),

      // Divergent exhibitor doc -> keeps contracted CNPJ, flags divergence
      baseConfirmed({ orderId: 'ord-div', lotId: 'lot-14', contractedDocument: cnpjDivergent, currentExhibitorDocument: makeSyntheticCnpj('776665550001') }),
    ];

    const result = consolidateConfirmedOriginItems(items, registry);

    expect(result.confirmedCpfOrders).toBe(1);
    expect(result.confirmedCnpjOrders).toBe(8);
    expect(result.confirmedDistinctCnpjs).toBe(7); // Santa Rosa, Matriz, Filial, Homonym RS, Homonym MT, PendingAddr, Divergent
    expect(result.locatedDistinctCnpjs).toBe(6);
    expect(result.confirmedCnpjLots).toBe(9); // 3 + 1 + 1 + 1 + 1 + 1 + 1
    expect(result.unconfirmedMunicipalityCnpjs).toBe(1);
    expect(result.pendingMunicipalityCnpjs.has(cnpjPendingAddr)).toBe(true);
    expect(result.divergentExhibitorDocOrders).toBe(1);

    // Unconfirmed CNPJ must NOT generate any municipality pin
    expect(result.byIbgeCode.size).toBe(6);
    expect(result.byIbgeCode.get('4317202')?.cnpjs.size).toBe(1);
    expect(result.byIbgeCode.get('4317202')?.orders.size).toBe(2);
    expect(result.byIbgeCode.get('4317202')?.lots.size).toBe(3);
    expect(result.byIbgeCode.get('4317905')?.cnpjs.size).toBe(1);
    expect(result.byIbgeCode.get('4204202')?.cnpjs.size).toBe(1);
    expect(result.byIbgeCode.get('4304002')?.uf).toBe('RS');
    expect(result.byIbgeCode.get('5102637')?.uf).toBe('MT');
    expect(result.byIbgeCode.get('4106902')?.cnpjs.size).toBe(1);
  });

  it('reflects live signature state changes automatically without manual steps', () => {
    const pendingItem = baseConfirmed({
      orderId: 'ord-live',
      lotId: 'lot-live',
      itemContractState: 'PENDING_SIGNATURE',
      saleStatus: 'OPEN',
      contractedDocument: cnpjMatriz,
      currentExhibitorDocument: cnpjMatriz,
    });

    const before = consolidateConfirmedOriginItems([pendingItem], registry);
    expect(before.confirmedDistinctCnpjs).toBe(0);
    expect(before.byIbgeCode.size).toBe(0);

    const afterSigned = consolidateConfirmedOriginItems(
      [{ ...pendingItem, itemContractState: 'SIGNED', saleStatus: 'CONFIRMED' }],
      registry,
    );
    expect(afterSigned.confirmedDistinctCnpjs).toBe(1);
    expect(afterSigned.byIbgeCode.get('4317905')?.cnpjs.size).toBe(1);

    const afterReverted = consolidateConfirmedOriginItems(
      [{ ...pendingItem, itemContractState: 'SIGNED', saleStatus: 'CONFIRMED', orderStatus: 'REVERTED', orderRevertedAt: '2026-12-18T10:00:00Z' }],
      registry,
    );
    expect(afterReverted.confirmedDistinctCnpjs).toBe(0);
  });
});

describe('computeOriginsKpis', () => {
  const sample: MunicipalityOriginSummary[] = [
    {
      ibgeCode: '4317202',
      name: 'Santa Rosa',
      uf: 'RS',
      lat: -27.8706,
      lng: -54.4814,
      isHeadquarters: true,
      cnpjCount: 73,
      orderCount: 76,
      lotCount: 310,
      geodesicDistanceKm: 2.8,
      roadDistanceKm: null,
      roadDurationSeconds: null,
      hasRoadRoute: false,
    },
    {
      ibgeCode: '4106902',
      name: 'Curitiba',
      uf: 'PR',
      lat: -25.429,
      lng: -49.2671,
      isHeadquarters: false,
      cnpjCount: 7,
      orderCount: 7,
      lotCount: 28,
      geodesicDistanceKm: 582.4,
      roadDistanceKm: 790.2,
      roadDurationSeconds: 36600,
      hasRoadRoute: true,
    },
    {
      ibgeCode: '3550308',
      name: 'São Paulo',
      uf: 'SP',
      lat: -23.5505,
      lng: -46.6333,
      isHeadquarters: false,
      cnpjCount: 1,
      orderCount: 1,
      lotCount: 4,
      geodesicDistanceKm: 912.6,
      roadDistanceKm: 750.0, // synthetic inversion to verify method switch changes max city
      roadDurationSeconds: 34800,
      hasRoadRoute: true,
    },
  ];

  it('recalculates max distance city when switching between geodesic and road methods', () => {
    const geoKpis = computeOriginsKpis(sample, 'geodesic');
    expect(geoKpis.municipalityCount).toBe(3);
    expect(geoKpis.cnpjCount).toBe(81);
    expect(geoKpis.santaRosaCnpjCount).toBe(73);
    expect(geoKpis.otherCitiesCnpjCount).toBe(8);
    expect(geoKpis.stateCount).toBe(3);
    expect(geoKpis.maxDistance?.municipalityName).toBe('São Paulo');
    expect(geoKpis.maxDistance?.method).toBe('geodesic');

    const roadKpis = computeOriginsKpis(sample, 'road');
    expect(roadKpis.maxDistance?.municipalityName).toBe('Curitiba');
    expect(roadKpis.maxDistance?.km).toBe(790.2);
    expect(roadKpis.maxDistance?.method).toBe('road');
  });

  it('scopes KPIs strictly to the filtered slice', () => {
    const onlyPr = sample.filter((m) => m.uf === 'PR');
    const kpis = computeOriginsKpis(onlyPr, 'geodesic');
    expect(kpis.municipalityCount).toBe(1);
    expect(kpis.cnpjCount).toBe(7);
    expect(kpis.santaRosaCnpjCount).toBe(0);
    expect(kpis.otherCitiesCnpjCount).toBe(7);
    expect(kpis.maxDistance?.municipalityName).toBe('Curitiba');
  });
});
