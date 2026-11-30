import { buildPavilionPlan, type CommercialPavilionModulePlan } from './pavilionPlanGeometry';
import type { CommercialPavilionPublicIdentifier } from './commercialPavilions';

const loaders = {
  B1: () =>
    import('../data/pavilion1CommercialReference').then((m) => buildPavilionPlan(m.PAVILION1_COMMERCIAL_REFERENCE)),
  B2: () =>
    import('../data/pavilion14CommercialReference').then((m) => buildPavilionPlan(m.PAVILION14_COMMERCIAL_REFERENCE)),
  B3: () =>
    import('../data/pavilion12CommercialReference').then((m) => buildPavilionPlan(m.PAVILION12_COMMERCIAL_REFERENCE)),
  B4: () =>
    import('../data/pavilion8CommercialReference').then((m) => buildPavilionPlan(m.PAVILION8_COMMERCIAL_REFERENCE)),
  B5: () =>
    import('../data/pavilion13CommercialReference').then((m) => buildPavilionPlan(m.PAVILION13_COMMERCIAL_REFERENCE)),
  B6: () =>
    import('../data/pavilion3CommercialReference').then((m) => buildPavilionPlan(m.PAVILION3_COMMERCIAL_REFERENCE)),
  B8: () =>
    import('../data/pavilion5CommercialReference').then((m) => buildPavilionPlan(m.PAVILION5_COMMERCIAL_REFERENCE)),
  B10: () =>
    import('../data/pavilion7CommercialReference').then((m) => buildPavilionPlan(m.PAVILION7_COMMERCIAL_REFERENCE)),
} satisfies Record<CommercialPavilionPublicIdentifier, () => Promise<CommercialPavilionModulePlan>>;

// Only immutable plans are shared. Inventory, authorizations and selections stay
// with their own publication. A rejected import can be retried after reconnecting.
const loaded = new Map<string, CommercialPavilionModulePlan>();
const pending = new Map<string, Promise<CommercialPavilionModulePlan>>();
const errors = new Map<string, unknown>();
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
        .then((result) => {
          loaded.set(identifier, result);
          return result;
        })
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
  if (errors.has(identifier)) throw errors.get(identifier);
  const plan = loaded.get(identifier);
  if (plan) return plan;
  throw loadPavilionPlan(identifier);
}
