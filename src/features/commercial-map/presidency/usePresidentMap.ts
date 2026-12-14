import { isAccessRejection, isTemporaryAccessFailure } from '@/features/portal-auth/accessFailure';
import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { MAP_REFERENCE_HEIGHT, MAP_REFERENCE_WIDTH } from '../constants';
import { useCommercialMapStore } from '../state/useCommercialMapStore';
import { markCommercialMapStage } from '../utils/performanceDiagnostics';
import type { CommercialMapData, MapEntity } from '../types';
import { polygon, type ScopedInventory } from './access';
import { presentInventory } from './inventory';
import { usePresidentInventory, type PresidentOwner } from './usePresidentInventory';

const parkSchema = z.object({
  revision: z.string(),
  layers: z.array(z.object({ id: z.string(), key: z.string(), name: z.string(), color: z.string(),
    opacity: z.number(), visible: z.boolean(), sort: z.number() })),
  entities: z.array(z.object({ id: z.string(), identifier: z.string(), label: z.string(), classification: z.enum([
    'QUADRA','PAVILION','BUILDING','RESTAURANT','FOOD_AREA','RESTROOM','CHEMICAL_RESTROOM','GATE','PARKING','ROAD',
    'PEDESTRIAN_PATH','GREEN_AREA','TREE','WATER','ADMINISTRATION','SECURITY','EMERGENCY','SERVICE','ATTRACTION',
    'EVENT_VENUE','LIVESTOCK_AREA','RURAL_EXHIBITION','RESTRICTED_AREA','LANDMARK']),
    layer_id: z.string(), parent_id: z.string().nullable(), geometry: polygon.unwrap(),
    elevation: z.number(), height: z.number(), rotation: z.number() })),
});
type Park = z.infer<typeof parkSchema>;
const unchanged = z.object({ revision: z.string(), layers: z.null(), entities: z.null() });
export const presidentSceneKey = ({ scope, orgId, userId }: PresidentOwner) =>
  ['president-map', userId, orgId, scope.project_id, scope.commission_id, scope.slug].join('/');

export function buildPresidentScene(owner: PresidentOwner, inventory: ScopedInventory, park: Park): CommercialMapData {
  const { scope, orgId } = owner;
  const projectId = scope.project_id;
  const model = presentInventory(scope, inventory);
  const geography = new Map(park.entities.map(row => {
    const entity: MapEntity = {
      id: row.id, projectId, layerId: row.layer_id, parentEntityId: row.parent_id, publicIdentifier: row.identifier,
      name: row.label, classification: row.classification, segmentId: null, description: null, isArchived: false,
      isSellable: false, verificationStatus: 'VERIFIED', metadata: {}, geometry: {
        type: 'Polygon', coordinates: row.geometry.coordinates, id: null, rotation: row.rotation, extrusionHeight: row.height, elevation: row.elevation,
        geometryVersion: 0, calibrationVersion: null },
    };
    return [row.id, entity];
  }));
  const entities = new Map([...model.entities.values()].map(entity => {
    const context = geography.get(entity.id);
    return [entity.id, context ? { ...context, segmentId: scope.slug, name: entity.name } : entity];
  }));
  const lots = model.all.map(({ entity, lot }) => {
    if (lot.commercialUnit === 'FIXED_PACKAGE') {
      const anchor = entity.parentEntityId ?? entity.id;
      // A principal comercial pode ocupar a própria estrutura cartográfica.
      if (!entities.has(entity.id)) entities.set(entity.id, entity);
      return { ...lot, commercialPackageRole: 'PRINCIPAL' as const, commercialPackageAnchorEntityId: anchor };
    }
    const marker = entity.metadata.gastronomyMarkerPosition;
    const metadata = Array.isArray(marker)
      ? { ...entity.metadata, gastronomyMarkerPosition: [marker[0], 0, marker[1]] }
      : entity.metadata;
    entities.set(entity.id, { ...entity, metadata, isSellable: true,
      layerId: geography.get(entity.parentEntityId ?? '')?.layerId ?? entity.layerId });
    return lot;
  });
  return { source: 'database', sourceMessage: null, revision: inventory.revision, calibration: null,
    project: { id: projectId, orgId, name: 'Fenasoja 2028', description: null, coordinateSystem: 'LOCAL_NORMALIZED',
      referenceWidth: MAP_REFERENCE_WIDTH, referenceHeight: MAP_REFERENCE_HEIGHT, activeVersion: 1, isPublished: true, referenceRevision: null },
    layers: park.layers.map(row => ({ id: row.id, projectId, key: row.key, name: row.name, description: null,
      color: row.color, opacity: row.opacity, isVisible: row.visible, isLocked: true, sortOrder: row.sort })),
    entities: [...entities.values()], lots, parkContextEntities: [...geography.values()] };
}

export function usePresidentMap(owner: PresidentOwner) {
  const { scope, orgId, userId } = owner;
  const client = useQueryClient();
  const inventory = usePresidentInventory(owner);
  const sceneKey = presidentSceneKey(owner);
  const active = useCommercialMapStore(state => state.activeScopeKey);
  useEffect(() => () => {
    const scene = useCommercialMapStore.getState();
    if (scene.activeScopeKey === sceneKey) scene.activateScope(null, null);
  }, [sceneKey]);
  const queryKey = ['president-park', userId, orgId, scope.project_id, scope.commission_id, scope.slug];
  const park = useQuery({
    queryKey, queryFn: async ({ signal }) => {
      const previous = client.getQueryData<Park>(queryKey);
      const { data, error, status } = await supabase.rpc('president_map_park_context', {
        p_org_id: orgId, p_project_id: scope.project_id, p_slug: scope.slug, p_known_revision: (previous?.revision ?? null)!,
      }).abortSignal(signal);
      if (error) {
        if (isAccessRejection(error)) {
          void client.invalidateQueries({ queryKey: ['president-scopes', userId, orgId] });
          return null;
        }
        throw Object.assign(error, { status });
      }
      const result = z.union([unchanged, parkSchema]).parse(data);
      if (result.entities !== null && result.layers !== null) return result;
      if (previous && previous.revision === result.revision) return previous;
      throw new Error('Revisão da planta inconsistente.');
    }, gcTime: 0, staleTime: 0, retry: false, refetchInterval: 60_000, meta: { persist: false },
  });
  const geography = park.isError && !isTemporaryAccessFailure(park.error) ? undefined : park.data;
  const data = useMemo(() => inventory.data && geography
    ? buildPresidentScene(owner, inventory.data, geography) : undefined, [owner, inventory.data, geography]);
  useEffect(() => {
    if (!data) return;
    markCommercialMapStage('essential-data:ok');
    if (active === sceneKey) useCommercialMapStore.getState().initializeLayers(data.layers);
  }, [data, active, sceneKey]);
  return { data, dataUpdatedAt: inventory.dataUpdatedAt, error: inventory.error ?? park.error,
    isLoading: inventory.isLoading || park.isLoading, isError: inventory.isError || park.isError || inventory.data === null || park.data === null,
    isFetching: inventory.isFetching || park.isFetching, failureCount: Math.max(inventory.failureCount, park.failureCount),
    verifySearch: async () => {
      const result = await inventory.refetch({ cancelRefetch: false });
      return result.isSuccess && Boolean(result.data);
    },
    refetch: () => Promise.all([inventory.refetch(), park.refetch()]) };
}
