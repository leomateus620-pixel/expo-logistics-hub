import { describe, expect, it } from 'vitest';
import type { OrgUnit, OrgUnitResponsibleRole } from '@/lib/org-units';
import { resolveModuleAccess } from '@/hooks/useModuleAccess';
import { resolveCommissionRouteModule } from '@/modules/commissions/officialCommissionCatalog';
import { getCommissionDestination } from '@/modules/portal/portalRegistry';
import { legacyLoginDestination, recognizeLoginReturn } from './loginReturn';
import { presidencyDestinations } from './presidency';

function unit(slug: string, type: OrgUnit['type'], relationshipRole: OrgUnitResponsibleRole, userId = 'signed-user'): OrgUnit {
  return {
    id: slug, slug, type, name: slug, isOfficial: true, isLegacy: false, displayOrder: 1,
    responsibles: [{ id: slug + '-link', personId: slug + '-person', userId, displayName: 'Nome compartilhado',
      isPrimary: true, responsibleType: 'pessoa', relationshipRole }],
  };
}
const leads = [
  unit('central', 'comissao', 'corresponsavel'),
  unit('assessoria-de-marketing', 'assessoria', 'principal'),
  unit('acolhimento-e-bem-comum', 'comissao', 'copresidente'),
  unit('bilheteria', 'comissao', 'equipe_apoio'),
  unit('credenciamento', 'comissao', 'corresponsavel'),
  unit('servicos', 'comissao', 'principal', 'different-user'),
];

describe('acesso acumulado', () => {
  it('selects formal chairs by user identity and canonical destination, independently of the Central link', () => {
    const member = new Set(leads.map((u) => u.slug));
    const context = { capSet: new Set(['cronograma_eventos_access']), hasFullAccess: false, myRole: 'leitura', memberUnitSlugs: member };
    const choices = presidencyDestinations(leads, 'signed-user', context.myRole, module =>
      resolveModuleAccess(module, false, context).canAccess ? getCommissionDestination(module) : undefined);
    expect(choices.map(({ path }) => path)).toEqual([
      '/comissoes/assessoria-de-marketing/dashboard',
      '/comissoes/acolhimento-e-bem-comum/dashboard',
    ]);
    expect(resolveModuleAccess(resolveCommissionRouteModule('bilheteria'), false, context).canAccess).toBe(true);
    expect(context.capSet.has('cronograma_eventos_access')).toBe(true);
    expect(presidencyDestinations(leads, 'signed-user', 'admin', getCommissionDestination)).toEqual([]);
    expect(presidencyDestinations(leads, 'signed-user', 'leitura', () => undefined)).toEqual([]);
  });
  it('preserves explicit finance and special scopes alongside module access', () => {
    const finance = resolveCommissionRouteModule('financeiro-gerencial');
    const scoped = { capSet: new Set(['exporural_access']), hasFullAccess: false, myRole: 'operador' };
    expect(resolveModuleAccess(resolveCommissionRouteModule('exporural'), false, scoped).canAccess).toBe(true);
    expect(resolveModuleAccess(finance, false, scoped).canAccess).toBe(false);
    expect(resolveModuleAccess(finance, false, { ...scoped, financialAccess: true }).canAccess).toBe(true);
    expect(resolveModuleAccess(undefined, true, scoped).canAccess).toBe(false);
  });
});

describe('retomada interna', () => {
  it.each(['https://example.invalid/portal', '//example.invalid', '/%2fexample.invalid', '/\\example.invalid',
    '/login/admin', '/comissoes/logistica/../dashboard', '/areas/segmento/token', '/.lovable/oauth/consent',
    '/comissoes/inexistente/agenda', '/comissoes/financeiro-gerencial/agenda'])('rejects %s', (target) => expect(recognizeLoginReturn(target)).toBeNull());
  it('retains existing internal links and strips authentication material', () => {
    expect(recognizeLoginReturn('/portal?ecossistema=memorial&edicao=fenasoja-2022')).toBe('/portal?ecossistema=memorial&edicao=fenasoja-2022');
    expect(recognizeLoginReturn('/comissoes/logistica/agenda-operacional')).toBe('/comissoes/logistica/agenda-operacional');
    expect(recognizeLoginReturn('/comissoes/acolhimento/agenda?event=fixture&access_token=synthetic#access_token=synthetic'))
      .toBe('/comissoes/acolhimento/agenda?event=fixture');
    expect(legacyLoginDestination('espaco-automovel')).toBe('/comissoes/espaco-automovel/mapa-comercial');
  });
});
