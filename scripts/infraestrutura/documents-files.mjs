import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fresh, actor, uuid, unchanged } from "./local-db.mjs";
import { setup, contact, secret, hash } from "./service.mjs";
import { image, proof } from "./documents-safety.mjs";
import { work } from "./works.mjs";

const denied = { code: "42501" };
const upload = (who, kind, caption = "Teste isolado") =>
  who.cmd("file", { ...image, kind, caption });
export async function check(db) {
  const fixed = await unchanged(db);
  const { c, admin: a, grant, shift_id, location, plan } = await setup(db);
  const field = actor(db, 2, c),
    replacement = actor(db, 10, c),
    room = actor(db, 4, c),
    other = actor(db, 5, c);
  const safety = actor(db, 7, c),
    stock = actor(db, 8, c),
    audit = actor(db, 9, c),
    guest = actor(db, null, c);
  for (const [i, role] of [
    [7, "safety"],
    [8, "stock"],
    [9, "audit"],
    [2, "stock"],
  ])
    await grant(i, role);
  const next = await a.cmd("team", {
    ...plan,
    responsible: uuid(310),
    name: "Segunda equipe de ensaio",
  });
  await location(1);
  await location(2);
  const secret1 = secret(),
    session = secret();
  await guest.public("open", secret1, { ...contact, location_hint: "TESTE-1" });
  await guest.public("exchange", secret1, { fingerprint: hash(session) });
  const first = (await a.read("requests")).data.rows[0];
  const second = await a.cmd("open", { ...contact, location_hint: "TESTE-2" });
  const queued = await room.cmd("queue", {
    id: first.id,
    version: first.version,
  });
  const claimed = await room.cmd("claim", { ...queued, shift_id });
  const ticket = { request_id: claimed.id };
  const byId = async (api, id) => (await api.read("files", { id })).data;
  const byTicket = async (api) => (await api.read("files", ticket)).data;
  assert.equal((await field.read("requests")).data.total, 1);
  await assert.rejects(field.read("request", { id: second.id }));
  await assert.rejects(field.cmd("file", { ...image, kind: "cost" }), denied);
  await assert.rejects(
    field.cmd("file", { ...image, kind: "photo", restricted: true }),
    denied,
  );
  await assert.rejects(audit.cmd("file", { ...image, kind: "photo" }), denied);
  await assert.rejects(
    a.cmd("file", { ...image, kind: "photo", mime: "image/jpeg" }),
  );
  await assert.rejects(
    a.cmd("file", { ...image, kind: "photo", bytes: "AAEM" }),
  );
  await assert.rejects(
    a.cmd("file", { ...image, kind: "photo", thumbnail: "AAEM" }),
  );
  const unsupported = await upload(field, "visit");
  await assert.rejects(
    field.cmd("file_commit", { ...unsupported, ...ticket }),
    /origem/,
  );
  const initial = await upload(field, "photo");
  await assert.rejects(
    field.cmd("file_commit", { ...initial, request_id: second.id }),
    /escala/,
  );
  const prepared = randomUUID();
  await field.cmd("file_commit", { ...initial, ...ticket }, prepared);
  const visible = await byTicket(field);
  assert.equal(visible.total, 1);
  assert.equal(visible.rows[0].id, initial.id);
  assert.equal((await byTicket(stock)).total, 0);
  const project = await a.cmd("work", work);
  const linked = { ...ticket, work_id: project.id };
  const different = await a.cmd("work", {
    ...work,
    title: "Outra frente de teste",
  });
  const segment = (await a.read("work", { id: different.id })).data.sections[0];
  const operationFile = await upload(a, "work");
  await assert.rejects(
    a.cmd("file_commit", {
      ...operationFile,
      ...linked,
      section_id: segment.id,
    }),
    /trecho/,
  );
  await a.cmd("file_commit", { ...operationFile, ...linked });
  const workImage = await upload(a, "work");
  await a.cmd("file_commit", { ...workImage, work_id: project.id });
  await assert.rejects(stock.read("file", workImage), denied);
  await grant(8, "cost");
  assert.equal(
    (await stock.read("file", workImage)).data.bytes.replaceAll("\n", ""),
    image.bytes,
  );
  assert.equal(
    (await stock.read("files", { work_id: project.id })).data.total,
    1,
  );
  await assert.rejects(stock.read("file", operationFile), denied);
  await assert.rejects(upload(stock, "work"), denied);
  await assert.rejects(
    stock.cmd("file_comment", {
      ...workImage,
      body: "Tentativa sem permissão",
    }),
    denied,
  );
  await grant(8, "cost", false);
  await assert.rejects(stock.read("file", workImage), denied);
  const safetyFile = await upload(safety, "safety", "Acesso de teste restrito");
  const safetyCommit = { ...safetyFile, ...linked };
  const linkKey = randomUUID();
  await safety.cmd("file_commit", safetyCommit, linkKey);
  assert.equal((await byTicket(safety)).total, 1);
  assert.equal((await byTicket(field)).total, 1);
  assert.equal((await byTicket(a)).total, 3);
  assert.equal((await byTicket(actor(db, 6, c))).total, 2);
  for (const user of [field, room, stock, audit]) {
    await assert.rejects(user.read("file", { id: safetyFile.id }), denied);
    assert.equal((await byId(user, safetyFile.id)).total, 0);
    assert.equal(
      (
        await user.read("files", {
          work_id: project.id,
          kind: "safety",
          previews: true,
        })
      ).data.total,
      0,
    );
  }
  await assert.rejects(field.read("file", operationFile), denied);
  const prior = await upload(field, "photo");
  await assert.rejects(
    field.cmd("file_commit", { ...prior, ...linked }),
    /equipe/,
  );
  await assert.rejects(
    audit.cmd("file_comment", { ...initial, body: "Não permitido" }),
    denied,
  );
  await field.cmd("file_comment", { ...initial, body: "Anotação de teste" });
  assert.equal(
    (await byId(room, initial.id)).rows[0].comments[0].body,
    "Anotação de teste",
  );
  console.log(
    "D03 PASS field + stock restricted to assigned ticket, dual parent cannot broaden work or safety access",
  );
  const returned = await room.cmd("unassign", { ...claimed, ...proof });
  const assigned = await room.cmd("claim", {
    ...returned,
    shift_id: next.shift_id,
  });
  await assert.rejects(field.cmd("arrive", claimed), { code: "PT409" });
  await assert.rejects(field.cmd("arrive", assigned), /escala/);
  await assert.rejects(
    field.cmd("file_commit", { ...prior, ...ticket }),
    /escala/,
  );
  await assert.rejects(
    field.cmd("file_commit", { ...initial, ...ticket }, prepared),
    denied,
  );
  await assert.rejects(
    field.cmd("file_comment", { ...initial, body: "Pendente fora do turno" }),
    denied,
  );
  await assert.rejects(field.read("file", initial), denied);
  assert.equal((await byTicket(field)).total, 0);
  const atSite = await replacement.cmd("arrive", assigned);
  const done = {
    ...atSite,
    outcome: "exhibitor",
    cause: "access",
    reply: "Libere a passagem para a equipe.",
    confirmed: true,
  };
  const wrong = await upload(replacement, "photo");
  await assert.rejects(
    replacement.cmd("finish", { ...done, file_id: wrong.id }),
    /foto/,
  );
  await assert.rejects(
    replacement.cmd("finish", { ...done, file_id: unsupported.id }),
    /foto/,
  );
  const photo = await upload(replacement, "visit", "Visita de ensaio");
  assert.equal((await byId(a, photo.id)).total, 0);
  const finishPayload = { ...done, file_id: photo.id },
    finishKey = randomUUID();
  const result = await replacement.cmd("finish", finishPayload, finishKey);
  assert.deepEqual(
    await replacement.cmd("finish", finishPayload, finishKey),
    result,
  );
  const after = await byId(room, photo.id);
  assert.equal(after.total, 1);
  assert.equal(after.rows[0].request_id, ticket.request_id);
  assert.ok(after.rows[0].visit_id);
  assert.equal(
    (
      await db`select count(*)::int n from infra.files f join infra.blobs b on b.context_id=f.context_id and b.id=f.blob_id
     where f.context_id=${c} and f.visit_id=${after.rows[0].visit_id}`
    )[0].n,
    1,
  );
  await assert.rejects(replacement.read("file", photo), denied);
  await assert.rejects(other.read("file", photo), denied);
  assert.equal(
    (await room.read("file", photo)).data.bytes.replaceAll("\n", ""),
    image.bytes,
  );
  assert.equal((await guest.public("status", session)).state, "exhibitor");
  assert(
    !JSON.stringify(await guest.public("status", session)).includes(photo.id),
  );
  await assert.rejects(guest.public("file", session, photo));
  console.log(
    "D03 F09 PASS reassignment rejects stale commands, single persisted visit photo and no public file access",
  );
  const copies = await Promise.all([
    upload(room, "visit"),
    upload(room, "visit"),
  ]);
  const commits = await Promise.allSettled(
    copies.map((x) =>
      room.cmd("file_commit", {
        ...x,
        previous_id: photo.id,
        request_id: second.id,
      }),
    ),
  );
  assert.equal(commits.filter((x) => x.status === "fulfilled").length, 1);
  const child = commits.find((x) => x.status === "fulfilled").value;
  const nextRow = (await byId(room, child.id)).rows[0];
  assert.equal(nextRow.previous_id, photo.id);
  assert.equal(nextRow.request_id, ticket.request_id);
  assert.equal(nextRow.visit_id, after.rows[0].visit_id);
  assert.equal((await byId(room, photo.id)).rows[0].next_id, child.id);
  assert.equal(
    (await room.read("files", { request_id: second.id })).data.total,
    0,
  );
  const commentKey = randomUUID();
  const comment = { ...photo, body: "Comentário da sala" };
  await room.cmd("file_comment", comment, commentKey);
  await grant(4, "central", false);
  await assert.rejects(room.read("file", photo), denied);
  await assert.rejects(room.cmd("file_comment", comment, commentKey), denied);
  const draftKey = { key: "private-safety" };
  const fields = { body: "Texto exclusivo de ensaio" };
  await grant(7, "stock");
  await safety.cmd("draft", { ...draftKey, fields });
  assert.deepEqual((await safety.read("draft", draftKey)).data, fields);
  assert.equal((await stock.read("draft", draftKey)).data, null);
  await grant(7, "safety", false);
  await assert.rejects(
    safety.cmd("file_commit", safetyCommit, linkKey),
    denied,
  );
  assert.equal((await safety.read("draft", draftKey)).data, null);
  await assert.rejects(audit.cmd("draft", { ...draftKey, fields }), denied);
  await grant(7, "safety");
  assert.deepEqual((await safety.read("draft", draftKey)).data, fields);
  const [temp] =
    await db`update infra.files set created_at=now()-interval '25 hours'
   where context_id=${c} and id=${wrong.id} and confirmed_at is null returning blob_id`;
  await upload(a, "photo");
  assert.equal(
    (
      await db`select id from infra.blobs where context_id=${c} and id=${temp.blob_id}`
    ).length,
    0,
  );
  assert.equal((await byId(a, photo.id)).total, 1);
  console.log(
    "D03 PASS no version fork, current file grant on replay, draft isolated after grant removal, abandoned bytes removed",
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
