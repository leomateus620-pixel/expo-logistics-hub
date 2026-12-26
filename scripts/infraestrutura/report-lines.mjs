import assert from "node:assert/strict";
import { fresh, actor, uuid } from "./local-db.mjs";
import { contact } from "./service.mjs";
import { work, budget, running } from "./works.mjs";
import { startStock, addStock, confirmed } from "./stock-setup.mjs";
import { sampleTerm, terms } from "./stock-loan.mjs";
import { day, proof } from "./documents-safety.mjs";
import { entryInput, pointInput } from "./energy.mjs";

const denied = { code: "42501" };
const ticketData = { ...contact, location_hint: "TESTE-1" };
const interval = {
  from: "2026-12-01T09:02:00-03:00",
  to: "2026-12-01T09:21:00-03:00",
};
const date = (day, time = "00:00:00") =>
  "2026-12-" + String(day).padStart(2, "0") + "T" + time + "-03:00";
const read = async (api, section, f = {}) => {
  const { data } = await api.read("report_lines", { section, ...f });
  assert.equal(data.section, section);
  assert.ok(data.units && data.clock && data.columns.length);
  assert(data.rows.length <= Math.min(f.limit ?? 30, 100));
  for (const row of data.rows) {
    assert.match(row.id, /^[a-f0-9-]{36}$/);
    if (row.link !== null)
      assert.match(
        row.link,
        /^(?:obras|oficios|demandas)\/[a-f0-9-]{36}$|^(?:materiais|energia)$|^materiais\/emprestimos\/[a-f0-9-]{36}$/,
      );
    assert.equal(row.cells.length, data.columns.length, section);
    assert(
      row.cells.every(
        (x) => x === null || typeof x === "string" || Number.isFinite(x),
      ),
    );
  }
  for (const hidden of [
    contact.email,
    contact.company,
    contact.phone,
    contact.description,
    contact.contact,
    terms.contact,
    terms.borrower,
    "Texto restrito",
    "NomeReservado",
  ])
    assert(
      !JSON.stringify(data).includes(hidden),
      "Private field in " + section,
    );
  return data;
};
const totals = async (api, f = {}) => (await api.read("summary", f)).data;
const sum = (page, column = -1) =>
  page.rows.reduce((n, row) => n + row.cells.at(column), 0);

