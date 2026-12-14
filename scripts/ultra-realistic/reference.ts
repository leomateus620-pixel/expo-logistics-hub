/** Produce a planar exclusion mask from the same indexed triangles used by
 * the product. No database, controller, render pass or geographic tracing.
 * Shared pavement remains registered even when the city data is refreshed.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BufferGeometry } from 'three';
import { buildTerritoryRoadGeometry } from '../../src/features/commercial-map/utils/territorialRoadGeometry';
import { PARK_ACCESS_INFRASTRUCTURE_INPUT } from '../../src/features/commercial-map/utils/parkAccessSpatialPlanAdapter';
import { buildParkAccessRenderModel } from '../../src/features/commercial-map/utils/parkAccessInfrastructure';
import { COMMERCIAL_MAP_SPATIAL_BOUNDS } from '../../src/features/commercial-map/data/commercialMapSpatialBounds';

const nearBounds = COMMERCIAL_MAP_SPATIAL_BOUNDS.nearContextBounds;

function faces(g: BufferGeometry | null | undefined) {
  if (!g) return [];
  const { index, attributes: { position: p } } = g;
  const result = [];
  for (let i=0;i<(index?.count ?? p.count);i+=3) {
    const points = [i,i+1,i+2].map(k => {
      const a = index ? index.getX(k) : k;
      return [p.getX(a),p.getZ(a)];
    });
    result.push(points);
  }
  return result;
}

const roads = buildTerritoryRoadGeometry();
const approaches = buildParkAccessRenderModel(PARK_ACCESS_INFRASTRUCTURE_INPUT).geometries;
writeFileSync(join(process.argv[2],'approaches.json'),JSON.stringify({
  approaches: faces(approaches.asphalt),
  streets: faces(roads.pavement).concat(faces(roads.unpaved)),
  near: nearBounds,
}));
