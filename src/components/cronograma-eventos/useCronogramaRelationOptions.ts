import { useMemo } from 'react';
import { useOrgCommissions } from '@/hooks/useOrgCommissions';
import { useOrgMembers } from '@/hooks/useOrgMembers';
import { resolveOfficialMembers } from '@/lib/memberIdentity';
import {
  normalizeSearchTerm,
  orgUnitGroupLabel,
  orgUnitHint,
  responsibleRoleLabel,
  selectableOrgUnits,
} from '@/lib/org-units';
import { resolveOrgUnitIdentity } from './org-unit-identity';
import type { RelationalOption, RelationalSelection } from './RelationalMultiSelect';
import type {
  CronogramaEventCommissionLink,
  CronogramaEventResponsibleLink,
} from './types';

export interface CronogramaRelationMember {
  user_id?: string | null;
  nome_exibicao?: string | null;
  cargo?: string | null;
  role?: string | null;
  commission_nome?: string | null;
  is_active?: boolean | null;
  is_core_team?: boolean | null;
}

export function commissionLinksToSelections(
  links: CronogramaEventCommissionLink[] | undefined,
): RelationalSelection[] {
  return (links ?? []).map((link) => ({
    id: link.commissionId ?? `slug:${link.commissionSlug ?? link.commissionName ?? 'sem-vinculo'}`,
    label: link.commissionName ?? link.commissionSlug ?? 'Comissão',
    hint: link.commissionSlug ?? undefined,
    isPrimary: link.isPrimary ?? false,
  }));
}

export function responsibleLinksToSelections(
  links: CronogramaEventResponsibleLink[] | undefined,
): RelationalSelection[] {
  return (links ?? []).map((link) => ({
    id: link.personId ? `person:${link.personId}` : link.userId ?? `external:${(link.name ?? '').toLocaleLowerCase('pt-BR')}`,
    label: link.name ?? 'Responsável',
    hint: link.role ?? (link.responsibleType === 'external' ? 'Externo' : 'Membro'),
    isPrimary: link.isPrimary ?? false,
  }));
}

export function selectionsToCommissionLinks(
  selections: RelationalSelection[],
  options: Array<{ id: string; nome: string; slug: string }>,
): CronogramaEventCommissionLink[] {
  return selections.map((selection) => {
    const option = options.find((item) => item.id === selection.id);
    return {
      commissionId: option?.id ?? (selection.id.startsWith('slug:') ? null : selection.id),
      commissionSlug: option?.slug ?? selection.hint ?? null,
      commissionName: option?.nome ?? selection.label,
      isPrimary: selection.isPrimary ?? false,
    };
  });
}

export function selectionsToResponsibleLinks(
  selections: RelationalSelection[],
): CronogramaEventResponsibleLink[] {
  return selections.map((selection) => {
    const isPerson = selection.id.startsWith('person:');
    const isExternal = isPerson || selection.id.startsWith('external:') || selection.id.startsWith('custom:') || selection.id.startsWith('legacy:');
    return {
      personId: isPerson ? selection.id.slice(7) : null,
      userId: isExternal ? null : selection.id,
      name: selection.label,
      role: selection.hint ?? null,
      isPrimary: selection.isPrimary ?? false,
      responsibleType: isExternal ? 'external' : 'member',
    };
  });
}

/**
 * Reconciles free-typed responsible entries with real options and drops duplicates
 * so the same person is never linked twice under different ids.
 */
export function reconcileResponsibleSelections(
  next: RelationalSelection[],
  options: RelationalOption[],
): RelationalSelection[] {
  // A name is not an identity: never merge homonyms or promote typed text to an account.
  const seen = new Set<string>();
  return next.filter(selection => {
    if (seen.has(selection.id)) return false;
    seen.add(selection.id);
    return true;
  });
}