async function checkService(x) {
  const { a, db, c, location } = x;
  const loc = await location(1);
  const [{ id: shift_id }] =
    await db`select id from infra.shifts where context_id=${c}`;
  const field = actor(db, 2, c),
    viewer = actor(db, 9, c);
  const one = await a.cmd("open", ticketData);
  await a.cmd("open", ticketData);
  const duplicate = await a.cmd("open", { ...ticketData, different: true });
  await a.cmd("merge", { ...duplicate, target: one.id, ...confirmed });
  const dispatched = await a.cmd("claim", {
    ...(await a.cmd("queue", one)),
    shift_id,
  });
  const mine = await read(field, "received");
  assert.equal(mine.rows[0].link, "demandas/" + one.id);
  const finish = async (item) => ({
    ...(await field.cmd("arrive", item)),
    no_photo_reason: "Ensaio",
    ...confirmed,
  });
  const blocked = await field.cmd("finish", {
    ...(await finish(dispatched)),
    outcome: "exhibitor",
    cause: "access",
    reply: "Retire o caminhão.",
  });
  assert.equal((await read(field, "received")).total, 0);
  const assigned = await a.cmd("claim", {
    ...(await a.cmd("ready", blocked)),
    shift_id,
  });
  await field.cmd("finish", {
    ...(await finish(assigned)),
    outcome: "done",
    reply: "Ligação feita.",
  });
  assert.equal((await totals(field)).received, 0);
  const later = await a.cmd("open", ticketData);
  const edge = await a.cmd("open", { ...ticketData, entry_code: "B" });
  // The owner adjusts the clock in this synthetic DB only, after exercising
  // all the real commands. Clients cannot override server event times.
  await db.unsafe(`create function public.tm(minutes int) returns timestamptz language sql immutable as $$
  select '2026-12-01 08:00-03'::timestamptz+make_interval(mins=>minutes)
 $$;
 update infra.requests set created_at=tm(0);
 update infra.request_events set at=tm(case action when 'open' then 0 when 'queue' then 1 when 'claim' then case when previous_sequence=1 then 5 else 65 end
  when 'arrive' then case when previous_sequence=1 then 20 else 70 end when 'finish' then case when state='done' then 80 else 25 end when 'ready' then 60 else 1 end);
 update infra.contacts set created_at=tm(0);
 update infra.queue_entries set entered_at=tm(case sequence when 1 then 1 else 60 end),left_at=tm(case sequence when 1 then 5 else 65 end);
 update infra.visits set dispatched_at=tm(case outcome when 'done' then 65 else 5 end),arrived_at=tm(case outcome when 'done' then 70 else 20 end),
  finished_at=tm(case outcome when 'done' then 80 else 25 end);`);
  for (const [record, minutes] of [
    [later, 62],
    [edge, 81],
  ]) {
    await db`update infra.requests set created_at=tm(${minutes}) where id=${record.id}`;
    await db`update infra.request_events set at=tm(${minutes}) where request_id=${record.id}`;
  }
  for (const f of [
    {},
    interval,
    { to: date(1, "08:22:00") },
    { from: date(1), to: date(1, "09:20:00") },
    { ...interval, sector: "Outro" },
    { ...interval, service: "energy" },
  ]) {
    const summary = await totals(a, f),
      report = (await a.read("report", f)).data;
    for (const key of [
      "received",
      "completed",
      "cohort_done",
      "pending",
      "queue",
      "initial_queue",
      "consolidated",
      "visits",
      "returns",
      "first_closed",
      "first_resolved",
      "first",
      "service",
      "total",
      "waiting",
      "internal",
      "exhibitor",
    ]) {
      const lines = await read(a, key, f);
      const value = (k) => (typeof k === "object" ? k.n : k);
      assert.equal(value(summary[key]), lines.total, key + " summary");
      assert.equal(value(report[key]), lines.total, key + " report");
    }
    for (const [cause, n] of Object.entries(summary.reasons))
      assert.equal((await read(a, "reasons", { ...f, cause })).total, n);
  }
  const partial = await read(a, "visits", { to: date(1, "08:22:00") });
  assert.equal(partial.rows[0].cells[6], null);
  assert.equal(partial.rows[0].cells[7], "Em atendimento");
  assert.equal(partial.rows[0].cells[8], null);
  assert.equal(
    (await read(a, "pending", { to: date(1, "08:22:00"), state: "working" }))
      .total,
    1,
  );
  assert.equal(
    (await read(a, "pending", { to: date(1, "08:22:00"), state: "done" }))
      .total,
    0,
  );
  assert.equal((await read(a, "consolidated")).total, 2);
  assert.equal((await read(a, "reasons", { cause: "access" })).total, 1);
  assert.equal((await read(a, "reasons", { cause: "cabling" })).total, 0);
  assert.equal((await read(a, "first")).rows[0].cells[9], 1200);
  assert.equal(sum(await read(a, "exhibitor")), 2100);
  assert.equal(sum(await read(a, "total")), 4800);
  assert.equal((await read(a, "visits")).total, 2);
  assert.equal((await read(a, "received", interval)).rows[0].id, later.id);
  assert.equal((await read(a, "completed", interval)).rows[0].id, one.id);
  assert.equal((await read(a, "cohort_done", interval)).total, 0);
  assert.equal((await read(a, "initial_queue", interval)).total, 1);
  const paged = await read(a, "received", { limit: 1, offset: 1 });
  assert.equal(paged.rows[0].id, later.id);
  assert.equal((await read(a, "received", { offset: 99 })).total, 3);
  assert.equal((await read(a, "received", { offset: 99 })).rows.length, 0);
  assert.equal((await read(viewer, "received")).rows[0].link, null);
  await a.cmd("open", {
    ...ticketData,
    location_hint: "NomeReservado",
    sector: "NomeReservado",
  });
  assert.equal((await totals(viewer, { sector: "NomeReservado" })).received, 0);
  assert.equal(
    (await read(viewer, "received", { sector: "A conferir" })).total,
    1,
  );
  await assert.rejects(read(a, "reasons", { cause: "invalid" }), /causa/);
  await assert.rejects(
    read(a, "received", { to: date(1), from: date(1) }),
    /período/,
  );
  await assert.rejects(read(a, "queue", { offset: -1 }));
  console.log(
    "D04 F06 PASS half-open intervals, history at cutoff, 2 merged intakes, cohort 0 vs completed 1, 1200/2100/4800 s and role redaction",
  );
  return { ticket: later, loc };
}

