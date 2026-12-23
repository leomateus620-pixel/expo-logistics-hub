import assert from "node:assert/strict";
import { fresh, actor, uuid, unchanged, asActor } from "./local-db.mjs";
import { setup } from "./service.mjs";

export const reason = "Conferência no ambiente de teste";
export const confirmed = { confirmed: true, reason };
export const address = {
  kind: "depot",
  owner_id: uuid(302),
  access_rule: "Acesso de ensaio",
};
export const cable = {
  code: "T-CAB-A",
  label: "Cabo",
  specification: "Variante de teste A",
  unit: "m",
  kind: "consumable",
  category: "Elétrica",
  digits: 3,
  serialized: false,
};
export const meter = {
  code: "T-MED",
  label: "Medidor",
  specification: "Medidor de ensaio",
  unit: "un",
  kind: "equipment",
  category: "Elétrica",
  digits: 0,
  serialized: true,
};
export const portable = {
  code: "T-PORT",
  label: "Conjunto de teste",
  specification: "Uso temporário",
  unit: "un",
  kind: "reusable",
  category: "Montagem",
  digits: 0,
  serialized: false,
};
export async function addStock(a, item_id, depot_id, counted, value) {
  const count = await a.cmd("count", {
    item_id,
    depot_id,
    counted,
    reason,
    value,
  });
  return a.cmd("approve_count", { ...count, ...confirmed });
}
export async function startStock(db) {
  const fixed = await unchanged(db);
  const { c, admin: a, grant, location } = await setup(db);
  for (const role of ["cost", "stock", "adjust", "technical"])
    await grant(1, role);
  await grant(7, "stock");
  await grant(8, "adjust");
  const stock = actor(db, 7, c);
  const review = actor(db, 8, c);
  const makeDepot = (code) =>
    a.cmd("depot", { ...address, code, label: "Endereço de ensaio " + code });
  const first = await makeDepot("T-A");
  const second = await makeDepot("T-B");
  const first_variant = await a.cmd("item", cable);
  const variant = await a.cmd("item", {
    code: "T-CAB-B",
    specification: "Variante de teste B",
    catalog_id: first_variant.catalog_id,
  });
  const consumed = { item_id: first_variant.id, depot_id: first.id };
  const reusable = {
    item_id: (await a.cmd("item", portable)).id,
    depot_id: first.id,
  };
  const meterModel = await a.cmd("item", meter);
  const makeMeter = (code, condition = "fit") =>
    a.cmd("asset", {
      item_id: meterModel.id,
      depot_id: first.id,
      code,
      serial: "TESTE-" + code,
      meter_type: "TIPO-TESTE",
      capacity: 1,
      capacity_unit: "un",
      condition,
      ...confirmed,
    });
  return {
    fixed,
    db,
    c,
    a,
    stock,
    review,
    grant,
    location,
    first,
    second,
    variant,
    consumed,
    reusable,
    meterModel,
    makeMeter,
  };
}

export async function check(db) {
  const {
    fixed,
    c,
    a,
    stock,
    review,
    first,
    second,
    consumed,
    variant,
    meterModel,
    makeMeter,
  } = await startStock(db);
  const room = actor(db, 4, c);
  await assert.rejects(room.cmd("count", { ...consumed, counted: 3, reason }), {
    code: "42501",
  });
  await assert.rejects(
    stock.cmd("count", { ...consumed, counted: 3, value: 5, reason }),
    { code: "42501" },
  );
  await assert.rejects(
    stock.cmd("count", { ...consumed, counted: "NaN", reason }),
    /precisão/,
  );
  await assert.rejects(
    stock.cmd("count", { ...consumed, counted: "1.0001", reason }),
    /precisão/,
  );
  await assert.rejects(
    stock.cmd("count", { ...consumed, counted: -3, reason }),
    /precisão/,
  );
  for (const user of [1, 7, 8, 3, null]) {
    await assert.rejects(
      asActor(db, user, (t) => t`select * from infra.stock_positions`),
      { code: "42501" },
    );
  }
  const pending = await stock.cmd("count", {
    ...consumed,
    counted: 288.33,
    reason,
  });
  assert.equal(pending.state, "pending");
  await assert.rejects(
    stock.cmd("approve_count", { ...pending, ...confirmed }),
    { code: "42501" },
  );
  const done = await review.cmd("approve_count", { ...pending, ...confirmed });
  assert.equal(done.state, "approved");
  await assert.rejects(
    review.cmd("approve_count", { ...pending, ...confirmed }),
    { code: "PT409" },
  );
  const [current] =
    await db`select sum(quantity)::text as qty from infra.stock_positions where item_id=${consumed.item_id}`;
  assert.equal(Number(current.qty), 288.33);
  assert.equal(
    (await db`select * from infra.stock_positions where item_id=${variant.id}`)
      .length,
    0,
  );
  await assert.rejects(
    stock.cmd("depot", { ...first, active: false, reason }),
    /saldos/,
  );
  await stock.cmd("depot", { ...second, active: false, reason });
  await assert.rejects(
    stock.cmd("count", {
      ...consumed,
      depot_id: second.id,
      counted: 1,
      reason,
    }),
    /inativo/,
  );
  const child = await stock.cmd("depot", {
    ...address,
    kind: "room",
    parent_id: first.id,
    code: "T-1",
    label: "Sala de teste",
  });
  assert.ok(child.id);
  await assert.rejects(
    stock.cmd("asset", {
      item_id: meterModel.id,
      depot_id: first.id,
      code: "A",
      ...confirmed,
    }),
    { code: "42501" },
  );
  const m = await makeMeter("A");
  await assert.rejects(makeMeter("A"), { code: "23505" });
  await makeMeter("X", "damaged");
  const free =
    await db`select id from infra.free_assets(${c}, now(), now()+interval '1 day')`;
  assert.equal(free.length, 1);
  assert.equal(free[0].id, m.id);
  assert.equal((await db`select * from infra.cost_entries`).length, 0);
  console.log(
    "PASS independent count approval, no duplicate asset, disabled depot, precision, no synthetic spend",
  );
  await fixed();
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh();
  try {
    await check(db);
  } finally {
    await db.end();
  }
}
