import type { CommercialLot, MapEntity } from '../types';
import { COMMERCIAL_PAVILION_DEFINITIONS, resolveCommercialPavilionDefinition } from '../utils/commercialPavilions';
import { FENASOJA_RESTAURANT_PRESENTATION_NAME } from '../utils/fenasojaRestaurant';
import { aggregateDashboardRecords } from '../dashboard/commercialDashboardAnalytics';
import type { DashboardLotRecord } from '../dashboard/commercialDashboardTypes';
import type { PresidentScope, ScopedContext, ScopedInventory, ScopedLot } from './access';

function mapEntity(scope: PresidentScope, id: string, identifier: string, label: string,
  geometry: ScopedLot['geometry'], classification: MapEntity['classification'], parent: string | null, moduleKey?: string | null): MapEntity {
  return {
    id, publicIdentifier: identifier, name: label, projectId: scope.project_id, segmentId: scope.slug,
    parentEntityId: parent, classification, layerId: '', description: null, isArchived: false,
    verificationStatus: 'VERIFIED', isSellable: Boolean(parent), segmentSource: 'database',
    metadata: moduleKey ? { pavilionModuleKey: moduleKey } : {},
    geometry: { type: 'Polygon', coordinates: geometry?.coordinates ?? [], id: null, elevation: 0,
      extrusionHeight: 0, rotation: 0, geometryVersion: 0, calibrationVersion: null },
  };
}

// The map renderer also serves management screens. Its optional business data
// is never fetched by a presidency and never enters the authenticated response.
function mapLot(row: ScopedLot): CommercialLot {
  return {
    id: row.id, entityId: row.entity_id, publicIdentifier: row.identifier, lotNumber: row.number,
    displayName: row.label, status: row.status, block: row.block, officialAreaSqm: row.area,
    commercialUnit: row.unit, levelLabel: null, description: null, archivedAt: null,
    calculatedAreaSqm: null, areaValidationStatus: 'UNVALIDATED', frontageMeters: null, depthMeters: null,
    pricingMode: 'NOT_FOR_SALE', basePrice: null, pricePerSqm: null, askingPrice: null, minimumPrice: null,
    infrastructure: [], hasElectricity: false, hasWater: false, hasInternet: false, isCorner: false,
    isCovered: false, accessibilityNotes: null, commercialNotes: null, internalNotes: null,
    currentBuyer: null, reservationExpiresAt: null, saleDate: null, salespersonName: null,
    activeContractNumber: null, createdBy: null, updatedBy: null, createdAt: null, updatedAt: null,
  };
}

export function presentInventory(scope: PresidentScope, inventory: ScopedInventory) {
  const contexts = new Map(inventory.contexts.map(ctx => [ctx.id, ctx]));
  const entities = new Map(inventory.contexts.map(ctx => [ctx.id, mapEntity(scope, ctx.id, ctx.identifier, contextLabel(ctx),
    ctx.geometry, ctx.kind === 'pavilion' ? 'PAVILION' : ctx.kind === 'block' ? 'QUADRA' : 'BUILDING', null)]));
  const groups = new Map<string, DashboardLotRecord[]>();
  const byLot = new Map<string, DashboardLotRecord>();
  const byEntity = new Map<string, DashboardLotRecord>();
  const add = (id: string, record: DashboardLotRecord) => {
    const group = groups.get(id);
    if (group) group.push(record); else groups.set(id, [record]);
  };
  for (const row of inventory.lots) {
    if (byLot.has(row.id)) continue;
    const group = row.group_id && contexts.get(row.group_id);
    const parent = row.group_id ? entities.get(row.group_id) : undefined;
    const pavilion = group && group.kind === 'pavilion' ? parent ?? null : null;
    const foodStructure = group && group.kind === 'structure' ? parent : undefined;
    const entity = mapEntity(scope, row.entity_id, row.identifier, row.label, row.geometry,
      pavilion ? 'INTERNAL_STAND' : foodStructure ? 'FOOD_POINT' : 'SELLABLE_LOT', row.group_id, row.module_key);
    if (row.marker) entity.metadata.gastronomyMarkerPosition = row.marker;
    const record: DashboardLotRecord = { entity, lot: mapLot(row), pavilion, foodStructure,
      value: null, officialAreaSqm: row.area != null && row.area > 0 ? row.area : null,
      classificationIssue: null, blockCode: row.block, segmentId: scope.slug,
      category: pavilion ? 'internal' : foodStructure ? 'food' : 'external' };
    byLot.set(row.id, record);
    byEntity.set(entity.id, record);
    if (row.group_id) add(row.group_id, record);
    if (record.category === 'external') add('external', record);
  }
  const all = [...byLot.values()];
  const pavilions = Object.values(COMMERCIAL_PAVILION_DEFINITIONS).sort((a, b) => a.pavilionNumber - b.pavilionNumber)
    .map(definition => {
      const entity = [...entities.values()].find(item => item.classification === 'PAVILION' && resolveCommercialPavilionDefinition(item) === definition) ?? null;
      return { definition, entity, ...aggregateDashboardRecords(groups.get(entity?.id ?? '') ?? []) };
    });
  return { contexts, entities, groups, byLot, byEntity, all, pavilions, overall: aggregateDashboardRecords(all) };
}
export const contextLabel = (ctx: ScopedContext) => ctx.kind === 'pavilion'
  ? resolveCommercialPavilionDefinition({ publicIdentifier: ctx.identifier })?.officialName ?? ctx.label : ctx.kind === 'structure' && ctx.identifier === 'C2' ? FENASOJA_RESTAURANT_PRESENTATION_NAME : ctx.label;