async function checkBuying(x, ticket) {
  const { a, db, c, stock, first, consumed } = x;
  const request_id = ticket.id;
  const sector = "Pavilhões";
  const { id: supplier_id } = await a.cmd("supplier", {
    name: "Empresa de ensaio",
    owner_id: uuid(302),
    specialty: "Pintura",
  });
  const competence = "2026-12-01";
  await a.cmd("budget", { ...budget, competence, request_id });
  await a.cmd("budget", { ...budget, competence, request_id, kind: "study" });
  const plan = await a.cmd("commitment", {
    request_id,
    competence,
    label: "Serviço sem obra",
    amount: 200,
    source: "Plano de ensaio",
  });
  const spend = {
    request_id,
    competence,
    commitment_id: plan.id,
    label: "Visita sem obra",
    source: "Despesa de ensaio",
    amount: 100,
  };
  await assert.rejects(
    a.cmd("expense", { ...spend, competence: "2026-11-30" }),
    /Compromisso/,
  );
  const expense = await a.cmd("expense", spend);
  await assert.rejects(
    a.cmd("reverse_cost", {
      id: expense.id,
      ...confirmed,
      competence: "2026-11-30",
    }),
    /anteceder/,
  );
  await a.cmd("reverse_cost", {
    id: expense.id,
    ...confirmed,
    competence: "2026-12-03",
  });
  const order = await a.cmd("order", {
    request_id,
    ...confirmed,
    document: "Pedido de ensaio",
    supplier_id,
    due: "2026-12-02",
    lines: [{ item_id: consumed.item_id, quantity: 10, unit_price: 10 }],
  });
  const order_item_id = (await stock.read("orders", { id: order.id })).data
    .rows[0].lines[0].id;
  const piece = {
    order_item_id,
    ...confirmed,
    depot_id: first.id,
    quantity: 6,
  };
  const receipt = await stock.cmd("receive", {
    ...piece,
    document: "Entrada 1",
  });
  const returned = await stock.cmd("return_purchase", {
    id: receipt.id,
    ...confirmed,
    depot_id: first.id,
    quantity: 2,
    document: "Devolução parcial",
  });
  const replacement = await stock.cmd("receive", {
    ...piece,
    document: "Entrada 2",
  });
  await db`update infra.commitments set competence='2026-12-01' where context_id=${c} and ordered`;
  await db`update infra.orders set created_at='2026-12-01T09:00:00-03' where id=${order.id}`;
  await db`update infra.items set created_at='2026-12-01T09:00:00-03' where id=${consumed.item_id}`;
  for (const [part, n] of [
    [receipt, 2],
    [returned, 3],
    [replacement, 4],
  ]) {
    const mark = date(n, "09:00:00");
    await db`update infra.cost_entries set competence=${mark.slice(0, 10)} where context_id=${c} and id=${part.cost_id}`;
    if (n === 3) {
      await db`update infra.purchase_returns set at=${mark} where id=${part.id}`;
      await db`update infra.stock_movements set at=${mark} where purchase_return_id=${part.id}`;
    } else {
      await db`update infra.receipts set at=${mark} where id=${part.id}`;
      await db`update infra.stock_movements set at=${mark} where receipt_id=${part.id} and kind='receipt'`;
    }
  }
  for (const [cut, spent, owed, remaining] of [
    [2, 100, 200, 10],
    [3, 160, 140, 4],
    [4, 40, 260, 6],
    [5, 100, 200, 0],
  ]) {
    const f = { sector, from: date(1), to: date(cut) };
    const { finance, procurement } = await totals(a, f);
    assert.deepEqual(
      [finance.approved, finance.executed, finance.committed],
      [1500, spent, owed],
    );
    assert.equal(finance.free, 1500 - spent - owed);
    for (const subset of ["approved", "committed", "study", "executed"]) {
      const page = await read(a, "finance", { ...f, subset });
      assert.equal(sum(page), finance[subset], subset);
    }
    const filtered = await totals(a, { ...f, state: "working" });
    assert.deepEqual(filtered.finance, finance);
    const asOf = (await a.read("costs", { from: f.from, to: f.to })).data;
    const original = asOf.ledger.find((x) => x.id === expense.id);
    assert.equal(original.reversed, cut > 3);
    assert.equal(original.available, cut > 3 ? 0 : 100);
    const orders = await read(stock, "procurement", f);
    assert.equal(orders.total, procurement.orders);
    assert.equal(
      (await read(stock, "procurement", { ...f, subset: "open" })).total,
      procurement.open,
    );
    assert.equal(
      (await read(stock, "procurement", { ...f, subset: "late" })).total,
      procurement.late,
    );
    assert.equal(orders.rows[0].cells[7], remaining ? remaining + " m" : null);
    const levels = await read(stock, "stock", f);
    assert.equal(
      levels.rows.find((x) => x.id === consumed.item_id).cells[4],
      remaining,
    );
    assert.equal(
      (await read(a, "finance", { ...f, sector: "Outro" })).total,
      0,
    );
  }
  assert.equal((await read(a, "procurement", { from: date(5) })).total, 0);
  assert.equal(
    (await read(a, "procurement", { from: date(2), to: date(3) })).total,
    1,
  );
  assert.equal(
    sum(await read(a, "finance", { from: date(3), to: date(4) })),
    -120,
  );
  assert.equal(
    (await read(a, "finance", { limit: 1, offset: 1 })).rows.length,
    1,
  );
  const item = (await read(a, "finance", { limit: 1, offset: 1 })).rows[0];
  assert.deepEqual((await read(a, "finance")).rows[1], item);
  await assert.rejects(read(stock, "finance"), denied);
  console.log(
    "D04 O04 O08 PASS four cutoffs, 10/4/6/0 m to receive, request sector, dated reversal, net cost and commitments reconciled",
  );
  return supplier_id;
}

