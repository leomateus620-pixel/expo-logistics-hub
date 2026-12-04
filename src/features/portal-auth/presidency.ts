import type { OrgUnit } from '@/lib/org-units';
import { resolveOfficialUnit } from '@/modules/commissions/officialCommissionCatalog';
import type { CommissionModule } from '@/modules/commissions/commissionRegistry';

export interface PresidencyDestination {
  kind?: 'module' | 'dashboard';
  unitId: string;
  name: string;
  module: CommissionModule;
  path: string;
}

export function presidencyDestinations(
  units: OrgUnit[],
  userId: string,
  orgRole: string | null,
  destination: (module: CommissionModule) => string | undefined,
): PresidencyDestination[] {
  if (orgRole === 'admin') return [];

  const seen = new Set<string>();
  const eligible: PresidencyDestination[] = [];
  for (const unit of units) {
    if (!unit.isOfficial || unit.isLegacy || (unit.type !== 'comissao' && unit.type !== 'assessoria')) continue;
    const official = resolveOfficialUnit(unit.slug);
    if (!official || official.entry.type !== unit.type || seen.has(official.entry.id)) continue;

    // The official roster stores the unit lead as 'principal' and shared chairs
    // as 'copresidente'. The separate is_primary flag only controls display.
    const chair = unit.responsibles.some((person) => person.personId && person.userId === userId
      && person.responsibleType === 'pessoa'
      && (person.relationshipRole === 'principal' || person.relationshipRole === 'copresidente'));
    if (!chair) continue;

    const path = destination(official.module);
    if (!path) continue;
    seen.add(official.entry.id);
    eligible.push({ unitId: official.entry.id, name: unit.name, module: official.module, path });
  }
  return eligible;
}
