import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fresh, actor } from "./local-db.mjs";
import { setup, contact, secret, hash } from "./service.mjs";
const db = await fresh();
try {
  const { c, admin, shift_id, location, grant } = await setup(db);
  const field = actor(db, 2, c),
    guest = actor(db, null, c),
    other = actor(db, 5, c);
  await location(1);
  const h = secret(),
    session = secret();
  await guest.public("open", h, { ...contact, location_hint: "TESTE-1" });
  await guest.public("exchange", h, { fingerprint: hash(session) });
  const first = (await admin.read("requests")).data.rows[0];
  const a = await field.cmd(
    "arrive",
    await admin.cmd("claim", {
      ...(await admin.cmd("queue", { id: first.id, version: first.version })),
      shift_id,
    }),
  );
  const bytes = (
    await readFile("docs/infraestrutura-2028/antes/celular.jpg")
  ).toString("base64");
  const file = {
    kind: "visit",
    mime: "image/jpeg",
    bytes,
    caption: "Ensaio de acesso",
  };
  await assert.rejects(field.cmd("file", { ...file, mime: "image/png" }));
  await assert.rejects(field.cmd("file", { ...file, bytes: "YWJj" }));
  const { id } = await field.cmd("file", file);
  await assert.rejects(admin.read("file", { id }));
  await field.cmd("finish", {
    ...a,
    file_id: id,
    outcome: "exhibitor",
    cause: "access",
    reply: "Liberar acesso",
    confirmed: true,
  });
  const gallery = (await admin.read("files", { request_id: a.id })).data;
  assert.equal(gallery.total, 1);
  assert.equal(gallery.rows[0].id, id);
  assert.equal((await db`select count(*)::int n from infra.blobs`)[0].n, 1);
  assert.equal(
    (await admin.read("file", { id })).data.bytes.replaceAll("\n", ""),
    bytes,
  );
  await assert.rejects(field.read("file", { id }));
  await assert.rejects(other.read("file", { id }));
  await assert.rejects(guest.public("file", session, { id }));
  assert(!JSON.stringify(await guest.public("status", session)).includes(id));
  await grant(4, "central", false);
  await assert.rejects(actor(db, 4, c).read("file", { id }));
  console.log(
    "D03 PASS single private object, invalid magic, staged access, visit, public and revoked access",
  );
  const upload = await guest.public("public_file", session, file);
  await guest.public("confirm_file", session, upload);
  assert.equal((await admin.read("files", { request_id: a.id })).data.total, 2);
  console.log("PASS private upload from public form");
} finally {
  await db.end();
}
