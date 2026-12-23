// Refresh only the rehearsal inventory with the non-personal geometry of the approved rural revision.
// This script has no database access and never imports the commercial sales or pricing history.
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { geometry } from "./map-plan.mjs";
import { uuid } from "./local-db.mjs";

const json = async (file) => JSON.parse(await readFile(file, "utf8"));

export async function refresh(file, out) {
  assert.notEqual(resolve(file), resolve(out));
  const original = await json(file);
  const expected = await geometry(file);
  const delta = (
    await json("scripts/exporural/official-2026-10-20/replay-data.json")
  ).after;
  const removed = [
    "Q-S-36",
    "RUA-UBIRETAMA-LATERAL-R55",
    "RUA-LESTE-EXPORURAL",
  ];
  const idToCode = new Map(
    delta.entities.map((e) => [e.id, e.publicIdentifier]),
  );
  const entities = new Map(
    original.map_entities
      .filter((e) => !removed.includes(e.public_identifier))
      .map((e) => [e.public_identifier, e]),
  );
  const remaining = new Set([...entities.values()].map((e) => e.id));
  const paths = new Map(
    original.map_entity_geometries
      .filter((e) => remaining.has(e.entity_id))
      .map((e) => [e.entity_id, e]),
  );
  const lots = new Map(
    original.commercial_lots
      .filter((e) => remaining.has(e.entity_id))
      .map((e) => [e.public_identifier, e]),
  );
  const project = original.map_projects.id;
  const copies = new Map(
    [...entities.values()].map((e) => [e.classification, e]),
  );
  const example = lots.get("Q-R-34");
  for (const [i, row] of delta.entities.entries()) {
    const { publicIdentifier: code, classification } = row;
    if (row.isArchived) continue;
    const old = entities.get(code) ?? copies.get(classification);
    assert(old, code);
    const id = entities.get(code)?.id ?? uuid(70000 + i);
    const parent = entities.get(idToCode.get(row.parentEntityId));
    const next = {
      ...old,
      id,
      project_id: project,
      parent_entity_id: parent?.id ?? old.parent_entity_id,
      public_identifier: code,
      name: row.name,
      metadata: row.metadata,
      is_sellable: row.isSellable,
    };
    entities.set(code, next);
    const shape = row.geometry;
    if (classification === "SELLABLE_LOT")
      assert.deepEqual(shape.coordinates, expected[code].coordinates);
    const source = paths.get(old.id);
    paths.set(id, {
      ...source,
      id: paths.get(id)?.id ?? uuid(71000 + i),
      entity_id: id,
      type: shape.type,
      coordinates: shape.coordinates,
      geometry: shape,
    });
  }
  for (const [i, row] of delta.lots.entries()) {
    if (row.archivedAt) continue;
    const { publicIdentifier: code } = row;
    const l = lots.get(code);
    lots.set(code, {
      ...(l ?? example),
      id: l?.id ?? uuid(72000 + i),
      entity_id: entities.get(code).id,
      public_identifier: code,
      block: row.block,
      lot_number: row.lotNumber,
      display_name: row.displayName,
      is_covered: row.isCovered,
      official_area_sqm: row.officialAreaSqm,
      calculated_area_sqm: row.calculatedAreaSqm,
    });
  }
  const mapped = [...entities.values()].filter(
    (e) => e.classification === "SELLABLE_LOT",
  );
  assert.deepEqual(
    mapped.map((e) => e.public_identifier).sort(),
    Object.keys(expected).sort(),
  );
  assert(
    mapped.every((e) => lots.get(e.public_identifier)?.entity_id === e.id),
  );
  // The old synthetic price list is keyed to different lots and areas.
  const view = {
    ...original,
    commercial_lot_pricing_2028: [],
    map_entities: [...entities.values()],
    map_entity_geometries: [...paths.values()],
    commercial_lots: [...lots.values()],
  };
  await writeFile(out, JSON.stringify(view));
  console.log(
    "PASS",
    mapped.length,
    "lots, geometry only. Current exterior in a separate QA inventory.",
  );
  return view;
}
if (import.meta.url === "file://" + process.argv[1])
  await refresh(process.argv[2], process.argv[3]);
