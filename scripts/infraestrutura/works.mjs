import assert from "node:assert/strict";
import { fresh, actor, uuid, unchanged } from "./local-db.mjs";
import { setup, contact } from "./service.mjs";
export const work = {
  title: "Pintura dos pavilhões",
  mode: "recurring",
  place: "Pavilhão de ensaio",
  scope: "Revisão de escopo",
  sector: "Pavilhões",
  owner_id: uuid(302),
  discipline: "Pintura",
  method: "quantity",
  unit: "m²",
  sections: [{ place: "Fachada", planned: 1000 }],
  periodicity: "edition",
  occurrence: "2028",
  lead_days: 30,
};
export const running = async (api, record) =>
  api.cmd("work_state", {
    id: record.id,
    version: record.version,
    state: "running",
    confirmed: true,
  });
export const budget = {
  kind: "approved",
  source: "Documento de homologação",
  reason: "Teste de orçamento",
  confirmed: true,
  lines: [{ label: "Tinta", quantity: 3, unit: "lata", unit_price: 500 }],
};
export async function check(db) {
  const fixed = await unchanged(db);
  const { c, admin: a, grant, location } = await setup(db);
  await grant(1, "cost");
  const center = (
    await a.cmd("cost_center", { label: "Montagem", code: "Ensaio" })
  ).id;
  const permanent = {
    ...work,
    mode: "permanent",
    title: "Pórtico de ensaio",
    method: "weighted",
    center_id: center,
    technician: "Responsável de teste",
    executor: "Equipe de teste",
    planned_start: "2028-01-02",
    due: "2028-05-10",
    steps: [
      { title: "Estrutura", weight: 40 },
      { title: "Acabamento", weight: 60 },
    ],
  };
  await assert.rejects(
    a.cmd("work", { ...permanent, steps: [{ title: "Teste", weight: 15 }] }),
    /100%/,
  );
  const p = await a.cmd("work", permanent),
    read = async (id) => (await a.read("work", { id })).data;
  assert.equal((await read(p.id)).mobilization, "undefined");
  const ps = await running(a, p),
    steps = (await read(p.id)).steps;
  const first = await a.cmd("progress", {
    ...ps,
    milestone_id: steps.find((x) => x.weight === 40).id,
    percent: 100,
  });
  assert.equal(first.progress, 40);
  const second = await a.cmd("progress", {
    ...first,
    milestone_id: steps.find((x) => x.weight === 60).id,
    percent: 25,
  });
  assert.equal(second.progress, 55);
  assert.equal((await read(p.id)).progress, 55);
  await assert.rejects(
    a.cmd("progress", {
      ...second,
      milestone_id: steps.find((x) => x.weight === 60).id,
      percent: 10,
    }),
    /justificativa/,
  );
  await assert.rejects(
    a.cmd("progress", { ...second, milestone_id: steps[0].id, percent: 120 }),
  );
  const progress = (await a.read("works")).data;
  assert.equal(progress.average, 55);
  assert.deepEqual(
    progress.rows[0].trend.map((x) => x[1]),
    [40, 55],
  );
  assert.equal(progress.rows[0].plan.complete, 1);
  console.log("O02 PASS 40 + 15 = 55, same physical progress in portfolio");
  const photo = {
    bytes: Buffer.from("%PDF-1.7\nTESTE\n%%EOF").toString("base64"),
    mime: "application/pdf",
    kind: "work",
    caption: "Escopo",
  };
  const w = await a.cmd("work", work);
  const run = await running(a, w);
  const sec = (await read(w.id)).sections[0];
  await assert.rejects(
    a.cmd("paint", { ...run, section_id: sec.id, applied: 730, deferred: 270 }),
    /razão/,
  );
  const measured = await a.cmd("paint", {
    ...run,
    section_id: sec.id,
    applied: 730,
    deferred: 270,
    reason: "Reprogramado em teste",
  });
  assert.equal(measured.progress, 73);
  const archived = await a.cmd("work_state", {
    ...measured,
    state: "done",
    confirmed: true,
    result: "730 executados",
  });
  const previous = await read(w.id);
  const card = (await a.read("works", { state: "done" })).data;
  assert.equal(card.rows[0].amounts.balance, 270);
  assert.equal(card.counts.all, 2);
  assert.equal(card.counts.done, 1);
  assert.equal(previous.sections[0].balance, 270);
  const next = (await a.cmd("edition", { edition: 2030 })).id;
  const plan = {
    ...archived,
    occurrence: "2030",
    scope: "Apenas saldo revisado",
    confirmed: true,
    destination: next,
    sections: [{ id: sec.id, planned: 270, carry: 270 }],
  };
  const future = await a.cmd("next_work", plan);
  await assert.rejects(a.cmd("next_work", plan), { code: "23505" });
  const futureData = (await actor(db, 1, next).read("work", { id: future.id }))
    .data;
  assert.equal(futureData.sections[0].planned, 270);
  assert.equal(futureData.sections[0].carry_over, 270);
  assert.equal(futureData.progress, null);
  assert.deepEqual(await read(w.id), previous);
  console.log("O03 PASS 1000 - 730 = 270 in 2030, unchanged source");
  await a.cmd("budget", budget);
  await a.cmd("commitment", {
    label: "Cobertura",
    source: "DOC-2",
    amount: 200,
  });
  const origin = await a.cmd("expense", {
    label: "Aquisição",
    amount: 1000,
    source: "DOC-1",
  });
  await a.cmd("allocate", {
    id: origin.id,
    work_id: p.id,
    amount: 600,
    reason: "Apropriação A",
  });
  await a.cmd("allocate", {
    id: origin.id,
    work_id: w.id,
    amount: 400,
    reason: "Apropriação B",
  });
  await assert.rejects(
    a.cmd("allocate", {
      id: origin.id,
      work_id: p.id,
      amount: 1,
      reason: "Excesso",
    }),
    /superior/,
  );
  const money = async (f) => (await a.read("costs", f)).data;
  const summary = await money();
  for (const t of ["safety", "office", "technical"]) await grant(1, t);
  const dash = (await a.read("summary")).data;
  const details = (await a.read("report")).data;
  assert.equal(dash.finance.executed, summary.executed);
  assert.equal(dash.finance.free, summary.free);
  assert.equal(details.portfolio.measured, dash.portfolio.measured);
  assert.equal(dash.prevention.applicable, 0);
  assert.equal(dash.office.sent, 0);
  assert.equal(dash.power.shortage, 0);
  assert.equal(dash.procurement.late, 0);
  const guest = (await actor(db, 4, c).read("summary")).data;
  assert(!guest.finance && !guest.prevention && !guest.office);
  await assert.rejects(
    a.read("summary", { from: "2029-01-01", to: "2028-01-01" }),
  );
  assert.deepEqual(
    [summary.approved, summary.executed, summary.balance, summary.free],
    [1500, 1000, 500, 300],
  );
  assert.equal((await money({ work_id: p.id })).executed, 600);
  assert.equal((await money({ work_id: w.id })).executed, 400);
  await assert.rejects(actor(db, 4, c).read("costs"), { code: "42501" });
  console.log(
    "O04 PASS 1500 / 1000 / 500 / 300, splits 600 / 400, no extra spend",
  );
  const vendors = await Promise.all(
    ["A", "B"].map((name) =>
      a.cmd("supplier", { name, specialty: "Pintura", owner_id: uuid(302) }),
    ),
  );
  const supplierOptions = (await a.read("suppliers", { id: vendors[1].id }))
    .data;
  assert.equal(supplierOptions.total, 1);
  assert.deepEqual(Object.keys(supplierOptions.rows[0]).sort(), [
    "id",
    "label",
    "specialty",
  ]);
  const directory = (await a.read("suppliers", { directory: true })).data;
  assert.equal(directory.total, 2);
  assert.equal(directory.counts.all, 2);
  for (const supplier of vendors)
    await a.cmd("quote", {
      work_id: w.id,
      supplier_id: supplier.id,
      valid_until: "2040-01-01",
      delivery_on: "2028-10-01",
      terms: "Ensaio",
      scope: "Fachada",
      lines: budget.lines,
      freight: 10,
    });
  const quotes = (await a.read("quotes", { work_id: w.id })).data;
  assert.equal(quotes.length, 2);
  assert.equal(quotes[0].total, 1510);
  await a.cmd("order_choice", {
    id: quotes[0].id,
    confirmed: true,
    reason: "Prazo",
  });
  const req = await a.cmd("open", {
    ...contact,
    location_id: await location(1),
    location_hint: "TESTE-1",
  });
  await a.cmd("expense", {
    label: "Execução",
    source: "DOC-3",
    request_id: req.id,
    amount: 22,
  });
  const convert = { request_id: req.id, id: p.id, version: second.version };
  await a.cmd("convert", convert);
  assert.equal((await a.cmd("convert", convert)).duplicate, true);
  assert.equal((await money({ work_id: p.id })).executed, 622);
  assert.equal((await money()).executed, 1022);
  console.log(
    "O08 PASS two comparable proposals and conversion without duplicating costs",
  );
  const base_revision = (await a.read("base_revision")).data;
  const geo = {
    shape: "point",
    path: [[3, 2]],
    base_revision,
    accuracy: "visual",
    source: "Teste",
  };
  await assert.rejects(
    a.cmd("work", { ...work, geometry: { ...geo, path: [] } }),
  );
  const linked = await a.cmd("work", { ...work, geometry: geo });
  assert.equal((await a.read("layers")).data.features[0].work_id, linked.id);
  const uploaded = await a.cmd("file", photo);
  await a.cmd("file_commit", { id: uploaded.id, work_id: linked.id });
  assert.equal(
    (await a.read("files", { work_id: linked.id })).data.rows[0].work_id,
    linked.id,
  );
  console.log("M02 PASS work and geometry atomic, file by reference");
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
