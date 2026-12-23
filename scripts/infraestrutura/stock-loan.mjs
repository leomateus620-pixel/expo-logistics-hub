import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { jsPDF } from "jspdf";
import { fresh, actor } from "./local-db.mjs";
import { startStock, addStock, confirmed, reason } from "./stock-setup.mjs";
import { one, stockAt, reconciled } from "./stock-flow.mjs";

const time = (h) => new Date(Date.now() + h * 3600000).toISOString();
export const terms = {
  borrower: "Tomador de teste",
  recipient: "Retirada de teste",
  contact: "destino@example.invalid",
  purpose: "Somente ensaio",
};
export async function sampleTerm(api, loan) {
  const pdf = new jsPDF();
  pdf.text("ENSAIO - termo de teste " + loan.code, 18, 30);
  pdf.text("Teste de vinculo. Sem assinatura ou efeito oficial.", 18, 45);
  const bytes = Buffer.from(pdf.output("arraybuffer")).toString("base64");
  const file = await api.cmd("file", {
    bytes,
    mime: "application/pdf",
    kind: "loan",
    caption: "Termo de teste",
  });
  await api.cmd("file_commit", { id: file.id, loan_id: loan.id });
  return file.id;
}
async function authorizeModel(api, version) {
  const row = await api.cmd("template", {
    kind: "loan",
    title: "Termo de ensaio",
    body: "Condições de ensaio",
  });
  assert.equal(row.version, version);
  await api.cmd("approve_template", { ...row, confirmed: true, reason });
  return row.id;
}
export async function check(db) {
  const {
    fixed,
    c,
    a,
    grant,
    stock,
    reusable,
    consumed,
    makeMeter,
    meterModel,
    first,
    second,
    location,
  } = await startStock(db);
  const room = actor(db, 4, c);
  await addStock(a, reusable.item_id, first.id, 10);
  const context = await location(1);
  const data = {
    ...terms,
    due_at: time(5),
    location_id: context,
    lines: [{ ...reusable, quantity: 10, notes: "Conjunto conferido" }],
  };
  const loan = await stock.cmd("loan", data);
  const read = async (id) => (await stock.read("loan", { id })).data;
  assert.equal((await read(loan.id)).template, null);
  await assert.rejects(room.read("loans"), /restrita/);
  await assert.rejects(
    stock.cmd("loan", { ...data, lines: [{ ...consumed, quantity: 1 }] }),
    /Consumível/,
  );
  await assert.rejects(stock.cmd("loan", data), /livre/);
  await assert.rejects(
    stock.cmd("move", {
      ...reusable,
      quantity: 1,
      mode: "field",
      location_id: context,
      custodian: "Ensaio",
      reason,
    }),
    /livre/,
  );
  const prep = await stockAt(stock, reusable.item_id);
  assert.deepEqual(
    [prep.physical, prep.reserved, prep.free, prep.loaned],
    [10, 10, 0, 0],
  );
  await assert.rejects(
    stock.cmd("issue_loan", { ...loan, ...confirmed }),
    /homologada/,
  );
  await grant(1, "templates");
  const template_id = await authorizeModel(a, 1);
  const issue = { ...loan, ...confirmed, template_id };
  await assert.rejects(stock.cmd("issue_loan", issue), /PDF/);
  const file_id = await sampleTerm(stock, loan);
  const granted = await stock.cmd("issue_loan", { ...issue, file_id });
  assert.equal(granted.state, "issued");
  const dto = await read(loan.id);
  assert.equal(dto.template.version, 1);
  assert.equal(dto.file_id, file_id);
  assert.equal(dto.lines[0].remaining, 10);
  assert.equal((await one(stock, "loans", { state: "issued" })).id, loan.id);
  await authorizeModel(a, 2);
  assert.equal((await read(loan.id)).template.version, 1);
  const held = await stockAt(a, reusable.item_id);
  assert.deepEqual(
    [held.physical, held.reserved, held.free, held.loaned],
    [0, 0, 0, 10],
  );
  const note = await stock.cmd("loan_note", { ...granted, reason });
  const loan_item_id = dto.lines[0].id,
    back = { loan_item_id, depot_id: second.id };
  await assert.rejects(
    stock.cmd("return_loan", {
      ...granted,
      ...confirmed,
      lines: [{ ...back, quantity: 1, condition: "fit" }],
    }),
    { code: "PT409" },
  );
  const key = randomUUID(),
    payload = {
      ...note,
      ...confirmed,
      lines: [
        { ...back, quantity: 6, condition: "fit" },
        { ...back, quantity: 2, condition: "damaged" },
      ],
    };
  const [part, same] = await Promise.all([
    stock.cmd("return_loan", payload, key),
    stock.cmd("return_loan", payload, key),
  ]);
  assert.deepEqual(part, same);
  const after = await stockAt(a, reusable.item_id);
  assert.deepEqual(
    [after.free, after.damaged, after.loaned, after.collected],
    [6, 2, 2, 8],
  );
  assert.equal((await read(loan.id)).state, "issued");
  assert.equal((await read(loan.id)).lines[0].remaining, 2);
  assert.equal(
    (await one(stock, "collection", { item_id: reusable.item_id })).quantity,
    2,
  );
  await assert.rejects(
    stock.cmd("return_loan", {
      ...part,
      ...confirmed,
      lines: [
        { ...back, quantity: 1, condition: "fit" },
        { ...back, quantity: 2, condition: "inspection" },
      ],
    }),
    /posse/,
  );
  assert.equal((await read(loan.id)).returns.length, 2);
  assert.equal((await stockAt(a, reusable.item_id)).free, 6);
  const final = await stock.cmd("return_loan", {
    ...part,
    ...confirmed,
    lines: [
      { ...back, quantity: 1, condition: "inspection" },
      {
        loan_item_id,
        quantity: 1,
        condition: "lost",
        notes: "Ensaio de perda",
      },
    ],
  });
  assert.equal(final.state, "closed");
  const closed = await read(loan.id);
  assert.equal(closed.lines[0].remaining, 0);
  assert.equal(closed.file_id, file_id);
  assert.equal(closed.template.id, template_id);
  const done = await stockAt(a, reusable.item_id);
  assert.deepEqual(
    [done.free, done.loaned, done.inspection, done.lost, done.damaged],
    [6, 0, 1, 1, 2],
  );
  assert.equal(
    (await stock.read("file", { id: file_id })).data.mime,
    "application/pdf",
  );
  await grant(7, "stock", false);
  await assert.rejects(stock.read("file", { id: file_id }), { code: "42501" });
  await assert.rejects(stock.cmd("return_loan", payload, key), {
    code: "42501",
  });
  await grant(7, "stock");
  console.log(
    "O07 PASS 10 out, 6 free, 2 damaged, 2 retained; correct closure and preserved term, revoked access denied",
  );

  const meter = await makeMeter("T-MED");
  const single = {
    item_id: meterModel.id,
    depot_id: first.id,
    asset_id: meter.id,
    quantity: 1,
  };
  const future = await stock.cmd("reserve", {
    ...single,
    starts_at: time(3),
    ends_at: time(4),
    reason,
  });
  assert.equal((await one(stock, "assets", { id: meter.id })).available, false);
  assert.equal(
    (await one(stock, "assets", { id: meter.id, from: time(1), to: time(2) }))
      .available,
    true,
  );
  await assert.rejects(
    stock.cmd("loan", { ...data, lines: [single] }),
    /Patrimônio/,
  );
  await assert.rejects(
    stock.cmd("reserve", {
      ...single,
      starts_at: time(3.5),
      ends_at: time(5),
      reason,
    }),
    /Patrimônio/,
  );
  const next = await stock.cmd("reserve", {
    ...single,
    starts_at: time(5),
    ends_at: time(6),
    reason,
  });
  assert.equal((await stockAt(a, meterModel.id)).reserved, 1);
  const short = await stock.cmd("loan", {
    ...data,
    due_at: time(2),
    lines: [single],
  });
  await stock.cmd("cancel_loan", { ...short, ...confirmed });
  assert.equal((await read(short.id)).state, "cancelled");
  await stock.cmd("release", { id: future.id, reason });
  await stock.cmd("release", { id: next.id, reason });
  const rent = await stock.cmd("loan", { ...data, lines: [single] });
  await assert.rejects(
    stock.cmd("issue_loan", { ...rent, ...confirmed, template_id, file_id }),
    /homologada/,
  );
  const issueData = {
    ...rent,
    ...confirmed,
    template_id: (await read(rent.id)).template.id,
    file_id: await sampleTerm(stock, rent),
  };
  const live = await stock.cmd("issue_loan", issueData);
  const inUse = await one(stock, "assets", { id: meter.id });
  assert.equal(inUse.custody, "loan");
  await assert.rejects(
    stock.cmd("transfer", { ...single, destination_id: second.id, reason }),
    /indisponível/,
  );
  const line = (await read(rent.id)).lines[0];
  await stock.cmd("return_loan", {
    ...live,
    ...confirmed,
    lines: [
      {
        loan_item_id: line.id,
        quantity: 1,
        condition: "fit",
        depot_id: second.id,
      },
    ],
  });
  assert.equal(
    (await one(stock, "assets", { id: meter.id })).depot_id,
    second.id,
  );
  console.log(
    "PASS non-overlapping asset schedules, no double custody, no double subtraction, current approved version enforced",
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
