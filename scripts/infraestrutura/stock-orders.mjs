import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fresh, uuid, actor } from "./local-db.mjs";
import { startStock, confirmed, reason, cable } from "./stock-setup.mjs";
import { budget, work } from "./works.mjs";

export async function check(db) {
  const { fixed, a, c, stock, consumed, reusable, meterModel, first } =
    await startStock(db);
  const { item_id, depot_id } = consumed;
  const supplier = await a.cmd("supplier", {
    name: "Cotação de teste",
    owner_id: uuid(302),
    specialty: "Fornecimento",
  });
  const supplier_id = supplier.id;
  const due = "2031-12-01";
  const order = {
    supplier_id,
    ...confirmed,
    document: "F-001",
    due,
    lines: [{ item_id, quantity: 500, unit_price: 2 }],
  };
  const plan = await a.cmd("requisition", {
    item_id,
    quantity: 500,
    phase: "plan",
    reason,
  });
  order.lines[0].requisition_id = plan.id;
  await assert.rejects(stock.cmd("order", order), { code: "42501" });
  await assert.rejects(a.cmd("order", order), /requisição/);
  await a.cmd("requisition", {
    id: plan.id,
    version: plan.version,
    phase: "request",
    reason,
  });
  await a.cmd("budget", budget);
  await a.cmd("commitment", {
    label: "Compromisso avulso",
    amount: 200,
    source: "F-002",
  });
  const purchase = await a.cmd("order", order);
  const readOrder = async (id = purchase.id, as = a) =>
    (await as.read("orders", { id })).data.rows[0];
  const costs = async (filter) => (await a.read("costs", filter)).data;
  const before = await costs();
  assert.equal(before.committed, 1200);
  assert.equal(before.executed, 0);
  const buy = (await readOrder()).lines[0];
  assert.equal(buy.outstanding, 500);
  assert.equal((await readOrder(purchase.id, stock)).lines[0].amount, null);
  await assert.rejects(actor(db, 2, c).read("orders"), /restrita/);
  const committed = before.commitments.find(
    (t) => t.document === order.document,
  );
  await assert.rejects(
    a.cmd("expense", {
      label: "Duplicaria",
      amount: 10,
      source: "F-003",
      commitment_id: committed.id,
    }),
    /incompatível/,
  );
  const firstPart = {
    order_item_id: buy.id,
    depot_id,
    document: "NF-1",
    quantity: 300,
    ...confirmed,
  };
  const key = randomUUID();
  const receipt = await stock.cmd("receive", firstPart, key);
  assert.deepEqual(await stock.cmd("receive", firstPart, key), receipt);
  assert.equal((await stock.cmd("receive", firstPart)).duplicate, true);
  await assert.rejects(
    stock.cmd("receive", { ...firstPart, quantity: 301 }),
    /outros dados/,
  );
  await assert.rejects(
    stock.cmd("receive", { ...firstPart, document: "NF-X", quantity: 201 }),
    /falta receber/,
  );
  assert.equal((await readOrder()).lines[0].outstanding, 200);
  assert.equal((await costs()).executed, 600);
  assert.equal((await costs()).committed, 600);
  const secondPart = { ...firstPart, document: "NF-2", quantity: 200 };
  const [ra, rb] = await Promise.all([
    stock.cmd("receive", secondPart),
    a.cmd("receive", secondPart),
  ]);
  assert.equal(ra.id, rb.id);
  assert.equal((await readOrder()).lines[0].receipts.length, 2);
  assert.equal((await readOrder()).open, false);
  const w1 = await a.cmd("work", work);
  const w2 = await a.cmd("work", { ...work, title: "Frente de ensaio 2" });
  await a.cmd("allocate", {
    id: receipt.cost_id,
    work_id: w1.id,
    amount: 600,
    reason,
  });
  await a.cmd("allocate", {
    id: ra.cost_id,
    work_id: w2.id,
    amount: 400,
    reason,
  });
  const summary = await costs();
  assert.deepEqual(
    [summary.approved, summary.executed, summary.balance, summary.free],
    [1500, 1000, 500, 300],
  );
  assert.equal((await costs({ work_id: w1.id })).executed, 600);
  assert.equal((await costs({ work_id: w2.id })).executed, 400);
  await assert.rejects(
    stock.cmd("return_purchase", {
      id: receipt.id,
      depot_id,
      document: "Estorno",
      quantity: 1,
      ...confirmed,
    }),
    /apropriações/,
  );
  console.log(
    "O04 O08 PASS two deliveries, same key, same document race, receipt split 600 + 400 = 1000",
  );
  const quote = {
    work_id: w1.id,
    supplier_id,
    scope: "Material",
    delivery_on: due,
    valid_until: due,
    freight: 0.01,
    terms: "Teste",
    lines: [
      { label: "Conjunto de teste", quantity: 3, unit: "un", unit_price: 1 },
      { label: "Cabo", quantity: 2, unit: "m", unit_price: 0.5 },
    ],
  };
  await a.cmd("quote", quote);
  const selected = (await a.read("quotes")).data[0];
  const linked = {
    supplier_id,
    document: "P-002",
    due,
    quote_id: selected.id,
    work_id: w1.id,
    ...confirmed,
    lines: selected.lines.map((x) => ({
      quote_item_id: x.id,
      item_id: x.unit === "un" ? reusable.item_id : item_id,
    })),
  };
  await assert.rejects(a.cmd("order", linked), /escolha/);
  await a.cmd("order_choice", { id: selected.id, ...confirmed });
  const ordered = await a.cmd("order", linked);
  const details = (await readOrder(ordered.id)).lines;
  assert.equal(
    details.reduce((n, l) => n + l.amount, 0),
    4.01,
  );
  const id = details.find((l) => l.unit === "un").id;
  let rec;
  for (let i = 0; i < 3; i++)
    rec = await stock.cmd("receive", {
      ...firstPart,
      order_item_id: id,
      document: "PARTE-" + i,
      quantity: 1,
    });
  assert.equal((await costs()).executed, 1003.01);
  await stock.cmd("return_purchase", {
    id: rec.id,
    depot_id,
    document: "Estorno 1",
    quantity: 1,
    ...confirmed,
  });
  const partial = (await readOrder(ordered.id)).lines.find((l) => l.id === id);
  assert.equal(partial.received, 2);
  assert.equal(partial.outstanding, 1);
  await stock.cmd("receive", {
    ...firstPart,
    order_item_id: id,
    document: "Reposição",
    quantity: 1,
  });
  assert.equal((await costs()).executed, 1003.01);
  console.log(
    "O08 PASS quoted lines, freight and cent rounding, partial supplier return and replacement",
  );
  const serialized = await a.cmd("order", {
    ...order,
    document: "P-MED",
    lines: [{ item_id: meterModel.id, quantity: 2, unit_price: 10 }],
  });
  const line = (await readOrder(serialized.id)).lines[0];
  const delivery = {
    order_item_id: line.id,
    depot_id: first.id,
    document: "NF-MED",
    quantity: 2,
    ...confirmed,
  };
  await assert.rejects(stock.cmd("receive", delivery), /patrimônio/);
  const asset = { code: "A-TESTE", serial: "Ensaio-01" };
  await assert.rejects(
    stock.cmd("receive", { ...delivery, assets: [asset, asset] }),
    { code: "23505" },
  );
  assert.equal((await readOrder(serialized.id)).lines[0].received, 0);
  assert.equal((await costs()).executed, 1003.01);
  await stock.cmd("receive", {
    ...delivery,
    assets: [asset, { code: "B-TESTE", serial: "Ensaio-02" }],
  });
  assert.equal((await costs()).executed, 1023.01);
  assert.equal(
    (await db`select count(*)::int count from infra.assets`)[0].count,
    2,
  );
  console.log(
    "PASS duplicate serial rolls back delivery and financial effects",
  );
  const tiny = await stock.cmd("item", {
    ...cable,
    label: "Cabo de ensaio",
    code: "ALIQ",
    specification: "Fração",
  });
  const fraction = await a.cmd("order", {
    ...order,
    document: "P-FRAC",
    lines: [{ item_id: tiny.id, quantity: 3, unit_price: 0.3333 }],
  });
  const purchaseLine = (await readOrder(fraction.id)).lines[0];
  const received = await stock.cmd("receive", {
    ...firstPart,
    order_item_id: purchaseLine.id,
    document: "NF-FRAC",
    quantity: 3,
  });
  const usage = {
    mode: "consume",
    depot_id,
    item_id: tiny.id,
    work_id: w1.id,
    quantity: 1,
    reason,
  };
  const split = async () =>
    Number(
      (
        await db`select sum(amount) total from infra.cost_allocations where context_id=${c} and cost_id=${received.cost_id}`
      )[0].total,
    );
  await stock.cmd("move", usage);
  assert.equal(await split(), 0.33);
  const middle = await stock.cmd("move", usage);
  assert.equal(await split(), 0.67);
  await stock.cmd("move", usage);
  assert.equal(await split(), 1);
  await stock.cmd("reverse_move", { id: middle.id, ...confirmed });
  assert.equal(await split(), 0.66);
  await stock.cmd("move", usage);
  assert.equal(await split(), 1);
  assert.equal((await costs()).executed, 1024.01);
  console.log(
    "O04 PASS stock basis conserved through 0.33 + 0.34 + 0.33, reversal and reapplication",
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
