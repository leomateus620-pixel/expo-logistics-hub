import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fresh, actor, uuid, park, unchanged } from "./local-db.mjs";
import { startStock, confirmed } from "./stock-setup.mjs";
import { secret, hash } from "./service.mjs";
export const items = [
  { name: "Chapa", quantity: 2, unit: "W", power: 3000 },
  { name: "Forno", quantity: 1, unit: "kW", power: 6 },
  { name: "Ventilador", quantity: 3, unit: "W", power: 500 },
];
export const intake = {
  company: "Empresa de ensaio",
  declarant: "Pessoa de teste",
  phone: "55999999999",
  email: "teste@example.invalid",
  water: true,
  sewage: false,
  confirmed: true,
  items,
};
export const pointInput = (n) => ({
  lot_id: uuid(500 + n),
  operator_id: uuid(801),
  sector: "Pavilhões",
  confirmed: true,
  external: true,
});
export async function invite(a, guest, point_id) {
  const key = secret(),
    session = secret();
  const inv = await a.cmd("invite_load", {
    point_id,
    fingerprint: hash(key),
    reviewed_contact: "teste@example.invalid",
    confirmed: true,
  });
  const reply = await guest.public("exchange", key, {
    fingerprint: hash(session),
  });
  assert.equal(reply.purpose, "load");
  const read = (name, d = {}, k) => guest.public(name, session, d, k);
  const form = await read("load_form");
  return {
    read,
    form,
    inv,
    key,
    session,
    send: (items, data = {}, k) =>
      read(
        "submit_load",
        {
          ...intake,
          version: form.version,
          accepted: true,
          term_id: form.term_id,
          items,
          ...data,
        },
        k,
      ),
  };
}
export async function check(db) {
  const config = await startStock(db);
  const { a, c, fixed } = config;
  const guest = actor(db, null, c);
  const pages = [];
  let total = 0;
  do {
    const { data } = await a.read("food", { limit: 13, offset: pages.length });
    pages.push(...data.rows);
    total = data.total;
    if (!data.rows.length) break;
  } while (pages.length < total);
  const expected =
    await db`select id from gastro_private.points where project_id=${park} order by id`;
  assert.deepEqual(
    pages.map((x) => x.id).sort(),
    expected.map((x) => x.id),
  );
  assert(pages.find((x) => x.id === uuid(555)).anchor === "unlocated");
  if (process.argv[2]) {
    const grouped = pages.filter((x) => x.anchor === "structure");
    assert.equal(grouped.length, 54);
    assert.equal(new Set(grouped.map((x) => x.anchor_id)).size, 1);
  }
  assert(
    !/price|billing|beneficiary|order_id|operator_name/.test(
      JSON.stringify(pages),
    ),
  );
  const operational = (await a.read("point", { lot_id: uuid(501) })).data;
  assert.equal(operational.operator_id, uuid(801));
  console.log(
    "E01 PASS",
    total,
    "ids reconciled in full across pages. No financial columns.",
  );
  const pt = await a.cmd("point", pointInput(1)),
    pid = pt.id;
  const point = async () => (await a.read("point", { id: pid })).data;
  await assert.rejects(actor(db, 4, c).read("point", { lot_id: uuid(501) }), {
    code: "42501",
  });
  await assert.rejects(
    actor(db, 2, c).read("point", { id: pid }),
    /atribuição/,
  );
  const draft = await invite(a, guest, pid);
  assert.equal(draft.form.term, null);
  const key = randomUUID();
  const receipt = await draft.send(items, { watts: 1 }, key);
  assert.deepEqual(await draft.send(items, { watts: 1 }, key), receipt);
  assert.equal(receipt.watts, 13500);
  assert(!receipt.accepted);
  assert.equal((await draft.read("load_receipt")).watts, 13500);
  await assert.rejects(
    a.cmd("review_load", {
      point_id: pid,
      declaration_id: receipt.id,
      state: "accepted",
      reason: "Teste",
      confirmed: true,
    }),
    /termo/,
  );
  const partial = await invite(a, guest, pid);
  for (const wrong of [
    { quantity: 1.5 },
    { quantity: 0 },
    { unit: "A" },
    { power: "0.0001" },
    { power: "-2" },
  ])
    await assert.rejects(partial.send([{ ...items[0], ...wrong }]));
  const incomplete = await partial.send([
    { ...items[0], power: null },
    ...items.slice(1),
  ]);
  assert(incomplete.partial);
  assert.equal(incomplete.watts, 7500);
  console.log(
    "E02 PASS 13,500 W, 7,500 W partial, no terms, no automatic approval",
  );
  await db`insert into infra.templates(context_id,kind,title,version,body,approved_by,approved_at,created_by)
 values(${c},'load','Ensaio',1,'Apenas homologação do fluxo de aceite.',fake(1),now(),fake(1))`;
  const third = await invite(a, guest, pid);
  const crepes = [{ name: "Crepeira", quantity: 5, power: "1.01", unit: "kW" }];
  await assert.rejects(third.send(crepes, { accepted: false }), /aceite/);
  await assert.rejects(third.read("confirm_file", { id: uuid(123) }), /Anexo/);
  const submitted = await third.send(crepes);
  const before = await third.read("load_receipt");
  assert(submitted.accepted);
  assert.equal(before.watts, 5050);
  assert.equal(before.version, 3);
  const body = { point_id: pid, declaration_id: submitted.id };
  await a.cmd("check_load", {
    ...body,
    item_id: before.items[0].id,
    expected: 5,
    observed: 10,
    action_needed: "Rever a carga de ensaio",
  });
  await a.cmd("review_load", {
    ...body,
    state: "rectify",
    reason: "Corrigir a quantidade",
  });
  const report = (await a.read("declaration", { id: submitted.id })).data;
  assert.equal(report.checks[0].observed - report.items[0].quantity, 5);
  assert.equal(report.reviews[0].state, "rectify");
  const fourth = await invite(a, guest, pid);
  const revision = await fourth.send([{ ...crepes[0], quantity: 10 }]);
  await a.cmd("review_load", {
    ...body,
    declaration_id: revision.id,
    state: "accepted",
    reason: "Revisão em teste",
    confirmed: true,
  });
  assert.deepEqual(await third.read("load_receipt"), before);
  assert.equal(
    (await a.read("declaration", { id: revision.id })).data.previous_id,
    submitted.id,
  );
  assert.equal((await point()).declarations.length, 4);
  console.log("E03 PASS observed 10 vs 5, amendment v4, v3 and receipt intact");
  await fixed();
  const changing = await invite(a, guest, pid);
  await db`insert into gastro_operator_links(lot_id,project_id,supplier_id,starts_on) values(fake(501),${park},fake(802),current_date-1)`;
  await assert.rejects(changing.read("load_form"), /convite/);
  await assert.rejects(changing.send(items), /convite/);
  await assert.rejects(third.read("load_receipt"), /convite/);
  assert.equal((await point()).current, false);
  assert.equal(
    (await a.read("point", { lot_id: uuid(501) })).data.conflict,
    true,
  );
  await assert.rejects(
    a.cmd("point", { ...pointInput(1), operator_id: uuid(802) }),
    /Conferir responsável/,
  );
  await db`update gastro_private.points set commercial_operator_id=fake(802) where id=fake(501)`;
  const other = await a.cmd("point", {
    ...pointInput(1),
    operator_id: uuid(802),
  });
  assert.deepEqual(
    (await a.read("point", { id: other.id })).data.declarations,
    [],
  );
  assert.equal((await point()).declarations.length, 4);
  console.log(
    "E05 PASS current occupancy rechecked at submit, old link denied, no declaration inherited",
  );
  const after = await unchanged(db);
  await meters(config, other);
  await after();
}
export const windowFor = (hours = 0) => ({
  starts_at: new Date(Date.now() + (hours - 1) * 36e5).toISOString(),
  ends_at: new Date(Date.now() + (hours + 3) * 36e5).toISOString(),
});
export const entryInput = (point_id, code, hours = 0) => ({
  ...windowFor(hours),
  point_id,
  code,
  meter_type: "TIPO-TESTE",
  technician: "Pessoa autorizada no ensaio",
  analysis: "Conferência de ensaio",
  specification: "Plano cadastrado em homologação",
  approved: true,
  confirmed: true,
});
async function meters(config, other) {
  const { a, c, makeMeter, db, first } = config;
  const point2 = await a.cmd("point", pointInput(2));
  const [one, two, three] = await Promise.all([
    a.cmd("entry", entryInput(other.id, "A")),
    a.cmd("entry", entryInput(other.id, "B")),
    a.cmd("entry", entryInput(point2.id, "A")),
  ]);
  const asset1 = await makeMeter("M-01"),
    asset2 = await makeMeter("M-02"),
    damaged = await makeMeter("M-03", "damaged");
  const plan = (entry, asset, operation = "install") => ({
    ...confirmed,
    asset_id: asset.id,
    entry_id: entry.id,
    version: entry.version,
    operation,
  });
  await assert.rejects(a.cmd("assign_meter", plan(three, damaged)), /condição/);
  const attempts = await Promise.allSettled(
    [one, two].map((entry) => a.cmd("assign_meter", plan(entry, asset1))),
  );
  assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
  const installed = attempts.find((x) => x.status === "fulfilled").value;
  const coverage = async () => (await a.read("meters")).data.coverage[0];
  const summary = (await a.read("energy")).data;
  assert.equal(summary.entries, 3);
  assert.equal(summary.installed, 1);
  assert.equal(summary.required, 3);
  assert.equal(summary.eligible, 55);
  assert.equal((await a.read("energy", { state: "plan" })).data.total, 53);
  assert.equal((await a.read("energy", { state: "stale" })).data.total, 1);
  const state = await coverage();
  assert.deepEqual(
    [
      state.needed,
      state.installed,
      state.reserved,
      state.free,
      state.unavailable,
      state.missing,
    ],
    [3, 1, 0, 1, 1, 1],
  );
  const hold = await a.cmd("assign_meter", plan(three, asset2, "reserve"));
  const held = await coverage();
  assert.deepEqual(
    [held.installed, held.reserved, held.free, held.missing],
    [1, 1, 0, 1],
  );
  const second = await a.cmd("assign_meter", {
    ...confirmed,
    ...hold,
    operation: "install",
  });
  assert.equal((await coverage()).installed, 2);
  assert.equal(
    (await a.read("point", { id: other.id })).data.entries.length,
    2,
  );
  await a.cmd("remove_meter", {
    ...confirmed,
    ...installed,
    depot_id: first.id,
    condition: "inspection",
  });
  await a.cmd("remove_meter", {
    ...confirmed,
    ...second,
    depot_id: first.id,
    condition: "fit",
  });
  assert.equal((await coverage()).installed, 0);
  assert.equal((await coverage()).free, 1);
  await assert.rejects(
    actor(db, 7, c).cmd("entry", entryInput(other.id, "D")),
    { code: "42501" },
  );
  const future = await a.cmd("entry", entryInput(other.id, "C", 12));
  await a.cmd("assign_meter", plan(future, asset2, "reserve"));
  const simultaneous = await coverage();
  assert.equal(simultaneous.needed, 3);
  assert.equal(simultaneous.missing, 2);
  console.log(
    "E04 PASS 2 points + 3 entries, 1 installed + 1 free + 1 damaged = 1 missing, 1 winner in race, no double count",
  );
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh({ inventory: process.argv[2] });
  try {
    await check(db);
  } finally {
    await db.end();
  }
}
