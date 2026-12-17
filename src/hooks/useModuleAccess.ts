import { useCapabilities } from '@/hooks/useCapabilities';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { useCommissionPeople } from '@/hooks/useCommissionPeople';
import { resolveOfficialUnit } from '@/modules/commissions/officialCommissionCatalog';
import type { CommissionModule } from '@/modules/commissions/commissionRegistry';
import { useFinancialModuleAccess } from './useFinancialModuleAccess';

/** Permissão explícita para listar todas as comissões e assessorias no portal, sem entrar nelas. */
export const CROSS_COMMISSION_READ_CAPABILITY = 'commissions_read_access';

interface ModuleAccessContext {
  capSet: ReadonlySet<string>;
  hasFullAccess: boolean;
  myRole?: string | null;
  /** Frentes oficiais em que o usuário está vinculado no Agenda Fenasoja. */
  memberUnitSlugs?: ReadonlySet<string>;
  financialAccess?: boolean;
}

export function resolveModuleAccess(
  module: CommissionModule | undefined,
  adminArea: boolean,
  { capSet, hasFullAccess, myRole, memberUnitSlugs, financialAccess }: ModuleAccessContext,
) {
  const hasRoleAccess = myRole === 'admin' || myRole === 'gestor';
  const hasExplicitFullAccess = capSet.has('full_access');
  const hasAdminAccess = hasRoleAccess || hasExplicitFullAccess || capSet.has('admin_access');
  const hasSpecificCapability = module ? capSet.has(module.capability) : false;
  const hasLegacyLogisticsAccess = module?.slug === 'logistica'
    && (hasFullAccess || hasAdminAccess || capSet.has('logistica_access'));
  // Vínculo institucional: responsável ou integrante da frente abre o módulo dela.
  const officialSlug = module ? resolveOfficialUnit(module.slug)?.entry.id ?? module.slug : undefined;
  const hasMembershipAccess = Boolean(
    module
    && !module.sensitive
    && memberUnitSlugs
    && (memberUnitSlugs.has(module.slug) || (officialSlug ? memberUnitSlugs.has(officialSlug) : false)),
  );
  // Sensitive modules (Financeiro Gerencial) require an explicit financial grant:
  // generic full access / gestor role is not enough.
  const hasSensitiveAccess = financialAccess === true;

  const canAccess = adminArea
    ? hasAdminAccess
    : module?.sensitive
      ? hasSensitiveAccess
      : hasAdminAccess || hasSpecificCapability || hasLegacyLogisticsAccess || hasMembershipAccess;

  // Listagem transversal: o cartão da frente aparece no portal, mas a entrada continua
  // exigindo acesso real. Nunca vale para a área administrativa.
  const canList = canAccess || Boolean(module && !adminArea && capSet.has(CROSS_COMMISSION_READ_CAPABILITY));

  return { canAccess, hasAdminAccess, canList };
}

export function useModuleAccess(module?: CommissionModule, adminArea = false) {
  const { capSet, hasFullAccess, isLoading: capsLoading } = useCapabilities();
  const { orgId, myRole, isLoading: orgLoading } = useCurrentOrg();
  const financial = useFinancialModuleAccess(orgId, Boolean(module?.sensitive) && !adminArea);
  const { memberUnitSlugs, isLoading: peopleLoading } = useCommissionPeople();
  const { canAccess, hasAdminAccess } = resolveModuleAccess(module, adminArea, {
    capSet,
    hasFullAccess,
    myRole,
    memberUnitSlugs,
    financialAccess: financial.canAccess,
  });

  return {
    canAccess,
    hasAdminAccess,
    isLoading: capsLoading || orgLoading || (!adminArea && peopleLoading) || financial.isLoading,
  };
}
