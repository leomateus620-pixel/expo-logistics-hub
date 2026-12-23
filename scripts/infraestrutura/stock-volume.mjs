import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { fresh, uuid } from "./local-db.mjs";
import { startStock, reason } from "./stock-setup.mjs";

export async function check(db) {
  const { fixed, c, a, consumed, first } = await startStock(db);
  const count = 2500;
  await db.begin(async (tx) => {
    await tx`select set_config('request.jwt.claim.sub',${uuid(1)},true),set_config('infra.operation_key',gen_random_uuid()::text,true)`;
    await tx`
      insert into infra.items(context_id,catalog_id,code,specification)
      select ${c},i.catalog_id,'ENS-'||n,'Variante de carga '||n from infra.items i
      cross join generate_series(1,${count}::int) n where i.context_id=${c} and i.id=${consumed.item_id}
    `;
    await tx`
      insert into infra.stock_lots(context_id,item_id,origin,initial_quantity)
        select context_id,id,'count',100 from infra.items where context_id=${c} and code like 'ENS-%'
    `;
    await tx`
      select infra.post_stock(${c},jsonb_populate_record(null::infra.stock_movements,
        jsonb_build_object('kind','count','item_id',l.item_id,'destination_id',${first.id}::uuid,
          'quantity',100,'condition','fit','reason',${reason}::text)),l.id)
      from infra.stock_lots l where l.context_id=${c}
    `;
  });
  for (const rel of [
    "items",
    "stock_movements",
    "stock_lots",
    "stock_positions",
    "movement_parts",
  ]) {
    await db.unsafe("analyze infra." + rel);
  }
  const explain = async (name, query, args = []) => {
    const [row] = await db.unsafe(
      "explain (analyze,buffers,format json) " + query,
      args,
    );
    const plan = row["QUERY PLAN"][0];
    console.log(name, {
      ms: plan["Execution Time"],
      rows: plan.Plan["Actual Rows"],
      node: plan.Plan["Node Type"],
      hit: plan.Plan["Shared Hit Blocks"],
      disk: plan.Plan["Temp Written Blocks"],
    });
    return plan;
  };
  const [target] =
    await db`select id from infra.items where context_id=${c} and code='ENS-1234'`;
  const ledger = await explain(
    "movement lookup",
    "select id from infra.stock_movements where context_id=$1 and item_id=$2 order by at desc limit 20",
    [c, target.id],
  );
  assert.ok(JSON.stringify(ledger).includes("infra_stock_item"));
  await explain("stock_totals", "select * from infra.stock_totals($1,$2)", [
    c,
    {},
  ]);
  const samples = [];
  for (let i = 0; i < 6; i++) {
    const started = performance.now();
    const page = (await a.read("stock", { limit: 30, offset: i * 30 })).data;
    samples.push(Number((performance.now() - started).toFixed(1)));
    assert.equal(page.total, count + 4);
    assert.equal(page.rows.length, 30);
  }
  const narrow = (await a.read("stock", { q: "ENS-1234" })).data;
  assert.equal(narrow.total, 1);
  assert.equal(narrow.rows[0].physical, 100);
  const [totals] = await db`select infra.stock_summary(${c},'{}') summary`;
  assert.equal(
    totals.summary.by_unit.find((u) => u.unit === "m").physical,
    count * 100,
  );
  console.log(
    "PASS real RPC, rows",
    count + 4,
    "pages",
    samples.length,
    "times_ms",
    samples,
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
