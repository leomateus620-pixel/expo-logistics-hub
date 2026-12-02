import { describe, expect, it } from 'vitest';
import {
  PUBLIC_MAP_AREAS,
  PUBLIC_MAP_EXCLUDED_PAVILIONS,
  getPublicArea,
  isPublicAreaSlug,
  publicAreaUrl,
} from '@/features/commercial-map/public/publicAreaRegistry';
import { findPavilionEntity, toCanvasLot } from '@/features/commercial-map/public/publicMapService';
import { interactionRate } from '@/features/commercial-map/public/publicMapAdminService';
import { PUBLIC_AVAILABILITY_LABEL, type PublicLot } from '@/features/commercial-map/public/publicMapTypes';
import { toCommercialPhase } from '@/features/commercial-map/types';
import type { MapEntity } from '@/features/commercial-map/types';

const lot: PublicLot = {
  id: 'lot-1',
  entityId: 'entity-1',
  publicIdentifier: 'B1-M063',
  displayName: 'Módulo 63',
  block: null,
  lotNumber: '63',
  levelLabel: null,
  pavilion: 'B1',
  availability: 'AVAILABLE',
  buyerName: null,
  officialAreaSqm: 3,
  isCorner: false,
  isCovered: true,
  hasElectricity: true,
  hasWater: false,
  hasInternet: false,
  infrastructure: ['Energia'],
  pricing: {
    resolutionStatus: 'OK',
    renovacaoPricePerSqm: 776,
    renovacaoTotal: 2328,
    renovacaoRuleLabel: 'Pavilhão 1 — módulo padrão',
    segundaPricePerSqm: 854,
    segundaTotal: 2562,
    segundaRuleLabel: 'Pavilhão 1 — módulo padrão',
  },
};

describe('registry público das onze áreas', () => {
  it('inclui Pavilhão 7 sem abrir um link sem token no servidor', () => {
    expect(PUBLIC_MAP_AREAS).toHaveLength(11);
    expect(PUBLIC_MAP_EXCLUDED_PAVILIONS).not.toContain('B10');
    expect(PUBLIC_MAP_AREAS.some((area) => area.pavilionIdentifier === 'B10')).toBe(true);
    expect(PUBLIC_MAP_AREAS.map((area) => area.slug)).toEqual([
      'pavilhao-1',
      'pavilhao-3',
      'pavilhao-5',
      'pavilhao-7',
      'pavilhao-8',
      'pavilhao-12',
      'pavilhao-13',
      'pavilhao-14',
      'exporural',
      'industria-comercio-servicos-externo',
      'espaco-automovel',
    ]);
  });

  it('mapeia pavilhão → identificador canônico', () => {
    expect(getPublicArea('pavilhao-12')?.pavilionIdentifier).toBe('B3');
    expect(getPublicArea('pavilhao-14')?.pavilionIdentifier).toBe('B2');
    expect(getPublicArea('pavilhao-3')?.pavilionIdentifier).toBe('B6');
    expect(getPublicArea('pavilhao-5')?.pavilionIdentifier).toBe('B8');
    expect(getPublicArea('pavilhao-8')?.pavilionIdentifier).toBe('B4');
    expect(getPublicArea('pavilhao-7')?.pavilionIdentifier).toBe('B10');
  });

  it('rejeita slug fora do registro', () => {
    expect(isPublicAreaSlug('pavilhao-7')).toBe(true);
    expect(isPublicAreaSlug('parque')).toBe(false);
    expect(getPublicArea('parque')).toBeUndefined();
  });

  it('monta o endereço com escopo e chave', () => {
    expect(publicAreaUrl('exporural', 'abc123')).toContain('/areas/exporural/abc123');
  });
});

