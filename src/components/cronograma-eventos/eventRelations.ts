import type { CronogramaEvent } from "./types";

type EventRelations = Pick<
  CronogramaEvent,
  | "commission"
  | "commissionSlug"
  | "linkedCommissions"
  | "commissionsRel"
  | "owner"
  | "responsiblesRel"
>;

export interface EventRelationItem {
  key: string;
  label: string;
  isPrimary: boolean;
  isExternal?: boolean;
  hint?: string | null;
}

export interface CommissionItem extends EventRelationItem {
  id?: string | null;
  slug?: string | null;
}

/** All commissions linked to the event (primary first), with legacy fallback. */
export function getEventCommissionItems(
  event: EventRelations,
): CommissionItem[] {
  const links = event.commissionsRel ?? [];
  if (links.length === 0) {
    const legacy = event.linkedCommissions ?? [];
    const primary = legacy.find((link) =>
      event.commissionSlug
        ? link.slug === event.commissionSlug
        : link.name === event.commission,
    );
    const items = new Map<string, CommissionItem>();
    const add = (name?: string, slug?: string) => {
      const label = name?.trim() || slug?.trim();
      const key = slug || label;
      if (key && label && !items.has(key))
        items.set(key, { key, slug, label, isPrimary: false });
    };
    add(
      event.commission || primary?.name,
      event.commissionSlug || primary?.slug,
    );
    for (const link of legacy) add(link.name, link.slug);
    return [...items.values()];
  }
  return links
    .map((link, index) => ({
      key: link.commissionId ?? link.commissionSlug ?? `commission-${index}`,
      id: link.commissionId,
      slug: link.commissionSlug,
      label:
        link.commissionName?.trim() ||
        link.commissionSlug?.trim() ||
        "Comissão",
      isPrimary: Boolean(link.isPrimary),
    }))
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
}

/** All responsibles linked to the event (primary first), with legacy fallback. */
export function getEventResponsibleItems(
  event: EventRelations,
): EventRelationItem[] {
  const links = event.responsiblesRel ?? [];
  if (links.length === 0) {
    return event.owner
      ? [{ key: "legacy-responsible", label: event.owner, isPrimary: false }]
      : [];
  }
  const seen = new Set<string>();
  return links
    .filter((link) => {
      // Two people may have the same display name. Only collapse the same
      // persisted relationship or the same identified person in the same role.
      const identity = link.personId ? "person:" + link.personId : link.userId;
      const key =
        link.relationId ??
        (identity && JSON.stringify([identity, !!link.isPrimary, link.role]));
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((link, index) => ({
      key: link.personId
        ? `person:${link.personId}`
        : (link.userId ?? link.relationId ?? `external-${index}`),
      label: link.name?.trim() || "Responsável",
      isPrimary: Boolean(link.isPrimary),
      isExternal: link.responsibleType === "external" || !link.userId,
      hint: link.role ?? null,
    }))
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
}

/** Only the starred person is primary. An explicit role can name additional
 * co-responsibles without changing the meaning of historical guest links. */
export function splitEventResponsibles(event: EventRelations) {
  const [primary, ...others] = getEventResponsibleItems(event);
  const responsibles = primary
    ? [primary, ...others.filter((item) => item.hint === "Corresponsável")]
    : [];
  return {
    responsible: primary ?? null,
    responsibles,
    guests: others.filter((item) => item.hint !== "Corresponsável"),
  };
}
