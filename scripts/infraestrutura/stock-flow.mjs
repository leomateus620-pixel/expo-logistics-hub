import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fresh, actor, uuid } from "./local-db.mjs";
import {
  startStock,
  addStock,
  confirmed,
  reason,
  cable,
  address,
  meter,
} from "./stock-setup.mjs";
import { work, running } from "./works.mjs";

const temp = {
  title: "Estrutura transitória de teste",
  mode: "temporary",
  owner_id: uuid(302),
  place: "Acesso de ensaio",
  sector: "Entrada",
  discipline: "Instalação",
  method: "direct",
  criterion: "Conferência física",
};
export const now = async (db) =>
  (await db`select clock_timestamp()::text as v`)[0].v;
export const one = async (api, name, f) => {
  const x = (await api.read(name, f)).data;
  assert.equal(x.total, 1, "Expected one " + name);
  return x.rows[0];
};
export const stockAt = async (api, id, filters = {}) =>
  one(api, "stock", { id, ...filters });
export async function reconciled(db) {
  const mismatches = await db`
    with replay as (
      select x.id,sum(x.n) as qty from infra.movement_parts l
      cross join lateral(values(l.from_position,-l.quantity),(l.to_position,l.quantity)) x(id,n)
      where x.id is not null group by x.id
    )
    select p.id from infra.stock_positions p full join replay y on y.id=p.id
    where p.quantity is distinct from y.qty or p.quantity<0
 `;
  assert.equal(mismatches.length, 0);
  const duplicates = await db`
   select a.id from infra.assets a left join infra.stock_positions p
     on p.context_id=a.context_id and p.asset_id=a.id and p.quantity>0
   group by a.context_id,a.id
   having count(p.id)<>(case when a.current_edition then 1 else 0 end)
     or bool_or(a.condition<>p.condition or a.custody<>p.custody or a.depot_id is distinct from p.depot_id)
 `;
  assert.equal(duplicates.length, 0);
  const misplaced = await db`
   select m.id from infra.stock_movements m
   left join infra.audit_events e on e.context_id=m.context_id and e.command_id=m.operation_key and e.actor=m.author
   where e.id is null
 `;
  assert.equal(misplaced.length, 0);
  console.log(
    "PASS all positions match signed legs; unique asset custody; movement operation keys audited",
  );
}

