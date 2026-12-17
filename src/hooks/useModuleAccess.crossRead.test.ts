import { describe, expect, it } from 'vitest';
import { CROSS_COMMISSION_READ_CAPABILITY, resolveModuleAccess } from '@/hooks/useModuleAccess';
import { commissionModules } from '@/modules/commissions/commissionRegistry';
import { getPortalCommissionGroups } from '@/modules/portal/portalRegistry';
import { resolveMapPermissions } from '@/features/commercial-map/utils/permissions';

const viewer = { capSet: new Set(['cronograma_eventos_access', CROSS_COMMISSION_READ_CAPABILITY, 'map.view']), hasFullAccess: false, myRole: 'leitura' };
const plain = { capSet: new Set(['cronograma_eventos_access']), hasFullAccess: false, myRole: 'leitura' };

describe('listagem transversal das comissões', () => {
  it('lista todas as comissões e assessorias, mas não entra em nenhuma', () => {
    expect(commissionModules.length).toBeGreaterThan(0);
    for (const module of commissionModules) {
      expect(resolveModuleAccess(module, false, viewer)).toMatchObject({ canAccess: false, canList: true });
    }
  });
  it('entra só na frente em que é integrante', () => {
    const portal = getPortalCommissionGroups().flatMap((group) => group.items);
    const marketing = portal.find((item) => item.entry.id === 'assessoria-de-marketing')!;
    const member = { ...viewer, memberUnitSlugs: new Set(['assessoria-de-marketing']) };
    expect(resolveModuleAccess(marketing.module, false, member).canAccess).toBe(true);
    const others = portal.filter((item) => item.module.slug !== marketing.module.slug);
    expect(others.length).toBeGreaterThan(0);
    for (const { module } of others) {
      expect(resolveModuleAccess(module, false, member)).toMatchObject({ canAccess: false, canList: true });
    }
  });
  it('não lista nem abre a área administrativa', () => {
    expect(resolveModuleAccess(undefined, true, viewer)).toEqual({ canAccess: false, hasAdminAccess: false, canList: false });
  });
  it('não muda o acesso de quem não tem a permissão', () => {
    for (const module of commissionModules) {
      expect(resolveModuleAccess(module, false, plain)).toMatchObject({ canAccess: false, canList: false });
    }
  });
});

describe('mapa somente leitura', () => {
  it('map.view libera só a visualização', () => {
    expect(resolveMapPermissions('leitura', viewer.capSet)).toEqual({
      canView: true, canEdit: false, canEditGeometry: false, canManageLots: false, canEditPricing: false,
      canManageSales: false, canManageContracts: false, canManageLayers: false, canViewMapAnalytics: false, isMapAdmin: false,
    });
  });
});
