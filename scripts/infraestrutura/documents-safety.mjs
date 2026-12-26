import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { jsPDF } from "jspdf";
import { fresh, actor, uuid, unchanged } from "./local-db.mjs";
import { setup, hash, secret } from "./service.mjs";
import { work, running } from "./works.mjs";

export const proof = {
  confirmed: true,
  reason: "Conferência isolada para o ensaio",
};
export const day = (n) =>
  new Date(Date.now() - 3 * 3600000 + n * 86400000).toISOString().slice(0, 10);
export const image = {
  bytes:
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAFEgH/lLu/vwAAAABJRU5ErkJggg==",
  mime: "image/png",
  caption: "Foto de ensaio",
  kind: "safety",
};
export function pdf(kind = "safety", caption = "Arquivo de teste") {
  const doc = new jsPDF();
  doc.text("SOMENTE ENSAIO - Documento sem efeito oficial", 16, 24);
  doc.text(caption, 16, 38);
  doc.text("Nenhuma assinatura ou envio foi efetuado.", 16, 50);
  return {
    kind,
    mime: "application/pdf",
    bytes: Buffer.from(doc.output("arraybuffer")).toString("base64"),
    caption,
  };
}
export async function check(db) {
  const fixed = await unchanged(db);
  const { admin, c, grant } = await setup(db);
  const a = actor(db, 6, c); // A coordinator without the safety role.
  const review = actor(db, 7, c),
    safety = actor(db, 8, c),
    office = actor(db, 9, c),
    guest = actor(db, null, c);
  for (const [id, role] of [
    [6, "cost"],
    [7, "safety"],
    [8, "safety"],
    [9, "office"],
  ])
    await grant(id, role);
  const supplier = await a.cmd("supplier", {
    name: "Empresa de homologação",
    specialty: "Pintura",
    owner_id: uuid(302),
  });
  const company = { supplier_id: supplier.id };
  const provider = await safety.cmd("provider", {
    ...company,
    source: "local",
  });
  const update = {
    ...company,
    ...provider,
    source: "Cadastros de ensaio",
    external_id: "T-001",
    source_version: "v1",
    verified: true,
  };
  const updated = await office.cmd("provider", update);
  assert.equal(updated.version, 2);
  await assert.rejects(safety.cmd("provider", update), { code: "PT409" });
  assert.equal(
    (await safety.read("providers", { q: "T-001" })).data.rows[0].verified,
    true,
  );
  const [revisions] =
    await db`select count(*)::int n from infra.provider_history where context_id=${c}`;
  assert.equal(revisions.n, 2);
  const assigned = await a.cmd("work", { ...work, ...company, due: day(5) });
  const unassigned = await a.cmd("work", { ...work, title: "Segunda frente" });
  const discipline_id = (
    await review.cmd("discipline", { label: work.discipline })
  ).id;
  const filter = { work_id: assigned.id, ...company };
  const board = async (q = filter) => (await safety.read("safety", q)).data;
  const one = async (q) => (await board(q)).rows[0];
  const line = async () => (await one()).requirements[0];
  assert.deepEqual((await board()).reviewers.map((x) => x.id).sort(), [
    uuid(1),
    uuid(7),
    uuid(8),
  ]);
  assert.equal((await one()).status, "undefined");
  await admin.read("safety");
  await assert.rejects(a.read("safety"), { code: "42501" });
  await assert.rejects(office.read("safety"), { code: "42501" });
  const rule = {
    label: "Evidência do ensaio",
    mandatory: true,
    effect: "block",
    lead_days: 2,
    reviewer: uuid(7),
    person_ref: "Identidade restrita",
  };
  const matrix = {
    title: "Matriz de teste",
    discipline_id,
    valid_from: day(-1),
    lines: [rule],
  };
  for (const invalid of [
    { reviewer: uuid(5) },
    { reviewer: uuid(9) },
    { mandatory: false },
    { lead_days: -1 },
    { work_id: randomUUID() },
  ])
    await assert.rejects(
      safety.cmd("matrix", { ...matrix, lines: [{ ...rule, ...invalid }] }),
    );
  const created = await safety.cmd("matrix", matrix);
  assert.equal((await one()).status, "undefined");
  await grant(7, "safety", false);
  await assert.rejects(
    safety.cmd("publish_matrix", { ...created, ...proof }),
    /responsáveis/,
  );
  await grant(7, "safety");
  await safety.cmd("publish_matrix", { ...created, ...proof });
  assert.equal((await one()).status, "blocked");
  assert.equal((await line()).status, "missing");
  assert.equal(
    (await one({ work_id: unassigned.id })).requirements[0].status,
    "no_provider",
  );
  await assert.rejects(running(a, assigned), /regularização/);
  await assert.rejects(running(a, unassigned), /regularização/);
  assert.equal(
    (await a.read("work", { id: assigned.id })).data.mobilization,
    "blocked",
  );
  assert(
    !JSON.stringify(await a.read("work", { id: assigned.id })).includes(
      rule.person_ref,
    ),
  );
  console.log(
    "D01 PASS undefined, draft, reviewer revocation, scoped requirement and transaction-level block",
  );
  const scope = { ...filter, requirement_id: (await line()).id };
  const invite = async () => {
    const code = secret(),
      session = secret();
    const link = await safety.cmd("invite_submission", {
      ...scope,
      fingerprint: hash(code),
      confirmed: true,
    });
    const opened = await guest.public("exchange", code, {
      fingerprint: hash(session),
    });
    assert.equal(opened.purpose, "submission");
    return { link, code, session };
  };
  const first = await invite();
  const publicForm = await guest.public("submission_form", first.session);
  assert.deepEqual(Object.keys(publicForm).sort(), [
    "edition",
    "requirement",
    "submitted",
    "supplier",
    "work",
  ]);
  assert.equal(publicForm.submitted, false);
  assert.equal((await line()).invite_id, first.link.id);
  const abandoned = await guest.public(
    "public_file",
    first.session,
    pdf("letter"),
  );
  const second = await invite();
  await assert.rejects(
    guest.public("submission_form", first.session),
    /indisponível/,
  );
  await assert.rejects(
    guest.public("exchange", first.code, { fingerprint: hash(secret()) }),
    /indisponível/,
  );
  await assert.rejects(
    guest.public("confirm_file", second.session, { id: abandoned.id }),
    /indisponível/,
  );
  const data = {
    submitted_by: "Entregador de teste",
    valid_from: day(-4),
    valid_until: day(-1),
    confirmed: true,
  };
  await assert.rejects(
    guest.public("submit_document", second.session, {
      ...data,
      file_id: abandoned.id,
    }),
    /anexo/i,
  );
  const original = pdf("work", "Versão de teste");
  const upload = await guest.public("public_file", second.session, original);
  assert.equal((await safety.read("files", { id: upload.id })).data.total, 0);
  const submission = {
    ...data,
    file_id: upload.id,
    supplier_id: randomUUID(),
    work_id: unassigned.id,
  };
  const key = randomUUID();
  const submitted = await guest.public(
    "submit_document",
    second.session,
    submission,
    key,
  );
  assert.equal(submitted.version, 1);
  assert.match(submitted.receipt, /^DOC-/);
  const rekey = secret();
  await guest.public("exchange", second.code, { fingerprint: hash(rekey) });
  assert.deepEqual(
    await guest.public("submit_document", rekey, submission, key),
    submitted,
  );
  await assert.rejects(
    guest.public(
      "submit_document",
      second.session,
      { ...submission, valid_until: day(2) },
      key,
    ),
    { code: "PT409" },
  );
  await assert.rejects(
    guest.public("submit_document", rekey, submission),
    /já recebido/,
  );
  await assert.rejects(
    guest.public("public_file", rekey, original),
    /já recebido/,
  );
  assert.equal((await guest.public("submission_form", rekey)).submitted, true);
  assert.equal((await line()).status, "expired");
  assert.equal((await line()).invite_id, null);
  await assert.rejects(running(a, assigned), /regularização/);
  const raw = (await safety.read("file", { id: upload.id })).data;
  assert.ok(
    Buffer.from(raw.bytes, "base64").equals(
      Buffer.from(original.bytes, "base64"),
    ),
  );
  for (const who of [a, office, actor(db, 2, c), actor(db, 4, c)]) {
    assert.equal((await who.read("files", { id: upload.id })).data.total, 0);
    await assert.rejects(who.read("file", { id: upload.id }), {
      code: "42501",
    });
  }
  const accept = {
    ...submitted,
    opinion: "Conferido em teste",
    state: "approved",
    confirmed: true,
  };
  await assert.rejects(safety.cmd("review", accept), { code: "42501" });
  await assert.rejects(review.cmd("review", accept), /validade/);
  await review.cmd("review", { ...accept, state: "rejected" });
  assert.equal((await line()).submissions[0].state, "rejected");
  console.log(
    "D01 PASS restricted public upload, isolated invite, replay, expiry and private gallery/download",
  );
  const next = async (start, end) => {
    const file = await safety.cmd("file", pdf());
    return safety.cmd("submission", {
      ...scope,
      ...data,
      file_id: file.id,
      valid_from: day(start),
      valid_until: day(end),
    });
  };
  const pending = await invite();
  const renewed = await next(-1, 1);
  await assert.rejects(
    guest.public("submission_form", pending.session),
    /indisponível/,
  );
  assert.equal((await line()).status, "review");
  await assert.rejects(
    review.cmd("review", { ...accept, ...renewed, opinion: "" }),
  );
  await review.cmd("review", { ...accept, ...renewed, state: "correction" });
  assert.equal((await line()).status, "correction");
  const future = await next(1, 10);
  assert.equal((await line()).status, "future");
  const short = await next(-1, 1);
  await assert.rejects(review.cmd("review", { ...accept, ...future }), {
    code: "PT409",
  });
  const race = await Promise.allSettled(
    [0, 1].map(() => review.cmd("review", { ...accept, ...short })),
  );
  assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(
    race.filter((x) => x.status === "rejected" && x.reason.code === "PT409")
      .length,
    1,
  );
  assert.equal((await one()).status, "expiring");
  assert.equal((await one({ ...filter, date: day(2) })).status, "blocked");
  const current = await next(-2, 7);
  const approve = { ...accept, ...current },
    approvalKey = randomUUID();
  await review.cmd("review", approve, approvalKey);
  await grant(7, "safety", false);
  await assert.rejects(review.cmd("review", approve, approvalKey), {
    code: "42501",
  });
  await assert.rejects(review.read("file", { id: upload.id }), {
    code: "42501",
  });
  await grant(7, "safety");
  const final = await line();
  assert.equal(final.status, "approved");
  assert.equal(final.submissions.length, 5);
  assert.equal(final.submissions.at(-1).file_id, upload.id);
  assert.equal((await one()).status, "reviewed");
  assert.equal((await running(a, assigned)).state, "running");
  const newMatrix = await safety.cmd("matrix", {
    ...matrix,
    valid_from: day(4),
    valid_until: day(5),
  });
  await safety.cmd("publish_matrix", { ...newMatrix, ...proof });
  assert.equal((await one()).status, "reviewed");
  assert.equal((await one({ ...filter, date: day(4) })).status, "blocked");
  assert.equal((await one({ ...filter, date: day(6) })).status, "undefined");
  console.log(
    "D01 PASS single reviewer per submission, replacement chain, expiring, effective replacement and historical expiry",
  );
  const third = await invite();
  await safety.cmd("invite_submission", {
    id: third.link.id,
    ...proof,
    revoke: true,
  });
  await assert.rejects(
    guest.public("submission_form", third.session),
    /indisponível/,
  );
  const photo = await safety.cmd("file", image);
  const finding = {
    work_id: assigned.id,
    owner_id: uuid(302),
    due: day(2),
    finding: "Registro restrito",
    action: "Conferência prevista",
    file_id: photo.id,
  };
  await assert.rejects(
    safety.cmd("inspection", { ...finding, owner_id: uuid(303) }),
  );
  const inspection = await safety.cmd("inspection", finding);
  assert.equal((await board()).inspections[0].file_id, photo.id);
  assert.equal((await a.read("files", { id: photo.id })).data.total, 0);
  await safety.cmd("close_inspection", {
    ...inspection,
    result: "Retorno de teste",
    confirmed: true,
  });
  await assert.rejects(
    safety.cmd("close_inspection", {
      ...inspection,
      result: "Repetido",
      confirmed: true,
    }),
    { code: "PT409" },
  );
  assert.equal((await board()).inspections[0].closed_by, uuid(8));
  console.log(
    "D01 PASS service-scoped findings, responsible person, manual revocation, independent closure",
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
