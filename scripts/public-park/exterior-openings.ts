// Extract only structural openings used by native pavilion facades. No cells,
// modules, companies or inventories belong to the exterior renderer.
import { writeFileSync } from 'node:fs';
import { COMMERCIAL_PAVILION_MODULE_PLANS } from '../../src/features/commercial-map/utils/commercialPavilionModules';
const entries = Object.entries(COMMERCIAL_PAVILION_MODULE_PLANS).map(([id, plan]) => {
  const wallAccesses = plan.wallAccesses.filter((a) => a.structuralOpening !== false);
  const corridors = plan.corridors.filter((c) => wallAccesses.some((a) => 'corridorId' in a && a.corridorId === c.id));
  return [id, { projection: plan.projection, corridors, wallAccesses }];
});
writeFileSync(
  'src/features/commercial-map/data/pavilionExteriorOpenings.json',
  JSON.stringify(Object.fromEntries(entries), null, 2) + '\n',
);
