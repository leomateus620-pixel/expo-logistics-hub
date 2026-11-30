// Browser-only synthetic inventory. No production tokens, sales or logos.
import { writeFileSync } from 'node:fs';
import { OFFICIAL_REFERENCE_DATA as model } from '../../src/features/commercial-map/data/officialReference2026';
import { PUBLIC_MAP_AREAS } from '../../src/features/commercial-map/public/publicAreaRegistry';
import type { ParkLot, ParkShape } from '../../src/features/commercial-map/public/park/parkData';
const source = new Map(model.entities.map((entity) => [entity.id, entity]));
const approvals = new Map(
  PUBLIC_MAP_AREAS.filter((a) => a.pavilionIdentifier).map((a) => [a.pavilionIdentifier, a.slug]),
);
const names: Record<string, string> = {
  B12: 'Casa da Soja',
  C1: 'Centro de Eventos',
  F: 'Arena Sicredi - Icatu',
  D3: 'Mirante',
  B20: 'Praça das Nações',
};
const lots: ParkLot[] = [];
for (const entry of model.lots) {
  const entity = source.get(entry.entityId)!;
  const parent = entity.parentEntityId && source.get(entity.parentEntityId);
  let scope = parent && approvals.get(parent.publicIdentifier);
  if (!scope && entity.classification === 'SELLABLE_LOT') {
    // Fixture assignments only. The SQL suite separately exercises real membership.
    scope = ['R', 'S'].includes(entry.block!)
      ? 'exporural'
      : ['O', 'P', 'Q', 'T', 'U', 'V'].includes(entry.block!)
        ? 'espaco-automovel'
        : 'industria-comercio-servicos-externo';
  }
  if (!scope) continue;
  const n = lots.length;
  const sold = n % 7 === 0;
  lots.push({
    id: entry.id,
    entityId: entry.entityId,
    scope,
    cell: typeof entity.metadata.pavilionModuleKey === 'string' ? entity.metadata.pavilionModuleKey : undefined,
    publicIdentifier: entry.publicIdentifier,
    block: entry.block,
    lotNumber: entry.lotNumber,
    displayName: entry.displayName,
    levelLabel: null,
    officialAreaSqm: entry.officialAreaSqm,
    availability: sold ? 'SOLD' : n % 11 === 0 ? 'UNAVAILABLE' : 'AVAILABLE',
    buyerName: sold ? 'Empresa de demonstração' : null,
    buyerIdentityEligible: sold && !scope.startsWith('pavilhao-'),
    buyerTradeName: sold ? 'Empresa de demonstração' : null,
    buyerGroupKey: sold ? 'a'.repeat(64) : null,
    isCorner: false,
    isCovered: !!scope.startsWith('pavilhao-'),
    infrastructure: [],
    hasElectricity: true,
    hasWater: false,
    hasInternet: false,
    pricing: {
      resolutionStatus: 'OK',
      renovacaoPricePerSqm: 100,
      renovacaoTotal: 1000,
      renovacaoRuleLabel: null,
      segundaPricePerSqm: 110,
      segundaTotal: 1100,
      segundaRuleLabel: null,
    },
  });
}
const member = new Map(lots.map((l) => [l.entityId, l]));
const shape = (e: (typeof model.entities)[number]): ParkShape => ({
  id: e.id,
  code: e.publicIdentifier,
  scope: member.get(e.id)?.scope,
  kind: e.classification,
  rings: e.geometry.coordinates,
  height: e.geometry.extrusionHeight,
  elevation: e.geometry.elevation,
  rotation: e.geometry.rotation,
  parent: e.parentEntityId ?? undefined,
  roof: approvals.get(e.publicIdentifier),
  outline: e.metadata.renderMode === 'outline' || undefined,
  rural: e.metadata.areaCode === 'EXPORURAL',
  revised: String(e.metadata.geometryRevision ?? '').startsWith('2028-exporural-'),
  label:
    names[e.publicIdentifier] ??
    (['ROAD', 'PEDESTRIAN_PATH', 'QUADRA'].includes(e.classification) ? e.name : undefined),
});
const shapes = model.entities
  .filter((e) => e.classification !== 'INTERNAL_STAND' && !e.metadata.pavilionPublicIdentifier)
  .map(shape);
const interiors = Object.fromEntries(
  [...approvals].map(([code, slug]) => [
    slug,
    model.entities.filter((e) => e.publicIdentifier === code || member.get(e.id)?.scope === slug).map(shape),
  ]),
);
const inventories = Object.fromEntries(
  PUBLIC_MAP_AREAS.map((area) => {
    const rows = lots.filter((l) => l.scope === area.slug),
      ids = new Set(rows.map((l) => l.entityId));
    return [
      area.slug,
      {
        scope: {
          ...area,
          lotCount: rows.length,
          officialAreaSqm: rows.reduce((sum, l) => sum + (l.officialAreaSqm ?? 0), 0),
        },
        entities: model.entities.filter((e) => ids.has(e.id) || e.publicIdentifier === area.pavilionIdentifier),
        project: model.project,
        layers: model.layers,
        lots: rows,
        revision: 'synthetic',
      },
    ];
  }),
);
writeFileSync(
  process.argv[2] ?? '/tmp/park-fixture.json',
  JSON.stringify({
    lots,
    shapes,
    interiors,
    inventories,
    context: {
      projectId: model.project.id,
      layers: model.layers,
      entities: model.entities.filter(
        (e) => !e.metadata.pavilionPublicIdentifier && e.classification !== 'INTERNAL_STAND',
      ),
    },
  }),
);
console.log(Object.fromEntries(Object.entries(inventories).map(([key, i]) => [key, i.lots.length])));
