import { buildPavilionPlan, type CommercialPavilionModulePlan, type OfficialCommercialPavilionReference } from './pavilionPlanGeometry';
import type { CommercialPavilionPublicIdentifier } from './commercialPavilions';

const loaders = {
  B1: () =>
    import('../data/pavilion1CommercialReference').then((m) => getOrBuildPavilionPlan(m.PAVILION1_COMMERCIAL_REFERENCE)),
  B2: () =>
    import('../data/pavilion14CommercialReference').then((m) => getOrBuildPavilionPlan(m.PAVILION14_COMMERCIAL_REFERENCE)),
  B3: () =>
    import('../data/pavilion12CommercialReference').then((m) => getOrBuildPavilionPlan(m.PAVILION12_COMMERCIAL_REFERENCE)),
  B4: () =>
    import('../data/pavilion8CommercialReference').then((m) => getOrBuildPavilionPlan(m.PAVILION8_COMMERCIAL_REFERENCE)),
  B5: () =>
    import('../data/pavilion13CommercialReference').then((m) => getOrBuildPavilionPlan(m.PAVILION13_COMMERCIAL_REFERENCE)),
  B6: () =>
    import('../data/pavilion3CommercialReference').then((m) => getOrBuildPavilionPlan(m.PAVILION3_COMMERCIAL_REFERENCE)),
  B8: () =>
    import('../data/pavilion5CommercialReference').then((m) => getOrBuildPavilionPlan(m.PAVILION5_COMMERCIAL_REFERENCE)),
  B10: () =>
    import('../data/pavilion7CommercialReference').then((m) => getOrBuildPavilionPlan(m.PAVILION7_COMMERCIAL_REFERENCE)),
} satisfies Record<CommercialPavilionPublicIdentifier, () => Promise<CommercialPavilionModulePlan>>;

// Only immutable plans are shared. Inventory, authorizations and selections stay
// with their own publication. A rejected import can be retried after reconnecting.
const loaded = new Map<string, CommercialPavilionModulePlan>();
const pending = new Map<string, Promise<CommercialPavilionModulePlan>>();
const errors = new Map<string, unknown>();
// Management imports the official plans with the details panel. The 3D scene
// reads the very same objects; opening a roof never suspends an admitted park.
export function getOrBuildPavilionPlan(reference: OfficialCommercialPavilionReference) {
  const existing = loaded.get(reference.publicIdentifier);
  if (existing) return existing;
  const plan = buildPavilionPlan(reference);
  loaded.set(reference.publicIdentifier, plan);
  return plan;
}

export function loadPavilionPlan(identifier: string): Promise<CommercialPavilionModulePlan> {
  if (!Object.prototype.hasOwnProperty.call(loaders, identifier))
    return Promise.reject(new Error('Planta indisponível'));
  const plan = loaded.get(identifier);
  if (plan) return Promise.resolve(plan);
  errors.delete(identifier);
  if (!pending.has(identifier))
    pending.set(
      identifier,
      loaders[identifier as CommercialPavilionPublicIdentifier]()
        .catch((error) => {
          errors.set(identifier, error);
          throw error;
        })
        .finally(() => pending.delete(identifier)),
    );
  return pending.get(identifier)!;
}
export function readPavilionPlan(identifier: string): CommercialPavilionModulePlan | null {
  if (!Object.prototype.hasOwnProperty.call(loaders, identifier)) return null;
  const plan = loaded.get(identifier);
  if (plan) return plan;
  if (errors.has(identifier)) throw errors.get(identifier);
  throw loadPavilionPlan(identifier);
}
