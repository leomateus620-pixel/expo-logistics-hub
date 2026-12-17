import { describe, expect, it } from 'vitest';
import { resolveModuleAccess } from '@/hooks/useModuleAccess';
import { resolveMapPermissions } from '@/features/commercial-map/utils/permissions';
import { canShowPublicMapShortcut, getPortalCommissionGroups, publicMapShortcut } from '@/modules/portal/portalRegistry';

// Permissões da conta Duo Social Media: Agenda + atalho do mapa público; integrante de Marketing.
const capSet = new Set(['cronograma_eventos_access', 'public_map_shortcut']);
const account = { capSet, hasFullAccess: false, myRole: 'leitura', memberUnitSlugs: new Set(['assessoria-de-marketing']) };

describe('atalho do mapa público', () => {
  it('aparece só com a permissão de atalho e aponta para o domínio oficial', () => {
    expect(canShowPublicMapShortcut(capSet)).toBe(true);
    expect(canShowPublicMapShortcut(new Set(['cronograma_eventos_access', 'map.view', 'full_access']))).toBe(false);
    expect(publicMapShortcut.url).toBe('https://mapafenasoja.com/parque-completo');
  });
  it('não libera o Mapa Comercial interno', () => {
    expect(resolveMapPermissions('leitura', capSet).canView).toBe(false);
  });
  it('entra só em Marketing entre as comissões e assessorias', () => {
    const items = getPortalCommissionGroups().flatMap((group) => group.items);
    const open = items.filter(({ module }) => resolveModuleAccess(module, false, account).canAccess);
    expect(open.map((item) => item.entry.id)).toEqual(['assessoria-de-marketing']);
    expect(resolveModuleAccess(undefined, true, account).canAccess).toBe(false);
  });
});
