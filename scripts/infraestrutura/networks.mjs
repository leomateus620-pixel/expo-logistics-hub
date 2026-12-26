import assert from "node:assert/strict";
import { fresh, actor, uuid, unchanged } from "./local-db.mjs";
import { setup } from "./service.mjs";
export const node = (kind, code, network = "power") => ({
  kind,
  code,
  label: code + " · Ensaio",
  network,
  sector: "Pavilhões",
  responsible: "Responsável de teste",
  condition: "Em conferência",
});
export async function registerSource(a, source_id) {
  const { rows } = (await a.read("networks", { source: "plan", source_id }))
    .data;
  const src = rows[0];
  return a.cmd("node", {
    ...node(src.kind, source_id, src.network),
    source_id,
    source_version: src.source_version,
  });
}
export async function mount(a) {
  const list = (
    await a.read("networks", {
      source: "plan",
      kind: "transformer",
    })
  ).data;
  assert.equal(list.total, 13);
  const pole = await registerSource(a, "pole-ref-190");
  const trans = await registerSource(a, "transformer-ref-002");
  const base_revision = (await a.read("base_revision")).data;
  const params = {
    node_id: trans.id,
    version: trans.version,
    base_revision,
    mode: "pole",
    height_m: 4,
    offset_m: 1,
    orientation_deg: 90,
    support: "Ensaio de suporte",
    precision_note: "Homologação",
    reason: "Conferido no cenário isolado",
    confirmed: true,
  };
  await assert.rejects(a.cmd("mount", params), /poste/);
  await assert.rejects(
    a.cmd("mount", { ...params, pole_id: trans.id }),
    /poste/,
  );
  await assert.rejects(
    a.cmd("mount", { ...params, pole_id: pole.id, confirmed: false }),
    /Confirme/,
  );
  await a.cmd("mount", { ...params, pole_id: pole.id });
  assert.equal(
    (await a.read("networks", { id: trans.id })).data.mounts[0].pole_source,
    "pole-ref-190",
  );
  for (const [n, mode] of [
    ["003", "ground"],
    ["007", "facade"],
    ["004", "unconfirmed"],
  ]) {
    const equipment = await registerSource(a, "transformer-ref-" + n);
    await a.cmd("mount", {
      ...params,
      mode,
      node_id: equipment.id,
      height_m: null,
      offset_m: null,
      orientation_deg: null,
    });
  }
  console.log(
    "M05 PASS recorded pole, ground, facade and pending independently, no automatic links",
  );
  return { trans, pole };
}
export async function check(db) {
  const fixed = await unchanged(db);
  const { admin: a, c, grant } = await setup(db);
  await grant(1, "technical");
  await mount(a);
  const main = await a.cmd("node", node("main", "Principal"));
  const sub = await a.cmd("node", node("circuit", "Circuito"));
  const point = await a.cmd("node", node("point", "Externo"));
  const reading = (n, version, h, kwh, device = "M-01") =>
    a.cmd("reading", {
      node_id: n.id,
      version,
      device,
      kwh,
      at: "2025-11-01T" + h + ":00:00-03:00",
    });
  await reading(main, 1, 10, 1200);
  await reading(main, 2, 11, 1550);
  await reading(main, 3, 12, 690, "M-02");
  await reading(sub, 1, 10, 300);
  await reading(sub, 2, 11, 400);
  const data = (await a.read("load_history", { id: main.id })).data;
  assert.deepEqual(
    data.rows.map((x) => x.delta),
    [null, 350, null],
  );
  assert.equal(data.rows[0].issue, "replacement");
  await assert.rejects(reading(point, 1, 11, 555), /entrada principal/);
  await assert.rejects(actor(db, 2, c).read("load_history"), /indisponível/);
  console.log(
    "E06 PASS 350 kWh in main supply, subcircuit kept separate, gap at replacement",
  );
  const water = await registerSource(a, "well-02");
  const file = await a.cmd("file", {
    bytes: Buffer.from("%PDF-1.7\nTESTE\n%%EOF").toString("base64"),
    mime: "application/pdf",
    kind: "hydraulic",
    caption: "Ensaio de vazão",
  });
  await a.cmd("file_commit", { id: file.id, node_id: water.id });
  await a.cmd("test", {
    node_id: water.id,
    version: 1,
    file_id: file.id,
    tested_on: "2025-11-02",
    technician: "Técnico de teste",
    description: "Homologação",
    flow: 12,
    flow_unit: "m³/h",
  });
  await a.cmd("license", {
    node_id: water.id,
    version: 2,
    document: "T-001",
    kind: "Outorga",
    starts_on: "2025-11-02",
    ends_on: "2028-11-02",
  });
  const info = (await a.read("water", { id: water.id })).data;
  assert.equal(info.tests[0].flow, 12);
  assert.equal(info.licenses[0].document, "T-001");
  const pipes = (await a.read("water", { source: "plan", kind: "pipe" })).data;
  assert.equal(pipes.total, 281);
  assert.equal(
    (await a.read("water", { source: "plan", kind: "pipe", drawing: "A2" }))
      .data.total,
    246,
  );
  assert.equal(
    (await a.read("water", { source: "plan", kind: "pipe", drawing: "A0" }))
      .data.total,
    35,
  );
  await fixed();
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh({ inventory: process.argv[2] });
  try {
    await check(db);
  } finally {
    await db.end();
  }
}