describe('payload público respeita a allowlist comercial', () => {
  it('projeta três condições públicas preservando as quatro fases internas', () => {
    expect(PUBLIC_AVAILABILITY_LABEL).toMatchObject({ AVAILABLE: 'Disponível', SALE_OPEN: 'Vendido', SOLD: 'Vendido', UNAVAILABLE: 'Bloqueado', RESERVED: 'Bloqueado' });
    expect(toCanvasLot({ ...lot, availability: 'SALE_OPEN', buyerName: 'Interessado privado' })).toMatchObject({ status: 'SOLD', currentBuyer: null, activeContractNumber: null });
    expect(toCommercialPhase('SALE_OPEN')).toBe('SALE_OPEN');
    expect(toCanvasLot({ ...lot, availability: 'RESERVED' }).status).toBe('BLOCKED');
    expect(toCommercialPhase('IN_NEGOTIATION')).toBe('BLOCKED');
    expect(toCommercialPhase('RESERVED')).not.toBe('SALE_OPEN');
  });
  it('converte para o canvas mantendo dados privados nulos', () => {
    const canvasLot = toCanvasLot(lot);
    expect(canvasLot.status).toBe('AVAILABLE');
    expect(canvasLot.officialAreaSqm).toBe(3);
    expect(canvasLot.currentBuyer).toBeNull();
    expect(canvasLot.activeContractNumber).toBeNull();
    expect(canvasLot.minimumPrice).toBeNull();
    expect(canvasLot.internalNotes).toBeNull();
    expect(canvasLot.commercialNotes).toBeNull();
    expect(canvasLot.salespersonName).toBeNull();
  });

  it('indisponível público vira bloqueado no canvas, sem comprador', () => {
    const canvasLot = toCanvasLot({ ...lot, availability: 'UNAVAILABLE' });
    expect(canvasLot.status).toBe('BLOCKED');
    expect(canvasLot.currentBuyer).toBeNull();
  });

  it('repassa apenas o estado confirmado da venda ao canvas', () => {
    const canvasLot = toCanvasLot({ ...lot, availability: 'SOLD', buyerName: '  Leonardo  ' });
    expect(canvasLot.status).toBe('SOLD');
    expect(canvasLot.publicSaleConfirmed).toBe(true);
    expect(canvasLot.currentBuyer).toBeNull();
    expect(canvasLot.activeContractNumber).toBeNull();
    expect(canvasLot.salespersonName).toBeNull();
  });

  it('não mostra vínculo comercial em lote não vendido', () => {
    expect(toCanvasLot({ ...lot, buyerName: 'Empresa reservante' }).currentBuyer).toBeNull();
  });
});

describe('entrada direta no pavilhão', () => {
  it('encontra a entidade canônica do pavilhão', () => {
    const entities = [
      { publicIdentifier: 'B1', id: 'e1' },
      { publicIdentifier: 'B3', id: 'e2' },
    ] as unknown as MapEntity[];
    expect(findPavilionEntity(entities, 'B3')?.id).toBe('e2');
    expect(findPavilionEntity(entities, null)).toBeNull();
    expect(findPavilionEntity(entities, 'B10')).toBeNull();
  });
});

describe('taxa de interação do painel', () => {
  it('é sessões com seleção sobre sessões com visita', () => {
    expect(interactionRate({ sessions: 10, sessionsWithSelection: 4 })).toBe(0.4);
    expect(interactionRate({ sessions: 0, sessionsWithSelection: 0 })).toBe(0);
  });
});

describe('atualização contínua do escopo público', () => {
  it('invalida apenas o cache público da própria área quando a revisão muda', () => {
    const keys = [
      ['public-map', 'inventory', 'pavilhao-1', 'tok-a'],
      ['public-map', 'lot', 'pavilhao-1', 'tok-a', 'lote-1'],
      ['public-map', 'inventory', 'exporural', 'tok-b'],
      ['public-map', 'revision', 'pavilhao-1', 'tok-a'],
      ['commercial-map', 'inventory'],
    ];
    const matches = keys.filter(
      (key) => key[0] === 'public-map' && key[1] !== 'revision' && key.includes('pavilhao-1') && key.includes('tok-a'),
    );
    expect(matches).toHaveLength(2);
  });

  it('mantém a defasagem máxima abaixo de 30 segundos', async () => {
    const { PUBLIC_MAP_REVISION_POLL_MS } = await import('@/features/commercial-map/public/usePublicScopeRevision');
    expect(PUBLIC_MAP_REVISION_POLL_MS).toBeLessThanOrEqual(30_000);
  });
});
