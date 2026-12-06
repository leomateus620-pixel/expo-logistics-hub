import { HYDROLOGICAL_NODES, HYDROLOGICAL_PIPE_SEGMENTS } from '../data/hydrologicalInfrastructure';
import type { MapEntity } from '../types';
import { selectCommercialHydrologicalInfrastructureForScene } from './hydrologicalInfrastructure';

export function selectSceneHydrology(entities: readonly MapEntity[]) {
  return selectCommercialHydrologicalInfrastructureForScene(HYDROLOGICAL_NODES, HYDROLOGICAL_PIPE_SEGMENTS, entities);
}
