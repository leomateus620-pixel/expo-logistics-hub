import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { fresh, actor, uuid, unchanged } from "./local-db.mjs";
import { setup } from "./service.mjs";

export const base = {
  edition: 2026,
  source: "Gerencial de ensaio",
  source_key: "GER-2026",
  coverage: "Serviço de pintura",
  start_on: "2025-12-01",
  end_on: "2026-06-01",
  metric: "expense",
  unit: "BRL",
  granularity: "aggregate",
  rows: [
    { reference: "001", label: "Total gerencial de ensaio", value: "1000,00" },
  ],
};
const reconciliation = {
  reason: "Conciliação revisada em ambiente isolado",
  reconcile: true,
};
const denied = { code: "42501" };
const csvBody = (rows) => {
  const columns = [
    "reference",
    "date",
    "label",
    "value",
    "discipline",
    "supplier",
  ];
  return [
    columns.join(";"),
    ...rows.map((row) =>
      columns
        .map((k) => '"' + String(row[k] ?? "").replaceAll('"', '""') + '"')
        .join(";"),
    ),
  ].join("\n");
};
export const sourceFile = (rows) => ({
  kind: "history",
  caption: "Arquivo de origem para o ensaio",
  mime: "text/csv",
  bytes: Buffer.from(csvBody(rows)).toString("base64"),
});
const apiFor = (api) => {
  const history = async (filter = {}) =>
    (await api.read("history", filter)).data;
  const preview = (data) => history({ mode: "preview", ...data });
  const batch = (id) => history({ mode: "batch", id });
  const stage = async (data) => {
    const info = await preview(data);
    assert.equal(info.valid, true, JSON.stringify(info.errors));
    const upload = await api.cmd("file", sourceFile(data.rows));
    return {
      ...data,
      digest: info.digest,
      file_id: upload.id,
      confirmed: true,
    };
  };
  const send = async (data) => api.cmd("import", await stage(data));
  const reverse = (x, reason = "Estorno solicitado no ensaio") =>
    api.cmd("reverse_import", {
      id: x.id,
      version: x.version,
      confirmed: true,
      reason,
    });
  return { history, preview, batch, stage, send, reverse };
};
export async function check(db) {
  const fixed = await unchanged(db);
  const { c, grant } = await setup(db);
  const a = actor(db, 6, c); // A revocable cost grant, independent of the administrator.
  await grant(6, "cost");
  await grant(7, "cost");
  await grant(8, "stock");
  await grant(9, "safety");
  const b = actor(db, 7, c),
    stock = actor(db, 8, c),
    safety = actor(db, 9, c);
  const { history, preview, batch, stage, send, reverse } = apiFor(a);
  const discipline = (await a.cmd("discipline", { label: "Pintura" })).id;
  const vendorRequest = {
    name: "Empresa de homologação",
    specialty: "Pintura",
    owner_id: uuid(302),
  };
  const provider = (await a.cmd("supplier", vendorRequest)).id;
  await a.cmd("supplier", vendorRequest);
  const model = await history({ mode: "model" });
  assert.deepEqual(
    model.columns.map((column) => column.key),
    ["reference", "date", "label", "value", "discipline", "supplier"],
  );
  assert.equal(model.max_rows, 500);
  assert.equal(model.metrics.find((m) => m.id === "expense").digits, 2);
  assert.equal(model.suppliers.length, 2);
  assert.ok(model.disciplines.some((x) => x.id === discipline));
  const none = await history();
  assert.equal(none.total, 0);
  assert.deepEqual(none.totals, []);
  const revision = async () => (await a.read("revision")).revision;
  const baseline = await revision();
  const estimate = await preview(base);
  assert.deepEqual(
    [estimate.valid, estimate.count, estimate.total, estimate.remaining],
    [true, 1, 1000, 1000],
  );
  const errors = await preview({
    ...base,
    granularity: "detail",
    rows: [
      {
        reference: "x",
        date: "2026-02-31",
        label: "Erro de data",
        value: "10,001",
      },
      {
        reference: "X",
        date: base.end_on,
        label: "Valor inválido",
        value: "-52",
      },
      { reference: "=TESTE", date: "2026-01-01", label: "Fórmula", value: 1 },
      { reference: "004", date: "2025-11-30", value: "R$ 1.000" },
    ],
  });
  assert.equal(errors.valid, false);
  for (const [row, field] of [
    [2, "reference"],
    [3, "reference"],
    [2, "date"],
    [2, "value"],
    [3, "date"],
    [3, "value"],
    [4, "reference"],
    [5, "label"],
  ]) {
    assert(
      errors.errors.some((x) => x.row === row && x.field === field),
      row + " " + field,
    );
  }
  for (const bad of [
    { rows: [] },
    { rows: base.rows.concat(base.rows) },
    { edition: "Ano" },
    { metric: "other" },
    { unit: "USD" },
    { source: "" },
    { start_on: base.end_on },
  ]) {
    assert.equal((await preview({ ...base, ...bad })).valid, false);
  }
  assert.equal(await revision(), baseline);
  assert.equal((await history()).total, 0);
  assert.equal((await a.read("files", { kind: "history" })).data.total, 0);
  console.log(
    "O09 PASS model, source metadata, per-row errors, exclusive end and preview without writes",
  );
  for (const noAccess of [stock, safety, actor(db, 3, c), actor(db, null, c)]) {
    await assert.rejects(
      noAccess.read("history", { mode: "preview", ...base }),
      denied,
    );
    await assert.rejects(noAccess.cmd("import", base), denied);
    await assert.rejects(noAccess.cmd("file", sourceFile(base.rows)), denied);
  }
  await assert.rejects(
    a.cmd("file", {
      ...sourceFile(base.rows),
      bytes: Buffer.alloc(30).toString("base64"),
    }),
  );
  await assert.rejects(
    a.cmd("import", { ...base, confirmed: true, digest: estimate.digest }),
    /arquivo-fonte/,
  );
  const prepared = await stage(base),
    other = await apiFor(b).stage(base);
  await assert.rejects(
    a.cmd("import", { ...prepared, file_id: other.file_id }),
    /arquivo-fonte/,
  );
  await assert.rejects(
    a.cmd("import", { ...prepared, source: "Arquivo modificado" }),
    { code: "PT409" },
  );
  const key = randomUUID();
  const winners = await Promise.all([
    a.cmd("import", prepared, key),
    b.cmd("import", other),
  ]);
  const initial = winners.find((r) => !r.duplicate);
  assert(initial);
  assert.equal(winners.filter((r) => r.duplicate).length, 1);
  assert.equal(winners[0].id, winners[1].id);
  assert.deepEqual(await a.cmd("import", prepared, key), winners[0]);
  const first = await batch(initial.id);
  assert.equal(first.version, 1);
  assert.equal(first.edition, 2026);
  assert.equal(first.rows[0].reference, "001");
  assert.equal(first.effective.length, 1);
  assert.equal(first.effective[0].aggregate, true);
  assert.equal(first.effective[0].date, null);
  assert.equal((await a.read("files", { import_id: first.id })).data.total, 1);
  assert.equal(
    (await a.read("file", { id: first.file_id })).data.mime,
    "text/csv",
  );
  await assert.rejects(stock.read("file", { id: first.file_id }), denied);
  const again = {
    ...base,
    source_key: "OUTRO-ARQUIVO",
    rows: [{ ...base.rows[0], value: 1000 }],
  };
  assert.equal((await preview(again)).duplicate_id, initial.id);
  assert.equal((await send(again)).duplicate, true);
  assert.equal((await history()).total, 1);
  const changing = { ...base, rows: [{ ...base.rows[0], value: 1200 }] };
  assert.equal((await preview(changing)).valid, false);
  assert.equal(
    (
      await preview({
        ...base,
        source_key: "SOBREPOSICAO",
        start_on: "2026-01-01",
      })
    ).valid,
    false,
  );
  const partialRange = await history({ from: "2026-01-01", to: "2026-02-01" });
  assert.deepEqual(partialRange.totals, []);
  assert.equal(partialRange.excluded, 1);
  console.log(
    "O09 PASS concurrent duplicate, same content under another key, immutable source and no prorated estimate",
  );
  const section = {
    ...base,
    source_key: "TRECHO-A",
    granularity: "partial",
    rows: [
      {
        reference: "P-1",
        date: "2025-12-01",
        label: "Detalhe 1",
        value: "400,00",
        discipline: "Tintas",
        supplier: vendorRequest.name,
      },
    ],
  };
  const missing = await preview(section);
  assert.equal(missing.previous.id, initial.id);
  assert.equal(missing.pending.length, 2);
  assert.equal(missing.valid, false);
  const mappings = {
    disciplines: { Tintas: discipline },
    suppliers: { [vendorRequest.name]: provider },
  };
  const detailed = {
    ...section,
    ...reconciliation,
    mappings,
    previous_id: initial.id,
  };
  const results = await preview(detailed);
  assert.equal(results.valid, true, JSON.stringify(results.errors));
  assert.deepEqual(
    [results.rows[0].discipline_id, results.rows[0].supplier_id],
    [discipline, provider],
  );
  assert.deepEqual(
    [results.subtotal, results.total, results.remaining],
    [400, 1000, 600],
  );
  const badMap = await preview({
    ...detailed,
    mappings: { ...mappings, disciplines: { Tintas: randomUUID() } },
  });
  assert.equal(badMap.valid, false);
  const nextStage = await stage({
    ...detailed,
    source_key: "TRECHO-B",
    rows: [
      {
        ...detailed.rows[0],
        reference: "P-2",
        value: "600",
        date: "2026-02-15",
      },
    ],
  });
  const applied = await send(detailed);
  assert.equal(applied.version, 2);
  await assert.rejects(a.cmd("import", nextStage), { code: "PT409" });
  assert.equal(
    (await a.read("files", { id: nextStage.file_id })).data.total,
    0,
  );
  const current = await batch(applied.id);
  assert.deepEqual(
    current.effective.map((x) => x.value),
    [600, 400],
  );
  assert.deepEqual(
    current.effective.map((x) => x.aggregate),
    [true, false],
  );
  const currentTotals = (await history()).totals;
  assert.deepEqual(currentTotals, [
    {
      edition: 2026,
      metric: "expense",
      unit: "BRL",
      total: 1000,
      remaining: 600,
      groups: 1,
      partial: true,
    },
  ]);
  assert.equal((await history({ state: "all" })).total, 2);
  assert.deepEqual((await history({ state: "all" })).totals, currentTotals);
  assert.deepEqual((await batch(initial.id)).rows, first.rows);
  const over = await preview({
    ...detailed,
    source_key: "DUP",
    previous_id: applied.id,
    rows: [{ ...detailed.rows[0], reference: "P-3", value: 601 }],
  });
  assert.equal(over.valid, false);
  const repeated = await preview({
    ...detailed,
    source_key: "DUP",
    previous_id: applied.id,
    rows: [{ ...detailed.rows[0], value: 250 }],
  });
  assert(
    !repeated.valid &&
      repeated.errors.some((e) => e.field === "reference" && e.row === 2),
  );
  const remainder = {
    ...detailed,
    previous_id: applied.id,
    source_key: nextStage.source_key,
    rows: nextStage.rows,
  };
  const remaining = await send(remainder);
  assert.equal(remaining.remaining, 0);
  assert.equal((await history()).totals[0].partial, false);
  assert.equal(
    (await history({ from: "2026-02-15", to: "2026-02-16" })).totals[0].total,
    600,
  );
  assert.equal(
    (await history({ from: "2025-12-01", to: "2026-02-15" })).totals[0].total,
    400,
  );
  console.log(
    "O09 PASS local mappings, 400 detail + 600 aggregate = 1000, stale preview rejected, second parcel and day selection",
  );
  const full = {
    ...base,
    ...reconciliation,
    source_key: "DETALHE",
    granularity: "detail",
    previous_id: remaining.id,
    rows: [
      {
        reference: "A-1",
        date: "2026-03-10",
        label: "Revisado",
        value: "1012,57",
        discipline: "pintura",
      },
    ],
  };
  const newest = await send(full);
  assert.equal(newest.total, 1012.57);
  assert.equal((await batch(newest.id)).effective.length, 1);
  assert.equal((await history()).totals[0].total, 1012.57);
  await assert.rejects(reverse(initial), { code: "PT409" });
  await assert.rejects(reverse(newest, ""));
  const undo = await reverse(newest);
  assert.equal(undo.restored_id, remaining.id);
  assert.equal((await history()).totals[0].total, 1000);
  await assert.rejects(reverse(newest), { code: "PT409" });
  await reverse(remaining);
  assert.equal((await history()).totals[0].remaining, 600);
  await reverse(applied);
  assert.equal((await history()).totals[0].remaining, 1000);
  assert.equal((await history({ state: "reversed" })).total, 3);
  assert.equal(
    (await batch(applied.id)).reversal_reason,
    "Estorno solicitado no ensaio",
  );
  const financial = (await a.read("costs")).data;
  assert.equal(financial.executed, 0);
  assert.equal(financial.approved, null);
  assert.equal((await a.read("requests")).data.total, 0);
  assert.equal(
    (
      await db`select count(*)::int n from infra.stock_movements where context_id=${c}`
    )[0].n,
    0,
  );
  assert.equal((await reverse(initial)).restored_id, null);
  assert.deepEqual((await history()).totals, []);
  assert.equal((await batch(initial.id)).state, "reversed");
  assert.equal((await preview(base)).valid, false);
  console.log(
    "O09 PASS full replacement, reversal chain, intact file trace and zero operational facts fabricated",
  );
  const rows = Array.from({ length: 500 }, (_, i) => ({
    reference: "LT-" + i,
    label: "Ensaio de material por linha " + i,
    date: "2026-05-01",
    value: "1,125",
    discipline: "Pintura",
  }));
  const consumed = {
    ...base,
    source_key: "CABOS",
    coverage: "Cabos",
    metric: "consumed",
    unit: "m",
    granularity: "detail",
    rows,
  };
  const started = performance.now();
  const large = await preview(consumed);
  const elapsed = performance.now() - started;
  assert(large.valid);
  assert.equal(large.rows.length, 500);
  assert.equal(
    (await preview({ ...consumed, rows: [...rows, rows[0]] })).valid,
    false,
  );
  const testBatch = await send(consumed);
  assert.equal(testBatch.total, 562.5);
  const different = {
    ...consumed,
    unit: "un",
    source_key: "PECAS",
    coverage: "Peças",
    rows: [{ ...rows[0], value: "2" }],
  };
  const protocolTotals = {
    ...different,
    source_key: "PROTOCOLOS",
    coverage: "Protocolos",
    metric: "received",
  };
  assert.equal(
    (await preview({ ...protocolTotals, rows: [rows[0]] })).valid,
    false,
  );
  await send(different);
  await send(protocolTotals);
  const byMetric = await history({ edition: 2026, metric: "consumed" });
  assert.equal(byMetric.totals.length, 2);
  assert.equal(byMetric.totals.find((x) => x.unit === "m").total, 562.5);
  assert.equal(byMetric.totals.find((x) => x.unit === "un").total, 2);
  assert.equal((await history({ edition: 2028 })).total, 0);
  assert.equal((await history({ limit: 2, offset: 2 })).rows.length, 1);
  await grant(6, "cost", false);
  await assert.rejects(a.cmd("import", prepared, key), denied);
  await assert.rejects(a.read("history"), denied);
  await assert.rejects(a.read("file", { id: first.file_id }), denied);
  console.log(
    "O09 PASS 500 mapped rows preview_ms",
    Number(elapsed.toFixed(1)),
    "separate units, paging, ACL on replay",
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
