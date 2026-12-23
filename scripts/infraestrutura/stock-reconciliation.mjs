// Isolated PostgreSQL only. Exercise the public commands, then replay inventory.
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
} from "./stock-setup.mjs";
import { stockAt, now, one, reconciled } from "./stock-flow.mjs";
import { work } from "./works.mjs";

export async function check(db) {
  const {
    fixed,
    c,
    a,
    stock,
    consumed,
    first,
    second,
    meterModel,
    makeMeter,
    location,
  } = await startStock(db);
  const { item_id, depot_id } = consumed;
  const supplier = await a.cmd("supplier", {
    name: "Materiais de ensaio",
    owner_id: uuid(302),
    specialty: "Material",
  });
  const w = await a.cmd("work", work);
  const req = await a.cmd("requisition", {
    work_id: w.id,
    item_id,
    quantity: 10,
    reason,
  });
  const purchase = async (document, quantity, linked = false) => {
    const po = await a.cmd("order", {
      supplier_id: supplier.id,
      document,
      due: "2031-01-01",
      work_id: linked ? w.id : undefined,
      ...confirmed,
      lines: [
        {
          item_id,
          quantity,
          unit_price: 2,
          requisition_id: linked ? req.id : undefined,
        },
      ],
    });
    return (await one(stock, "orders", { id: po.id })).lines[0].id;
  };
  const receive = (order_item_id, quantity, document) =>
    stock.cmd("receive", {
      order_item_id,
      quantity,
      depot_id,
      document,
      ...confirmed,
    });
  const balance = (filters) => stockAt(stock, item_id, filters);
  const unlinked = await purchase("AVULSO", 10);
  assert.equal((await balance()).needed, 20);
  await receive(unlinked, 10, "AVULSO-1");
  const split = await now(db);
  const verifyOutstanding = async (expected) => {
    assert.equal((await balance()).needed, expected);
    assert.equal((await balance({ work_id: w.id })).needed, expected);
    const report = await one(stock, "report_lines", {
      section: "stock",
      subset: "short",
    });
    assert.equal(report.id, item_id);
    assert.equal(report.cells[4], expected);
    const { stock: summary } = (await a.read("report")).data;
    const dashboard = (await stock.read("stock_summary")).data;
    assert.equal(dashboard.pending, summary.pending);
    assert.equal(
      dashboard.by_unit.find((unit) => unit.unit === "m").needed,
      expected,
    );
    assert.equal(summary.pending, 1);
    assert.equal(
      summary.by_unit.find((unit) => unit.unit === "m").needed,
      expected,
    );
    assert.equal(
      (await one(stock, "requisitions", { id: req.id })).outstanding,
      expected,
    );
  };
  await verifyOutstanding(10);

  const linked = await purchase("PINTURA", 8, true);
  await verifyOutstanding(10);
  const linkedDelivery = await receive(linked, 5, "PINTURA-1");
  await verifyOutstanding(5);
  assert.equal((await balance()).outstanding, 3);
  await stock.cmd("return_purchase", {
    id: linkedDelivery.id,
    depot_id,
    document: "DEVOLUÇÃO-1",
    quantity: 2,
    ...confirmed,
  });
  await verifyOutstanding(7);
  assert.equal((await balance()).outstanding, 5);
  assert.equal((await balance({ to: split })).needed, 10);
  assert.equal((await balance({ to: split })).received, 10);
  assert.equal((await balance({ from: split })).received, 3);
  assert.equal((await balance({ from: split })).needed, 7);
  console.log(
    "O05 PASS independent orders do not extinguish a work's requisition, net returns and cutoffs agree",
  );

  // 13 m have a known basis of R$ 26. Add a separate lot with no valuation.
  await addStock(a, item_id, depot_id, 20);
  const next = (await a.cmd("edition", { edition: 2030 })).id;
  const future = actor(db, 1, next);
  for (const task of ["stock", "cost"])
    await future.cmd("grant", { actor: uuid(1), task, active: true, reason });
  const dest = (
    await future.cmd("depot", { ...address, code: "T-30", label: "Destino" })
  ).id;
  const sku = (await future.cmd("item", cable)).id;
  const carry = {
    ...consumed,
    destination: next,
    destination_id: dest,
    destination_item_id: sku,
    quantity: 15,
    ...confirmed,
  };
  const key = randomUUID();
  const carried = await a.cmd("transfer", carry, key);
  assert.deepEqual(await a.cmd("transfer", carry, key), carried);
  assert.equal((await balance()).physical, 5);
  assert.equal((await stockAt(future, sku)).physical, 15);
  const lots = await db`
    select p.quantity,origin.basis,l.value from infra.movement_parts p
      join infra.movement_parts origin on origin.context_id=p.carried_context
        and origin.movement_id=p.carried_movement and origin.lot_id=p.carried_lot
      join infra.stock_lots l on l.context_id=p.context_id and l.id=p.lot_id
    where p.context_id=${next} and p.movement_id=${carried.destination_movement_id}
      and origin.context_id=${c} and origin.movement_id=${carried.id}
    order by l.created_at,l.id
  `;
  assert.deepEqual(
    lots.map((x) => [Number(x.quantity), x.basis, x.value]),
    [
      [10, "20.00", "20.00"],
      [3, "6.00", "6.00"],
      [2, null, null],
    ],
  );
  const hidden = await one(stock, "movements", { id: carried.id });
  assert.equal(hidden.basis, null);
  assert.equal(hidden.basis_partial, null);
  for (const [api, id] of [
    [a, carried.id],
    [future, carried.destination_movement_id],
  ]) {
    const detail = await one(api, "movements", { id });
    assert.equal(detail.basis, 26);
    assert.equal(detail.basis_partial, true);
  }
  const wNext = await future.cmd("work", { ...work, occurrence: "2030" });
  const apply = await future.cmd("move", {
    item_id: sku,
    depot_id: dest,
    quantity: 11,
    mode: "consume",
    work_id: wNext.id,
    reason,
  });
  const detail = await one(future, "movements", { id: apply.id });
  assert.equal(detail.basis, 22);
  assert.equal(detail.basis_partial, false);
  const undo = await future.cmd("reverse_move", { id: apply.id, ...confirmed });
  assert.equal((await one(future, "movements", { id: undo.id })).basis, -22);
  assert.equal((await stockAt(future, sku)).free, 15);
  assert.equal((await a.read("costs")).data.executed, 26);
  assert.equal((await future.read("costs")).data.executed, 0);
  console.log(
    "O04/O06 PASS three source lots, mixed valuation, FIFO basis restored on reversal, no second expense",
  );

  // A future booking belongs to the serialized unit. A physical return to
  // a different address must not free that unit or change its pickup.
  const asset_id = (await makeMeter("AGENDADO")).id;
  const unit = {
    item_id: meterModel.id,
    asset_id,
    quantity: 1,
    depot_id: first.id,
    reason,
  };
  const [{ end, later }] =
    await db`select (now()+interval '4 hours')::text as end,
    (now()+interval '6 hours')::text as later`;
  const reservation_id = (await stock.cmd("reserve", { ...unit, ends_at: end }))
    .id;
  const booking = await stock.cmd("reserve", {
    ...unit,
    starts_at: end,
    ends_at: later,
  });
  const readUnit = (filters) => stockAt(stock, meterModel.id, filters);
  const held = await readUnit();
  assert.equal(held.reserved, 1);
  assert.deepEqual(
    held.reservations.map((x) => x.ready),
    [true, false],
  );
  const field = await stock.cmd("move", {
    ...unit,
    mode: "field",
    custodian: "Conferência",
    location_id: await location(1),
    reservation_id,
  });
  assert.equal((await readUnit()).free, 0);
  await stock.cmd("collect", {
    id: field.id,
    depot_id: second.id,
    condition: "fit",
    quantity: 1,
    ...confirmed,
  });
  const returnedAt = await now(db);
  const after = await readUnit();
  assert.deepEqual([after.physical, after.reserved, after.free], [1, 1, 0]);
  assert.equal(after.reservations[0].id, booking.id);
  assert.equal(after.reservations[0].needs_transfer, true);
  assert.equal(after.reservations[0].current_depot_id, second.id);
  assert.equal(after.reservations[0].depot_id, first.id);
  assert.equal((await one(stock, "assets", { id: asset_id })).available, false);
  const secondOnly = await readUnit({ depot_id: second.id });
  assert.equal(secondOnly.free, 0);
  assert.equal(secondOnly.addresses[0].reserved, 1);
  assert.equal((await readUnit({ depot_id: first.id })).reserved, 0);
  const third = await a.cmd("depot", {
    ...address,
    code: "T-C",
    label: "Outro endereço",
  });
  const move = { ...unit, depot_id: second.id, destination_id: first.id };
  await assert.rejects(
    stock.cmd("transfer", { ...move, destination_id: third.id }),
    /reservado/,
  );
  const transfer = await stock.cmd("transfer", {
    ...move,
    pickup_id: booking.id,
  });
  assert.equal(
    (await one(stock, "movements", { id: transfer.id })).reversible,
    false,
  );
  const [transferLedger] = await db`select pickup_id from infra.stock_movements
    where context_id=${c} and id=${transfer.id}`;
  assert.equal(transferLedger.pickup_id, booking.id);
  await assert.rejects(
    stock.cmd("reverse_move", { id: transfer.id, ...confirmed }),
    /reservas/,
  );
  const restored = await readUnit();
  assert.equal(restored.reservations[0].current_depot_id, first.id);
  assert.equal(restored.reservations[0].needs_transfer, false);
  assert.equal(restored.free, 0);
  const history = await readUnit({ to: returnedAt, depot_id: second.id });
  assert.equal(history.reserved, 1);
  assert.equal(history.reservations[0].needs_transfer, false);
  await stock.cmd("release", { id: booking.id, reason });
  assert.equal((await readUnit()).free, 1);
  await assert.rejects(
    stock.cmd("transfer", {
      ...unit,
      destination_id: second.id,
      pickup_id: booking.id,
    }),
    /reserva mudou/,
  );
  console.log(
    "O06 PASS future reservation retained on a return to another depot, pickup restored, no double availability",
  );
  await reconciled(db);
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