/** Official commission/assessoria options, keeping already linked units selectable. */
export function buildCommissionOptions(
  units: ReturnType<typeof useOrgCommissions>['units'],
  linkedUnitIds: string[] = [],
): RelationalOption[] {
  const selectable = selectableOrgUnits(units, linkedUnitIds);
  // CCPF (conselho) is its own category and always leads the list.
  const ordered = [
    ...selectable.filter((unit) => unit.type === 'conselho'),
    ...selectable.filter((unit) => unit.type !== 'conselho'),
  ];
  return ordered.map((unit) => {
    const identity = resolveOrgUnitIdentity(unit);
    return {
      id: unit.id,
      label: unit.name,
      // `hint` participates in the existing persistence fallback; preserve it byte-for-byte.
      hint: orgUnitHint(unit),
      description: orgUnitHint(unit),
      context: unit.isLegacy ? 'Registro histórico' : 'Área institucional oficial',
      searchText: unit.responsibles.map((person) => person.displayName).join(' '),
      group: orgUnitGroupLabel(unit.type),
      identityId: identity?.id,
      identityKind: identity?.kind ?? (unit.type === 'conselho' || unit.type === 'assessoria' ? unit.type : 'comissao'),
    };
  });
}

/**
 * Single source of truth for the official commission/assessoria and responsible
 * option lists used by the event form and the subevent plan builder.
 */
export function useCronogramaRelationOptions(linkedUnitIds: string[] = []) {
  const {
    units,
    commissions,
    isLoading: commissionsLoading,
    error: commissionsError,
  } = useOrgCommissions();
  const {
    members,
    loginMembers,
    isLoading: membersLoading,
    isLoadingLoginMembers,
    error: membersError,
    loginMembersError,
  } = useOrgMembers();

  const linkedSignature = linkedUnitIds.join('|');

  const commissionOptions = useMemo<RelationalOption[]>(
    () => buildCommissionOptions(units, linkedSignature ? linkedSignature.split('|') : []),
    [units, linkedSignature],
  );

  const responsibleOptions = useMemo<RelationalOption[]>(() => buildInstitutionalPersonOptions(units, loginMembers as CronogramaRelationMember[]), [units,loginMembers]);

  return {
    units,
    commissions,
    members,
    loginMembers,
    commissionOptions,
    responsibleOptions,
    commissionsLoading,
    commissionsError,
    membersLoading: membersLoading || isLoadingLoginMembers,
    membersError: membersError || loginMembersError,
  };
}

const PRESIDENCY_GROUP = 'Presidência';
const SYSTEM_MEMBERS_GROUP = 'Membros do sistema';
const CENTRAL_COMMISSION_SLUG = 'central';

/** 0 = presidente, 1 = vice; null for every other role (honorary titles included). */
export function presidencyRank(cargo: string | null | undefined): number | null {
  const value = normalizeSearchTerm(cargo);
  if (value.startsWith('presidente fenasoja')) return 0;
  if (value.startsWith('vice presidente fenasoja')) return 1;
  return null;
}

type OrgUnitList = ReturnType<typeof useOrgCommissions>['units'];
type OrgUnitItem = OrgUnitList[number];

/** Institutional tier of a unit: CCPF, Comissão Central, comissões, assessorias, others. */
function unitTier(unit: OrgUnitItem): { tier: number; group: string; bulkGroup: string } {
  if (unit.type === 'conselho') return { tier: 1, group: 'CCPF', bulkGroup: 'CCPF' };
  if (unit.type === 'comissao' && unit.slug === CENTRAL_COMMISSION_SLUG) return { tier: 2, group: unit.name, bulkGroup: unit.name };
  if (unit.type === 'comissao') return { tier: 3, group: unit.name, bulkGroup: 'Comissões' };
  if (unit.type === 'assessoria') return { tier: 4, group: unit.name, bulkGroup: 'Assessorias' };
  return { tier: 5, group: unit.name, bulkGroup: 'Outras áreas' };
}

/**
 * People in institutional order: presidência, CCPF, Comissão Central, comissões and
 * assessorias (each by unit name), then system accounts. Deduplicates only by the
 * persisted person ID or a verified account relationship; a person linked to several
 * units is listed once, under the highest one.
 */
