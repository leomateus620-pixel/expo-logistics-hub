// Loopback-only PostgREST fixture shared by both management builds.
// Generate from the same official source used by scripts/public-park/fixtures.ts.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { OFFICIAL_REFERENCE_DATA as park } from '../../src/features/commercial-map/data/officialReference2026';

function columns(row: object) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [
    key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase()), value,
  ]));
}
const tables = {
  map_projects: { ...columns(park.project), org_id: '00000000-0000-4000-8000-000000000102', is_published: true },
  map_calibrations: null,
  map_layers: park.layers.map(layer => ({ ...columns(layer), layer_key: layer.key })),
  map_entities: park.entities.map(({ geometry, ...entity }) => columns(entity)),
  map_entity_geometries: park.entities.map(({ id, geometry }) => ({
    ...columns(geometry), id: id + '/geometry', entity_id: id, version: geometry.geometryVersion,
    geometry: { type: geometry.type, coordinates: geometry.coordinates },
  })),
  map_segments: [],
  commercial_lots: park.lots.map((lot, index) => ({
    ...columns(lot),
    status: index % 7 === 0 ? 'SOLD' : index % 11 === 0 ? 'BLOCKED' : index % 5 === 0 ? 'SALE_OPEN' : 'AVAILABLE',
  })),
  commercial_lot_pricing_2028: park.lots.map(lot => ({
    lot_id: lot.id, entity_id: lot.entityId, public_identifier: lot.publicIdentifier, official_area_sqm: lot.officialAreaSqm,
    resolution_status: 'OK', renovacao_total: 1000, segunda_total: 1100,
  })),
  commercial_map_revision: 'render-review-fixture-1',
};
// Real route hooks skip pricing/history for reference IDs. Give each synthetic
// cadastral identity a stable UUID and preserve all of its foreign keys.
const ids = new Map<string, string>();
function persistedFixtureId(value: string) {
  const digest = createHash('sha256').update(value).digest('hex');
  return [digest.slice(0, 8), digest.slice(8, 12), '4' + digest.slice(13, 16),
    'a' + digest.slice(17, 20), digest.slice(20, 32)].join('-');
}
for (const value of [park.project.id, ...park.layers.map(l => l.id), ...park.entities.map(e => e.id), ...park.lots.map(l => l.id)]) {
  ids.set(value, persistedFixtureId(value));
}
writeFileSync(process.argv[2], JSON.stringify(tables, (_key, value) => typeof value === 'string' ? ids.get(value) ?? value : value));
