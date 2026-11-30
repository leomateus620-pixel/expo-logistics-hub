import type { MapEntity } from '../types';
import { buildPavilionPlan, type CommercialPavilionModulePlan } from './pavilionPlanGeometry';
export * from './pavilionPlanGeometry';
import { PAVILION1_COMMERCIAL_REFERENCE } from '../data/pavilion1CommercialReference';
import { PAVILION12_COMMERCIAL_REFERENCE } from '../data/pavilion12CommercialReference';
import { PAVILION14_COMMERCIAL_REFERENCE } from '../data/pavilion14CommercialReference';
import {
  PAVILION3_COMMERCIAL_REFERENCE,
} from '../data/pavilion3CommercialReference';
import { PAVILION5_COMMERCIAL_REFERENCE } from '../data/pavilion5CommercialReference';
import { PAVILION8_COMMERCIAL_REFERENCE } from '../data/pavilion8CommercialReference';
import { PAVILION13_COMMERCIAL_REFERENCE } from '../data/pavilion13CommercialReference';
import { PAVILION7_COMMERCIAL_REFERENCE } from '../data/pavilion7CommercialReference';
import {
  COMMERCIAL_PAVILION_PUBLIC_IDENTIFIERS,
  type CommercialPavilionPublicIdentifier,
} from './commercialPavilions';

export const COMMERCIAL_PAVILION_MODULE_PLANS: Readonly<Record<CommercialPavilionPublicIdentifier, CommercialPavilionModulePlan>> = {
  B1: buildPavilionPlan(PAVILION1_COMMERCIAL_REFERENCE),
  B2: buildPavilionPlan(PAVILION14_COMMERCIAL_REFERENCE),
  B3: buildPavilionPlan(PAVILION12_COMMERCIAL_REFERENCE),
  B4: buildPavilionPlan(PAVILION8_COMMERCIAL_REFERENCE),
  B5: buildPavilionPlan(PAVILION13_COMMERCIAL_REFERENCE),
  B6: buildPavilionPlan(PAVILION3_COMMERCIAL_REFERENCE),
  B8: buildPavilionPlan(PAVILION5_COMMERCIAL_REFERENCE),
  B10: buildPavilionPlan(PAVILION7_COMMERCIAL_REFERENCE),
};

export function resolveCommercialPavilionModulePlan(
  entity: Pick<MapEntity, 'publicIdentifier'>,
): CommercialPavilionModulePlan | null {
  const publicIdentifier = entity.publicIdentifier.trim().toLocaleUpperCase('pt-BR');
  if (!COMMERCIAL_PAVILION_PUBLIC_IDENTIFIERS.includes(
    publicIdentifier as CommercialPavilionPublicIdentifier,
  )) {
    return null;
  }
  return COMMERCIAL_PAVILION_MODULE_PLANS[
    publicIdentifier as CommercialPavilionPublicIdentifier
  ];
}
