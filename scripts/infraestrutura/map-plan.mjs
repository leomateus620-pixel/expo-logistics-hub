import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { actor, fresh, unchanged, privateInput } from "./local-db.mjs";
import { setup } from "./service.mjs";
import { mount } from "./networks.mjs";

const load = async (file) => JSON.parse(await readFile(file, "utf-8"));
const reference = await load(privateInput + "/registration.json");
const inventory = process.argv[2] ?? process.env.T + "/inventory.json";
// Mirror atlas/source.py. Use the actual park's amendments for the test rings
// without importing an occupancy snapshot or changing fixtures used by Gestão.
export async function geometry(file) {
  const view = await load(file);
  const ids = new Map(
    view.map_entities
      .filter((e) => e.classification === "SELLABLE_LOT" && !e.is_archived)
      .map((e) => [e.id, e.public_identifier]),
  );
  const lots = new Map(
    view.map_entity_geometries
      .filter((e) => ids.has(e.entity_id))
      .map((e) => [ids.get(e.entity_id), e.geometry]),
  );
  const path = "src/features/commercial-map/data/";
  for (const e of await load(path + "exporural2028/geometrias_lotes.json"))
    lots.set(e.public_identifier, e.geometry);
  for (const e of await load(path + "exporural2028October/lots.json")) {
    if (e.action === "archive") lots.delete(e.code);
    else lots.set(e.code, e.geometry);
  }
  const area = "EXPORURAL-AREA-56878";
  const amendment = (
    await load("scripts/exporural/official-2026-10-20/replay-data.json")
  ).before;
  lots.set(
    area,
    amendment.entities.find((e) => e.publicIdentifier === area).geometry,
  );
  lots.delete("Q-S-36");
  assert.equal(lots.size, 277);
  return Object.fromEntries(lots);
}

async function check(db) {
  const rings = await geometry(inventory);
  const { admin, c, grant } = await setup(db);
  await grant(1, "technical");
  const fixed = await unchanged(db);
  const base = (await admin.read("park")).data;
  const others = actor(db, 3, c);
  await assert.rejects(others.read("atlas"), { code: "42501" });
  await assert.rejects(
    admin.read("atlas", { drawing: "invalid" }),
    /Referência/,
  );
  const drawing = (await admin.read("atlas")).data;
  assert.equal(drawing.reference, base.reference);
  assert.equal(drawing.points.length, 480);
  assert.equal(drawing.routes.length, 35);
  const complementary = (await admin.read("atlas", { drawing: "A2" })).data;
  assert.equal(complementary.routes.length, 246);
  assert(complementary.points.some((p) => p.kind === "connection"));
  assert(complementary.routes.some((z) => z.mm > 0));
  assert.equal(
    drawing.points.filter((p) => p.kind === "transformer" && p.support).length,
    15,
  );
  assert(
    !/price|buyer|operator|email|phone|document|contract|occupancy|audit|credential/i.test(
      JSON.stringify(drawing),
    ),
  );
  for (const p of reference.points) {
    const registered = drawing.points.find((v) => v.code === p.code);
    assert.deepEqual(registered.xz, p.xz);
    assert.equal(registered.lot, p.lot ?? undefined);
  }
  for (const route of reference.routes)
    assert.deepEqual(
      drawing.routes.find((v) => v.code === "a0-" + route.seq).path,
      route.path,
    );
  console.log(
    "PASS A0 406 poles, 16 hydrants, 21 irrigation, 4 wells, 9 tanks, CORSAN, 3 symbols. 35 routes, 603 segments. A2 independent.",
  );
  const intersections = await db`with parcels as materialized (
  select k.key code,z.poly from jsonb_each(${db.json(rings)}::jsonb) k
   cross join lateral jsonb_array_elements(infra.lot_shapes(k.value)) z(poly)
 ), indexed as materialized (
  select l.*,box(point(min((v->>0)::numeric),min((v->>1)::numeric)),
   point(max((v->>0)::numeric),max((v->>1)::numeric))) bounds
   from parcels l cross join lateral jsonb_array_elements(l.poly->0) v group by l.code,l.poly
 )
 select distinct l.code,p.network from indexed l join infra.plan_segments s
  on box(point(s.x,s.z),point(s.end_x,s.end_z)) && l.bounds
 join infra.plan_elements p on p.code=s.code and p.project_id=s.project_id and p.base_reference=s.base_reference
 where infra.xz_clip(l.poly,s.x,s.z,s.end_x,s.end_z,null)->>'relation'='crossing'`;
  for (const [key, lots] of Object.entries(reference.intersections)) {
    assert.deepEqual(
      intersections
        .filter((p) => p.network === key)
        .map((p) => p.code)
        .sort(),
      lots,
    );
    console.log("M06 PASS", key, lots.length, "of 277 including edge touches");
  }
  const before = (await admin.read("layers")).data;
  assert.equal(before.objects.filter((o) => o.layer === "food").length, 55);
  await mount(admin);
  const after = (await admin.read("layers")).data;
  const modes = Object.fromEntries(
    after.links.filter((x) => x.mount).map((x) => [x.code, x.mount.mode]),
  );
  assert.deepEqual(modes, {
    "transformer-ref-002": "pole",
    "transformer-ref-003": "ground",
    "transformer-ref-001": "facade",
    "transformer-ref-004": "unconfirmed",
  });
  assert.equal(
    after.links.find((x) => x.code === "transformer-ref-002").mount.pole,
    "pole-ref-190",
  );
  assert.deepEqual((await admin.read("atlas")).data, drawing);
  assert(
    !/responsible|password|charge|name|contact|phone|commercial|cpf|cnpj|contract|transaction/i.test(
      JSON.stringify(after.links),
    ),
  );
  if (process.argv[3])
    await writeFile(
      process.argv[3],
      JSON.stringify({ base, drawing, rings, before, after }),
    );
  await fixed();
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh({ inventory });
  try {
    await check(db);
  } finally {
    await db.end();
  }
}