async function checkResources(x, supplier_id, location_id) {
  const { a, db, c, grant, reusable, first, stock, makeMeter } = x;
  const viewer = actor(db, 9, c),
    outsider = actor(db, 5, c);
  for (const role of ["safety", "office", "templates"]) await grant(1, role);
  for (const who of [outsider, actor(db, 3, c), actor(db, null, c)])
    await assert.rejects(read(who, "received"), denied);
  for (const section of [
    "procurement",
    "finance",
    "stock",
    "loans",
    "power",
    "meters",
    "prevention",
    "office",
  ]) {
    await assert.rejects(read(viewer, section), denied);
  }
  await assert.rejects(read(a, "unknown"), denied);
  await assert.rejects(
    read(a, "finance", { subset: "approved_only" }),
    /recorte/,
  );
  const project = await running(
    a,
    await a.cmd("work", { ...work, impact: "access", supplier_id }),
  );
  const section_id = (await a.read("work", { id: project.id })).data.sections[0]
    .id;
  await a.cmd("paint", {
    ...project,
    section_id,
    applied: 730,
    deferred: 270,
    reason: "Exclusivo de homologação",
  });
  const previous = await totals(a);
  assert.equal(previous.prevention.undefined, 1);
  assert.equal((await read(a, "prevention", { subset: "undefined" })).total, 1);
  const portfolio = await read(viewer, "portfolio");
  assert.equal(portfolio.total, previous.portfolio.total);
  assert.equal(previous.portfolio.progress, 73);
  assert.equal(sum(portfolio, 6), 73);
  assert.equal((await read(viewer, "milestones")).rows[0].cells.at(-1), 270);
  for (const subset of [
    "measured",
    "critical",
    "overdue",
    "collection",
    "active",
  ]) {
    assert.equal(
      (await read(viewer, "portfolio", { subset })).total,
      previous.portfolio[subset],
    );
  }
  const rule = {
    label: "Conferência",
    mandatory: true,
    effect: "block",
    reviewer: uuid(1),
    lead_days: 2,
    person_ref: "NomeReservado",
  };
  const discipline_id = (await a.cmd("discipline", { label: work.discipline }))
    .id;
  const matrix = await a.cmd("matrix", {
    title: "Matriz de ensaio",
    discipline_id,
    valid_from: day(-2),
    lines: [rule],
  });
  await a.cmd("publish_matrix", { ...matrix, ...proof });
  const { prevention } = await totals(a);
  assert.equal(prevention.pending, 1);
  for (const subset of [
    "undefined",
    "pending",
    "applicable",
    "approved",
    "rejected",
    "warning",
    "expired",
  ]) {
    assert.equal(
      (await read(a, "prevention", { subset })).total,
      prevention[subset],
    );
  }
  const letter = await a.cmd("letter", {
    agency: "Órgão de teste",
    department: "Ensaio",
    recipient: "NomeReservado",
    city: "Município",
    date: "2026-12-02",
    deadline: "2026-12-04",
    subject: "Teste D04",
    request: "Texto restrito",
    place: "Referência",
    body: "Texto restrito",
    signatory: "NomeReservado",
    location_id,
  });
  const cut = {
    from: "2026-12-02T03:00:00Z",
    to: "2026-12-03T03:00:00Z",
    sector: "Pavilhões",
  };
  assert.equal((await read(a, "office", { to: cut.from })).total, 0);
  const docs = await read(a, "office", { ...cut, subset: "draft" });
  assert.equal((await totals(a, cut)).office.draft, docs.total);
  assert.equal(docs.rows[0].link, "oficios/" + letter.id);
  assert.equal(docs.rows[0].cells[4], "02/12/2026");
  console.log(
    "D04 D01 D02 O03 PASS portfolio 73%, 270 m² remaining, missing criteria, reviewer scope, letter UTC boundary and no nominative fields",
  );
  const point = await a.cmd("point", pointInput(2));
  const entry = await a.cmd("entry", entryInput(point.id, "ENTRADA-A"));
  await a.cmd("entry", entryInput(point.id, "ENTRADA-B"));
  const meter = await makeMeter("TESTE-01");
  await a.cmd("assign_meter", {
    ...confirmed,
    asset_id: meter.id,
    entry_id: entry.id,
    version: entry.version,
    operation: "install",
  });
  const { power } = await totals(a);
  assert.equal(power.shortage, 1);
  assert.equal((await read(a, "power")).total, power.eligible);
  assert.equal(
    (await read(a, "power", { limit: 400 })).rows.length,
    Math.min(100, power.eligible),
  );
  for (const [subset, target] of Object.entries({
    complete: "complete",
    undeclared: "undeclared",
    unplanned: "unplanned",
    unmetered: "points_unmetered",
    conflict: "conflicts",
  })) {
    assert.equal((await read(a, "power", { subset })).total, power[target]);
  }
  const units = await read(stock, "meters", { subset: "shortage" });
  assert.equal(sum(units), power.shortage);
  const scopedPoints = (await read(a, "power", { sector: "Pavilhões" })).rows;
  assert.equal(scopedPoints.find((x) => x.id === point.id).link, "energia");
  assert.equal(scopedPoints.find((x) => x.id === uuid(501)).link, null);
  await addStock(a, reusable.item_id, first.id, 10);
  const term = await a.cmd("template", {
    kind: "loan",
    title: "Termo de ensaio",
    body: "Texto restrito",
  });
  await a.cmd("approve_template", { ...term, ...confirmed });
  const loan = await stock.cmd("loan", {
    ...terms,
    location_id,
    due_at: new Date(Date.now() + 3600000),
    lines: [{ ...reusable, quantity: 10, notes: "Ensaio" }],
  });
  const file_id = await sampleTerm(stock, loan);
  const handover = await stock.cmd("issue_loan", {
    ...loan,
    ...confirmed,
    template_id: term.id,
    file_id,
  });
  const line = (await stock.read("loan", { id: loan.id })).data.lines[0];
  const prior = (await db`select clock_timestamp()::text t`)[0].t;
  const back = { loan_item_id: line.id, depot_id: first.id };
  await stock.cmd("return_loan", {
    ...handover,
    ...confirmed,
    lines: [
      { ...back, quantity: 6, condition: "fit" },
      { ...back, quantity: 2, condition: "damaged" },
    ],
  });
  assert.equal(
    (await read(stock, "loans", { to: prior })).rows[0].cells[11],
    10,
  );
  const balance = await read(stock, "loans", { sector: "Pavilhões" });
  assert.equal(balance.rows[0].link, "materiais/emprestimos/" + loan.id);
  assert.deepEqual(balance.rows[0].cells.slice(8, 12), [8, 2, 0, 2]);
  const item = (await read(stock, "stock", { unit: "un" })).rows.find(
    (x) => x.id === reusable.item_id,
  );
  assert.equal(item.cells[9], 6);
  assert.equal(item.cells[13], 2);
  assert.equal(item.cells[15], 2);
  for (const [task, section] of [
    ["safety", "prevention"],
    ["cost", "finance"],
  ]) {
    await grant(9, task);
    await read(viewer, section);
    await grant(9, task, false);
    await assert.rejects(read(viewer, section, { offset: 1 }), denied);
    await grant(1, task, false);
    await read(a, section, { offset: 1 });
  }
  assert(!("finance" in (await totals(viewer))));
  assert("finance" in (await totals(a)));
  console.log(
    "D04 D03 E04 O07 PASS one missing meter, 10/8/2/2 in loan, scope checks per page and revocation",
  );
}

const db = await fresh();
try {
  const x = await startStock(db);
  const { ticket, loc } = await checkService(x);
  const supplier = await checkBuying(x, ticket);
  await checkResources(x, supplier, loc);
  await x.fixed();
} finally {
  await db.end();
}
