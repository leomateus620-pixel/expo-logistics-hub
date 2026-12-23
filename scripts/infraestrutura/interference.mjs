import assert from "node:assert/strict";
import { fresh, actor, uuid, unchanged, park } from "./local-db.mjs";
import { setup } from "./service.mjs";
export const outer = [
  [31, 30],
  [35, 30],
  [35, 34],
  [31, 34],
  [31, 30],
];
export const hole = [
  [32, 31],
  [34, 31],
  [34, 33],
  [32, 33],
  [32, 31],
];
const island = [
  [37, 30],
  [39, 30],
  [39, 32],
  [37, 32],
  [37, 30],
];
const shape = { type: "MultiPolygon", coordinates: [[outer, hole], [island]] };
export async function lot(db, n = 1) {
  await db`insert into map_entity_geometries(project_id,entity_id,geometry,version,calibration_version) values(${park},${uuid(400 + n)},${db.json(shape)},1,1)`;
}
export const feature = (base_revision, path, label) => ({
  base_revision,
  path,
  label,
  layer: "water",
  shape: path.length === 1 ? "point" : "line",
  sector: "Pavilhões",
  source: "Ensaio XZ",
  accuracy: "field",
});
export async function check(db) {
  const { c, admin: a, grant } = await setup(db);
  await grant(1, "technical");
  for (const n of [1, 2, 3, 4, 5]) await lot(db, n);
  const fixed = await unchanged(db);
  const base = (await a.read("base_revision")).data;
  const cross = await a.cmd(
    "feature",
    feature(
      base,
      [
        [30, 32],
        [40, 32],
      ],
      "Travessia",
    ),
  );
  await a.cmd(
    "feature",
    feature(
      base,
      [
        [30, 29],
        [31, 30],
      ],
      "Tangência",
    ),
  );
  await a.cmd(
    "feature",
    feature(
      base,
      [
        [31, 34],
        [31, 30],
      ],
      "Borda invertida",
    ),
  );
  await a.cmd(
    "feature",
    feature(
      base,
      [
        [32.5, 31.5],
        [33, 32],
      ],
      "No vazio",
    ),
  );
  await a.cmd(
    "feature",
    feature(
      base,
      [
        [31.3, 30.5],
        [31.5, 30.4],
      ],
      "Interno",
    ),
  );
  await a.cmd("feature", feature(base, [[38, 31]], "Isolado"));
  await a.cmd(
    "feature",
    feature(
      base,
      [
        [30.9, 31],
        [30.9, 32],
      ],
      "Próximo",
    ),
  );
  const risk = (n) => a.cmd("interference", { lot_id: uuid(500 + n) });
  const read = async (id) => (await a.read("notices", { id })).data;
  await assert.rejects(actor(db, 4, c).read("notices"), { code: "42501" });
  const draft = await risk(1);
  const first = await read(draft.id);
  assert.equal((await risk(1)).id, draft.id);
  const sources = first.hits.map((h) => h.source);
  for (const key of [
    "Interno",
    "Isolado",
    "Borda invertida",
    "Tangência",
    "Travessia",
  ])
    assert(sources.includes(key), key);
  for (const key of ["No vazio", "Próximo"])
    assert(!sources.includes(key), key);
  const clips = first.hits
    .filter((k) => k.source === "Travessia")
    .flatMap((x) => x.parts);
  assert.deepEqual(
    clips.sort((a, b) => a[0][0] - b[0][0]),
    [
      [
        [31, 32],
        [32, 32],
      ],
      [
        [34, 32],
        [35, 32],
      ],
      [
        [37, 32],
        [39, 32],
      ],
    ],
  );
  assert.equal(first.uncertain, true);
  const bad =
    await db`select infra.lot_shapes('{"type":"Polygon","coordinates":[[[0,0],[2,2],[2,0],[0,2],[0,0]]]}') v`;
  assert.equal(bad[0].v, null);
  const unknown = await risk(55);
  assert.equal(unknown.state, "unknown");
  const controls = [
    [0, 0],
    [5, 0],
    [5, 5],
  ].map(([x, z], i) => ({
    label: "V" + i,
    x,
    z,
    easting_m: x * 5,
    northing_m: z * 5,
  }));
  const calibration = {
    source: "Levantamento sintético",
    revision: "1",
    base_revision: base,
    units_per_meter: 0.2,
    precision_m: 0.01,
    confirmed: true,
    responsible: "Teste",
    reason: "Ensaio de precisão",
    controls,
  };
  await assert.rejects(
    a.cmd("survey", { ...calibration, units_per_meter: 0.3 }),
    /distâncias/,
  );
  const survey = await a.cmd("survey", calibration);
  const near = await a.cmd("interference", {
    lot_id: uuid(501),
    survey_id: survey.id,
    margin_m: 1,
  });
  assert(
    (await read(near.id)).hits.some(
      (x) => x.source === "Próximo" && x.relation === "near",
    ),
  );
  console.log(
    "M06 PASS crossing, tangency, edge reversal, interior, hole, MultiPolygon clipping, validated margin and no data",
  );
  const [{ id: template_id }] =
    await db`insert into infra.templates(context_id,kind,title,body,version,created_by,approved_at,approved_by) values(${c},'preventive','Teste','Orientação apenas de teste',1,fake(1),now(),fake(1)) returning id`;
  const i = await risk(1);
  assert.notEqual(i.id, draft.id);
  const recorded = {
    template_id,
    confirmed: true,
    operator_id: uuid(801),
    recipient: "Responsável em ensaio",
    contact: "Sala de teste",
    evidence: "Ensaio local",
  };
  const review = (risk_id) =>
    a.cmd("notice", { ...recorded, risk_id, state: "reviewed" });
  const send = (risk_id, version = 1) =>
    a.cmd("notice", { ...recorded, risk_id, version, state: "manual" });
  await review(i.id);
  await assert.rejects(review(i.id), /revisado/);
  await send(i.id);
  await assert.rejects(send(i.id));
  await a.cmd("notice", {
    risk_id: i.id,
    state: "received",
    version: 2,
    evidence: "Retorno local",
  });
  await a.cmd("notice", {
    risk_id: i.id,
    state: "acknowledged",
    version: 3,
    evidence: "Ciência em ensaio",
  });
  assert.equal((await read(i.id)).events.length, 4);
  const blocked = await Promise.all([2, 3, 4, 5].map(risk));
  for (const k of blocked) await review(k.id);
  await fixed();
  await db`insert into gastro_operator_links(lot_id,project_id,supplier_id,starts_on) values(fake(502),${park},fake(802),current_date-1)`;
  await assert.rejects(send(blocked[0].id), /Conferir/);
  assert.equal((await read(blocked[0].id)).notice.recipient, null);
  await db`update commercial_lots set archived_at=now() where id=fake(503)`;
  await assert.rejects(send(blocked[1].id), /Conferir/);
  await db`update map_entity_geometries set version=version+1 where entity_id=fake(404)`;
  await assert.rejects(send(blocked[2].id), /Conferir/);
  assert.equal((await read(blocked[2].id)).outdated, true);
  await assert.rejects(send(blocked[3].id), /Conferir/);
  // The prior geometry must stop participating as soon as the reference changes.
  // Reopen the risk only after a technician has reconciled the route.
  const unresolved = await risk(5);
  assert.equal(unresolved.state, "unknown");
  await assert.rejects(review(unresolved.id), /Conferir/);
  const current = (await a.read("base_revision")).data;
  const crossing = feature(
    current,
    [
      [30, 32],
      [40, 32],
    ],
    "Travessia",
  );
  await assert.rejects(
    a.cmd("feature", {
      ...crossing,
      id: cross.id,
      version: cross.version,
      reason: "Edição obsoleta",
    }),
    /reassocie/,
  );
  const checked = await a.cmd("reassociate", {
    ...crossing,
    id: cross.id,
    version: cross.version,
    reason: "Conferência na nova planta de homologação",
    confirmed: true,
  });
  assert.equal(checked.version, cross.version + 1);
  const pending = await risk(5);
  assert.notEqual(pending.id, unresolved.id);
  assert.equal(pending.state, "crossing");
  await review(pending.id);
  await a.cmd(
    "feature",
    feature(
      current,
      [
        [31, 30],
        [32, 31],
      ],
      "Trecho revisado",
    ),
  );
  await assert.rejects(send(pending.id), /Conferir/);
  assert(cross.id);
  console.log(
    "M07 PASS revalidation for operator, archived lot, upstream revision, new technical feature and no duplicate notification",
  );
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh();
  try {
    await check(db);
  } finally {
    await db.end();
  }
}