export function buildInstitutionalPersonOptions(units: OrgUnitList, loginMembers: CronogramaRelationMember[] = []): RelationalOption[] {
  const cargoByUser = new Map<string, string>();
  for (const m of loginMembers) if (m.user_id && m.cargo) cargoByUser.set(m.user_id, m.cargo);

  const orderedUnits = units
    .map((unit) => ({ unit, ...unitTier(unit) }))
    .sort((a, b) => a.tier - b.tier
      || Number(a.unit.isLegacy) - Number(b.unit.isLegacy)
      || a.unit.name.localeCompare(b.unit.name, 'pt-BR', { sensitivity: 'base' })
      || a.unit.id.localeCompare(b.unit.id));

  interface Entry { label: string; userId: string | null; units: Set<string>; roles: Set<string>; tier: number; group: string; bulkGroup: string; position: number }
  const people = new Map<string, Entry>();
  const seenUsers = new Set<string>();
  let position = 0;
  for (const { unit, tier, group, bulkGroup } of orderedUnits) {
    // Stable: the unit's president (principal) leads, the rest keep the registered order.
    const responsibles = unit.responsibles
      .filter((p) => p.responsibleType === 'pessoa')
      .map((p, index) => ({ p, index }))
      .sort((a, b) => Number(b.p.isPrimary || b.p.relationshipRole === 'principal') - Number(a.p.isPrimary || a.p.relationshipRole === 'principal') || a.index - b.index);
    for (const { p } of responsibles) {
      const id = p.personId ? `person:${p.personId}` : p.userId ?? `legacy:${p.id}`;
      const role = responsibleRoleLabel(p.relationshipRole);
      const existing = people.get(id);
      if (existing) { existing.units.add(unit.name); existing.roles.add(role); }
      else {
        position += 1;
        people.set(id, { label: p.displayName, userId: p.userId, units: new Set([unit.name]), roles: new Set([role]), tier, group, bulkGroup, position });
      }
      if (p.userId) seenUsers.add(p.userId);
    }
  }

  // `hint` is persisted as the link role: keep unit names in the registry order, as before.
  const registryOrder = new Map(units.map((unit, index) => [unit.name, index]));
  const ranked: Array<{ option: RelationalOption; tier: number; position: number }> = [...people].map(([id, p]) => {
    const unitNames = [...p.units].sort((x, y) => (registryOrder.get(x) ?? 0) - (registryOrder.get(y) ?? 0));
    const presidency = p.userId ? presidencyRank(cargoByUser.get(p.userId)) : null;
    const group = presidency === null ? p.group : PRESIDENCY_GROUP;
    return {
      option: { id, label: p.label, hint: unitNames.join(' · '), description: [...p.roles].join(' · '), context: unitNames.join(' · '), searchText: [...unitNames, ...p.roles].join(' '), group, bulkGroup: presidency === null ? p.bulkGroup : PRESIDENCY_GROUP },
      tier: presidency === null ? p.tier : 0,
      position: presidency ?? p.position,
    };
  });
  for (const m of loginMembers) {
    if (!m.user_id || !m.nome_exibicao || seenUsers.has(m.user_id)) continue;
    seenUsers.add(m.user_id);
    const presidency = presidencyRank(m.cargo);
    const group = presidency === null ? SYSTEM_MEMBERS_GROUP : PRESIDENCY_GROUP;
    ranked.push({
      option: { id: m.user_id, label: m.nome_exibicao, hint: m.cargo ?? undefined, context: m.commission_nome ?? 'Membro do sistema', group, bulkGroup: group },
      tier: presidency === null ? 6 : 0,
      position: presidency ?? 0,
    });
  }
  return ranked
    .sort((a, b) => a.tier - b.tier || a.position - b.position
      || a.option.label.localeCompare(b.option.label, 'pt-BR') || a.option.id.localeCompare(b.option.id))
    .map((item) => item.option);
}