export async function check(db) {
  const {
    fixed,
    a,
    c,
    stock,
    review,
    consumed,
    reusable,
    first,
    second,
    location,
    variant,
    makeMeter,
    meterModel,
  } = await startStock(db);
  const { item_id, depot_id } = consumed;
  const other = actor(db, 4, c),
    viewer = actor(db, 7, c);
  const supplier = await a.cmd("supplier", {
    name: "Empresa de ensaio",
    owner_id: uuid(302),
    specialty: "Material",
  });
  const demand = await a.cmd("requisition", { item_id, quantity: 500, reason });
  const due = "2030-10-01";
  const po = await a.cmd("order", {
    supplier_id: supplier.id,
    document: "TESTE-NF",
    due,
    ...confirmed,
    lines: [
      { item_id, quantity: 500, unit_price: 2, requisition_id: demand.id },
    ],
  });
  const order = (await one(stock, "orders", { id: po.id })).lines[0];
  const pending = await stockAt(a, item_id);
  assert.deepEqual(
    [pending.needed, pending.physical, pending.ordered, pending.received],
    [500, 0, 500, 0],
  );
  await stock.cmd("receive", {
    order_item_id: order.id,
    depot_id,
    quantity: 300,
    document: "TESTE-PARCIAL",
    lot_code: "LOTE-1",
    ...confirmed,
  });
  const beforeApplication = await now(db);
  const w = await a.cmd("work", work);
  const key = randomUUID(),
    usage = {
      ...consumed,
      quantity: 120,
      mode: "consume",
      work_id: w.id,
      reason,
    };
  const used = await stock.cmd("move", usage, key);
  await assert.rejects(stock.cmd("move", { ...usage, quantity: 121 }, key), {
    code: "PT409",
  });
  assert.equal((await stock.cmd("move", usage, key)).id, used.id);
  const reserved = await stock.cmd("reserve", {
    ...consumed,
    quantity: 40,
    work_id: w.id,
    reason,
  });
  const current = await stockAt(stock, item_id);
  assert.deepEqual(
    [
      current.received,
      current.outstanding,
      current.physical,
      current.free,
      current.reserved,
      current.needed,
    ],
    [300, 200, 180, 140, 40, 200],
  );
  assert.equal(current.addresses[0].free, 140);
  assert.equal(current.reservations[0].id, reserved.id);
  assert.equal(current.reservations[0].quantity, 40);
  assert.equal(
    (await stock.read("stock", { id: item_id, unit: "m" })).data.total,
    1,
  );
  assert.equal(
    (await stock.read("stock", { id: item_id, unit: "kg" })).data.total,
    0,
  );
  const summary = (await stock.read("stock_summary", { unit: "m" })).data;
  assert.equal(summary.pending, 1);
  assert.equal(summary.by_unit[0].free, 140);
  assert.equal(
    (await one(a, "requisitions", { id: demand.id })).outstanding,
    200,
  );
  assert.equal((await stockAt(a, variant.id)).physical, 0);
  assert.equal(
    (await stockAt(a, item_id, { to: beforeApplication })).physical,
    300,
  );
  assert.equal(
    (await stockAt(a, item_id, { from: beforeApplication })).received,
    0,
  );
  assert.equal(
    (await stockAt(a, item_id, { from: beforeApplication })).outstanding,
    200,
  );
  await assert.rejects(stock.cmd("move", { ...usage, quantity: 141 }), /livre/);
  await assert.rejects(
    stock.cmd("move", { ...usage, quantity: 30, reservation_id: reserved.id }),
    /Reserva/,
  );
  const costs = async (f) => (await a.read("costs", f)).data;
  assert.equal((await costs()).executed, 600);
  assert.equal((await costs({ work_id: w.id })).executed, 240);
  const totals = (await db`select infra.stock_summary(${c},'{}') as summary`)[0]
    .summary;
  assert.equal(totals.pending, 1);
  assert.equal(totals.by_unit.find((x) => x.unit === "m").free, 140);
  assert.equal(totals.by_unit.find((x) => x.unit === "un").free, 0);
  assert.equal((await stock.read("stock", { state: "short" })).data.total, 1);
  console.log(
    "O05 PASS 500 ordered, 300 received, 120 applied, 40 reserved, 200 outstanding, 180 physical, 140 free",
  );
  const plan = (
    await a.read("forecast", {
      item_id,
      demand: 500,
      margin: 10,
      due,
      lead_days: 90,
      early_percent: 80,
    })
  ).data;
  assert.deepEqual(
    [
      plan.free,
      plan.firm,
      plan.applied,
      plan.required,
      plan.buy,
      plan.early,
      plan.quote_by,
    ],
    [140, 200, 120, 550, 210, 168, "2030-07-03"],
  );
  const later = (
    await a.read("forecast", { item_id, demand: 500, due: "2030-09-30" })
  ).data;
  assert.equal(later.firm, 0);
  assert.equal((await a.read("forecast", { item_id, demand: 0 })).data.buy, 0);
  await assert.rejects(
    a.read("forecast", { item_id, early_percent: 101 }),
    /margem/,
  );
  await assert.rejects(other.read("stock"), /restrita/);
  const rev = await stock.cmd("reverse_move", { id: used.id, ...confirmed });
  assert.equal(
    (await one(stock, "movements", { id: rev.id })).reversed_id,
    used.id,
  );
  await assert.rejects(
    stock.cmd("reverse_move", { id: used.id, ...confirmed }),
    /corrigido/,
  );
  assert.equal((await costs()).executed, 600);
  assert.equal((await costs({ work_id: w.id })).executed, 0);
  assert.equal((await stockAt(stock, item_id)).free, 260);
  await stock.cmd("move", {
    ...usage,
    quantity: 40,
    reservation_id: reserved.id,
  });
  await assert.rejects(
    stock.cmd("release", { id: reserved.id, reason }),
    /ativa/,
  );
  assert.equal((await stockAt(stock, item_id)).reserved, 0);
  assert.equal((await stockAt(stock, item_id)).free, 260);
  console.log(
    "PASS historical stock, conservative purchase timing, reversible cost allocation, no double spend",
  );

  await addStock(
    stockWithApproval(stock, review),
    reusable.item_id,
    reusable.depot_id,
    30,
  );
  const location_id = await location(1);
  const transfer = await stock.cmd("transfer", {
    ...reusable,
    quantity: 30,
    destination_id: second.id,
    reason,
  });
  assert.ok(transfer.id);
  const moved = await stockAt(stock, reusable.item_id);
  assert.equal(moved.physical, 30);
  assert.equal(
    moved.addresses.find((p) => p.depot_id === second.id).physical,
    30,
  );
  const race = {
    ...reusable,
    depot_id: second.id,
    quantity: 20,
    mode: "field",
    location_id,
    custodian: "Responsável de teste",
    reason,
  };
  const attempts = await Promise.allSettled([
    a.cmd("move", race),
    stock.cmd("move", race),
  ]);
  assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
  assert.match(
    attempts.find((x) => x.status === "rejected").reason.message,
    /livre/,
  );
  const after = await stockAt(stock, reusable.item_id);
  assert.deepEqual([after.physical, after.field, after.free], [10, 20, 10]);
  assert.equal(
    (await one(stock, "collection", { item_id: reusable.item_id })).quantity,
    20,
  );
  assert.equal(
    (await stock.read("collection", { asset_id: randomUUID() })).data.total,
    0,
  );
  await assert.rejects(
    stock.cmd("reverse_move", { id: transfer.id, ...confirmed }),
    /reservado|saldo/,
  );
  const winner = attempts.find((x) => x.status === "fulfilled").value;
  const midway = await now(db);
  await stock.cmd("collect", {
    id: winner.id,
    quantity: 20,
    depot_id: first.id,
    condition: "fit",
    ...confirmed,
  });
  assert.equal((await stockAt(stock, reusable.item_id)).physical, 30);
  assert.equal(
    (await a.read("forecast", { item_id: reusable.item_id, from: midway })).data
      .peak,
    20,
  );
  console.log(
    "O06 PASS transfer of 30 preserved total, only one of two withdrawals of 20 succeeded, peak from opening balance",
  );

  const active = await running(a, await a.cmd("work", temp));
  assert.deepEqual((await a.read("work", { id: active.id })).data.issues, [
    "unassigned",
  ]);
  const field = await stock.cmd("move", {
    ...race,
    depot_id: first.id,
    quantity: 5,
    work_id: active.id,
  });
  const complete = await a.cmd("work_state", {
    id: active.id,
    version: active.version,
    state: "done",
    result: "Montagem conferida",
    confirmed: true,
  });
  const readTemp = async () => (await a.read("work", { id: active.id })).data;
  assert.equal((await readTemp()).collection, "pending");
  await assert.rejects(
    stock.cmd("collect", {
      work_id: active.id,
      version: complete.version,
      ...confirmed,
    }),
    /pendentes/,
  );
  const back = { id: field.id, depot_id: first.id, ...confirmed };
  await stock.cmd("collect", { ...back, quantity: 2, condition: "fit" });
  assert.equal((await readTemp()).collection, "checking");
  await assert.rejects(
    stock.cmd("collect", { ...back, quantity: 4, condition: "damaged" }),
    /saldo/,
  );
  await stock.cmd("collect", { ...back, quantity: 1, condition: "damaged" });
  await stock.cmd("collect", { ...back, quantity: 1, condition: "consumed" });
  await stock.cmd("collect", { ...back, quantity: 1, condition: "lost" });
  const project = await readTemp();
  await stock.cmd("collect", {
    work_id: active.id,
    version: project.version,
    ...confirmed,
  });
  assert.equal((await readTemp()).collection, "done");
  assert.equal(
    (await stock.read("collection", { work_id: active.id })).data.total,
    0,
  );
  const period = await stockAt(a, reusable.item_id);
  assert.deepEqual(
    [period.free, period.damaged, period.consumed, period.lost],
    [27, 1, 1, 1],
  );
  const writeOff = { ...reusable, quantity: 1, prior: "lost", ...confirmed };
  await assert.rejects(stock.cmd("write_off", writeOff), { code: "42501" });
  await review.cmd("write_off", writeOff);
  const out = await stockAt(stock, reusable.item_id);
  assert.deepEqual([out.lost, out.written_off], [0, 1]);
  console.log(
    "O01 PASS temporary work without schedule, collection open after completion, fit/damaged/consumed/lost and authorized write-off",
  );

  const count = await stock.cmd("count", { ...reusable, counted: 17, reason });
  await stock.cmd("condition", {
    ...reusable,
    quantity: 1,
    prior: "damaged",
    condition: "inspection",
    ...confirmed,
  });
  await assert.rejects(
    review.cmd("approve_count", { ...count, ...confirmed }),
    /após o corte/,
  );
  await review.cmd("approve_count", { ...count, ...confirmed, approve: false });
  assert.equal(
    (await one(review, "counts", { id: count.id })).state,
    "rejected",
  );
  const depots = (await viewer.read("depots", { active: true })).data;
  assert.equal(depots.rows.find((x) => x.id === first.id).covered, 1);
  assert.equal(depots.rows.find((x) => x.id === second.id).counted, false);
  await assert.rejects(roomCount(db, c), { code: "42501" });
  console.log(
    "PASS intervening movement invalidates count, distinction between incomplete and inventoried depots",
  );

  const next = (await a.cmd("edition", { edition: 2030 })).id;
  const future = actor(db, 1, next);
  await future.cmd("grant", {
    actor: uuid(1),
    task: "stock",
    active: true,
    reason,
  });
  const nextAddr = (
    await future.cmd("depot", {
      ...address,
      code: "T-30",
      label: "Endereço futuro",
    })
  ).id;
  const nextSku = (await future.cmd("item", cable)).id;
  const nextMeter = (await future.cmd("item", meter)).id;
  const carry = {
    ...consumed,
    destination: next,
    destination_id: nextAddr,
    destination_item_id: nextSku,
    quantity: 15,
    ...confirmed,
  };
  await assert.rejects(stock.cmd("transfer", carry), { code: "42501" });
  await assert.rejects(
    a.cmd("transfer", { ...carry, destination_item_id: nextMeter }),
    /difere/,
  );
  await a.cmd("transfer", carry);
  assert.equal((await stockAt(future, nextSku)).free, 15);
  assert.equal((await stockAt(a, item_id)).free, 245);
  assert.equal(
    (await future.read("forecast", { item_id: nextSku, source: c })).data
      .applied,
    40,
  );
  const m = await makeMeter("T-001");
  await a.cmd("transfer", {
    ...carry,
    item_id: meterModel.id,
    asset_id: m.id,
    quantity: 1,
    destination_item_id: nextMeter,
  });
  assert.equal((await one(future, "assets", { id: m.id })).available, true);
  assert.equal((await one(a, "assets", { id: m.id })).available, false);
  await future.cmd("grant", {
    actor: uuid(1),
    task: "cost",
    active: true,
    reason,
  });
  assert.equal((await future.read("costs")).data.executed, 0);
  const [foreign] =
    await db`select id from infra.contexts where org_id=fake(202)`;
  await assert.rejects(a.read("forecast", { item_id, source: foreign.id }), {
    code: "42501",
  });
  console.log(
    "PASS explicit carry-over preserves asset identity, isolates other organizations, no duplicate spend next cycle",
  );
  await reconciled(db);
  await fixed();
}
const stockWithApproval = (stock, review) => ({
  cmd: (name, ...rest) =>
    (name === "count" ? stock : review).cmd(name, ...rest),
});
const roomCount = (db, c) => actor(db, 4, c).cmd("approve_count", {});
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh();
  try {
    await check(db);
  } finally {
    await db.end();
  }
}
