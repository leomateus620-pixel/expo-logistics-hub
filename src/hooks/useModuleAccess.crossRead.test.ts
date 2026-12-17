import { describe, expect, it } from 'vitest';
import { CROSS_COMMISSION_READ_CAPABILITY, resolveModuleAccess } from '@/hooks/useModuleAccess';
import { commissionModules } from '@/modules/commissions/commissionRegistry';
import { resolveMapPermissions } from '@/features/commercial-map/utils/permissions';

const viewer = { capSet: new Set(['cronograma_eventos_access', CROSS_COMMISSION_READ_CAPABILITY, 'map.view']), hasFullAccess: false, myRole: 'leitura' };
const plain = { capSet: new Set(['cronograma_eventos_access']), hasFullAccess: false, myRole: 'leitura' };

describe('consulta transversal às comissões', () => {
  it('abre todas as comissões e assessorias não sensíveis', () => {
    const open = commissionModules.filter((module) => !module.sensitive);
    expect(open.length).toBeGreaterThan(0);
    for (const module of open) expect(resolveModuleAccess(module, false, viewer).canAccess).toBe(true);
  });
  it('não abre o Financeiro Gerencial nem a área administrativa', () => {
    const finance = commissionModules.find((module) => module.sensitive)!;
    expect(resolveModuleAccess(finance, false, viewer).canAccess).toBe(false);
    expect(resolveModuleAccess(undefined, true, viewer)).toEqual({ canAccess: false, hasAdminAccess: false });
  });
  it('não muda o acesso de quem não tem a permissão', () => {
    for (const module of commissionModules) expect(resolveModuleAccess(module, false, plain).canAccess).toBe(false);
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
