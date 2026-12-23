import assert from "node:assert/strict";
import { fresh, actor, uuid, unchanged } from "./local-db.mjs";
import { setup } from "./service.mjs";
const sql = await fresh({ inventory: process.env.T + "/inventory.json" });
try {
  const { c, admin, grant } = await setup(sql);
  await grant(1, "technical");
  const fixed = await unchanged(sql);
  const clock = performance.now();
  const base = (await admin.read("park")).data;
  assert(base.entities.length > 1500 && base.lots.length > 1460);
  assert(
    !/price|buyer|_sales|asking|cost|email|phone|contract|session|credential|token|commercial_notes|internal_notes|checkout|holder|cpf|cnpj/i.test(
      JSON.stringify(base),
    ),
  );
  console.log(
    "M01 geometry",
    base.entities.length,
    base.lots.length,
    base.reference,
    Math.round(performance.now() - clock),
    "ms",
  );
  const second = actor(sql, 4, c),
    denied = actor(sql, 3, c);
  await assert.rejects(denied.read("park"), { code: "42501" });
  const record = {
    label: "Acesso",
    sector: "Pavilhões",
    shape: "area",
    layer: "works",
    lot_id: uuid(501),
    accuracy: "visual",
    source: "Planta de teste",
    base_revision: base.revision,
    path: [
      [1, 1],
      [2, 1],
      [2, 3],
      [1, 3],
    ],
  };
  await assert.rejects(second.cmd("feature", record), { code: "42501" });
  await assert.rejects(
    admin.cmd("feature", {
      ...record,
      path: [
        [1, 1],
        [2, 2],
        [1, 2],
        [2, 1],
      ],
    }),
    /cruza/,
  );
  await assert.rejects(
    admin.cmd("feature", {
      ...record,
      path: [
        [0, 0],
        [0, 1],
        [0, 2],
      ],
    }),
    /área/,
  );
  await assert.rejects(
    admin.cmd("feature", {
      ...record,
      path: [
        [0, 0],
        [2, 0],
        [2, 0],
      ],
    }),
    /repetidos/,
  );
  await assert.rejects(
    admin.cmd("feature", {
      ...record,
      path: [
        [300, 0],
        [300, 1],
        [299, 1],
      ],
    }),
    /limites/,
  );
  const first = await admin.cmd("feature", record);
  const changed = {
    ...record,
    ...first,
    path: [
      [2, 1],
      [4, 1],
      [5, 3],
    ],
    reason: "Revisão",
  };
  const saved = await admin.cmd("feature", changed);
  const mark = (await second.read("layers")).data.features[0];
  assert.equal(saved.id, first.id);
  assert.equal(mark.version, 2);
  assert.deepEqual(mark.path, changed.path);
  assert.equal(mark.outdated, false);
  assert.equal(
    (await second.read("reference", { id: saved.id })).data.length,
    2,
  );
  await assert.rejects(admin.cmd("feature", changed), { code: "PT409" });
  await fixed();
  console.log(
    "M02 PASS insert, move, revision, stale rejection, second session",
  );
  // Change the upstream reference only in this dedicated fixture, as its owner.
  await sql`update map_projects set active_version=7 where id=${base.project}`;
  await sql`insert into map_lot_lineage values(fake(501),fake(502),'replaced')`;
  const updated = await unchanged(sql);
  assert.equal((await second.read("layers")).data.features[0].outdated, true);
  await assert.rejects(admin.cmd("feature", { ...changed, ...saved }), {
    code: "PT409",
  });
  const review = {
    ...changed,
    ...saved,
    confirmed: true,
    lot_id: uuid(502),
    base_revision: (await admin.read("base_revision")).data,
  };
  await assert.rejects(
    admin.cmd("reassociate", { ...review, lot_id: uuid(503) }),
    /linhagem/,
  );
  const next = await admin.cmd("reassociate", review);
  assert.equal(next.version, 3);
  assert.equal(
    (await second.read("layers")).data.features[0].lot_id,
    uuid(502),
  );
  await admin.cmd("archive_feature", { ...next, reason: "Fim" });
  assert.equal((await second.read("layers")).data.features.length, 0);
  assert.equal(
    (await second.read("reference", { id: saved.id })).data.length,
    3,
  );
  await updated();
  console.log("M02 PASS reassociation, lineage and archive");
} finally {
  await sql.end();
}
