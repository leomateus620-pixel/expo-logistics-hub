// PG17 on an isolated Unix socket. No hosted credentials or message provider.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { actor, fresh, unchanged } from "./local-db.mjs";
import { contact, hash, secret, setup } from "./service.mjs";

async function verify(db) {
  const untouched = await unchanged(db);
  const { admin, c, location, shift_id } = await setup(db);
  const room = actor(db, 4, c);
  const field = actor(db, 2, c);
  const guest = actor(db, null, c);
  await location(1);
  await location(2);

  const data = { ...contact, location_hint: "TESTE-1", entry_code: "L1" };
  const first = secret();
  const opening = await guest.public("open", first, data);
  assert.equal(opening.purpose, "track");
  const session = secret();
  await guest.public("exchange", first, { fingerprint: hash(session) });
  const repeated = await guest.public("open", secret(), {
    ...data,
    contact: "Conferência adicional",
  });
  assert.equal(repeated.purpose, "receipt");
  assert.match(repeated.receipt, /^REF-/);
  const second = {
    ...data,
    phone: "55999999992",
    contact: "Contato por telefone",
  };
  const ticket = await room.cmd("open", second);
  assert.equal(ticket.protocol, opening.receipt);
  const detail = async () =>
    (await room.read("request", { id: ticket.id })).data;
  const start = await detail();
  const [owner] = start.contacts;
  const alternate = start.contacts.find((k) => k.origin === "phone");
  assert.equal(start.contacts.length, 3);
  const lookup = { q: repeated.receipt.toLowerCase(), board: true };
  const caller = (await room.read("requests", lookup)).data;
  assert.equal(caller.total, 1);
  assert.equal(caller.rows[0].id, ticket.id);
  assert.equal(
    start.contacts.find((k) => k.reference === repeated.receipt).contact,
    "Conferência adicional",
  );
  assert.equal((await actor(db, 9, c).read("requests", lookup)).data.total, 0);
  assert.equal(owner.phone, data.phone);
  assert.equal(alternate.phone, second.phone);
  assert.equal(
    start.links.find((l) => l.purpose === "track").contact_id,
    owner.id,
  );
  assert.equal(start.messages.filter((o) => o.current).length, 1);
  const preview = (m, who = owner) => ({
    id: m.id,
    contact_id: who.id,
    request_id: ticket.id,
  });
  const initial = preview(start.messages[0]);
  const destination = (await room.read("message", initial)).data;
  assert.deepEqual(destination, {
    phone: owner.phone,
    message: start.messages[0].message,
  });
  assert.ok(!JSON.stringify(destination).includes(first));
  assert.equal((await detail()).messages[0].state, "prepared");
  await assert.rejects(
    room.read("message", { ...initial, contact_id: alternate.id }),
  );
  await assert.rejects(field.read("message", initial));
  await assert.rejects(guest.read("message", initial));
  assert.equal((await db`select * from infra.deliveries`).length, 0);

  const another = await room.cmd("open", { ...data, entry_code: "L2" });
  const elsewhere = await room.cmd("open", {
    ...data,
    location_hint: "TESTE-2",
  });
  const reason = "Conferência controlada";
  const merge = (source) =>
    admin.cmd("merge", {
      ...source,
      target: ticket.id,
      target_version: ticket.version,
      reason,
      confirmed: true,
    });
  await assert.rejects(merge(another), /entrada diferentes/);
  await assert.rejects(merge(elsewhere), /entrada diferentes/);
  const uncertain = await room.cmd("open", {
    ...data,
    location_hint: "Entrada lateral",
  });
  const queued = await room.cmd("queue", ticket);
  await assert.rejects(merge(uncertain), { code: "PT409" });
  await assert.rejects(room.read("message", initial));
  await assert.rejects(
    room.cmd("manual", { ...initial, confirmed: true }),
    /substituída/,
  );
  await assert.rejects(
    room.cmd("failed", { ...initial, reason }),
    /substituída/,
  );
  console.log(
    "F01 F02 F08 PASS distinct contacts, read-only WhatsApp preview, no cross-recipient or stale dispatch, separate entrances and lots",
  );

  const assigned = await room.cmd("claim", { ...queued, shift_id });
  const assignedStatus = await guest.public("status", session);
  assert.match(assignedStatus.reply, /designada/);
  assert.ok((await detail()).messages.every((m) => !m.current));
  const onSite = await field.cmd("arrive", assigned);
  assert.match((await guest.public("status", session)).reply, /chegada/);
  const reply = "Retire o veículo e confirme o acesso.";
  const blocked = await field.cmd("finish", {
    ...onSite,
    outcome: "exhibitor",
    cause: "access",
    reply,
    no_photo_reason: reason,
    confirmed: true,
  });
  const afterVisit = await detail();
  const [message] = afterVisit.messages;
  assert.equal(afterVisit.messages.filter((m) => m.current).length, 1);
  assert.equal(message.current, true);
  const [{ local }] =
    await db`select to_char(at at time zone 'America/Sao_Paulo','DD/MM "às" HH24:MI') as local
      from infra.request_events where context_id=${c} and request_id=${ticket.id} and action='finish'`;
  assert.ok(message.message.includes(local));
  assert.ok(message.message.includes(ticket.protocol));
  assert.ok(message.message.includes(afterVisit.place));
  assert.ok(message.message.includes(reply));
  assert.ok(!message.message.includes(reason));
  assert.equal((await guest.public("status", session)).reply, reply);
  await assert.rejects(room.cmd("manual", { id: message.id }), /Confirme/);
  const manualKey = randomUUID();
  const manual = () =>
    room.cmd("manual", { id: message.id, confirmed: true }, manualKey);
  assert.deepEqual(await manual(), await manual());
  await assert.rejects(room.read("message", preview(message)));
  assert.equal((await detail()).messages[0].state, "manual");
  const deliveries =
    await db`select state from infra.deliveries where context_id=${c} and message_id=${message.id}`;
  assert.deepEqual(
    Array.from(deliveries, (d) => d.state),
    ["manual"],
  );
  console.log(
    "F04 F07 PASS server timestamp in São Paulo, one manual record, no simulated delivery",
  );

  const refused = await room.cmd("refuse", {
    ...blocked,
    reason,
    reply: "Indeferido",
  });
  const last = (await detail()).messages[0];
  await assert.rejects(room.cmd("reopen", { ...refused, reason }), {
    code: "42501",
  });
  const reopened = await admin.cmd("reopen", { ...refused, reason });
  const active = await guest.public("status", session);
  assert.equal(active.state, "received");
  assert.match(active.reply, /reaberto/);
  assert.ok(!active.reply.includes("Indeferido"));
  await assert.rejects(room.cmd("queue", reopened));
  await assert.rejects(room.read("message", preview(last)));
  const link = secret();
  const change = {
    id: alternate.id,
    request_id: ticket.id,
    expected_contact: owner.id,
    verified: true,
    reason,
    fingerprint: hash(link),
  };
  await room.cmd("verify_contact", change);
  await assert.rejects(
    room.cmd("verify_contact", { ...change, fingerprint: hash(secret()) }),
    { code: "PT409" },
  );
  await assert.rejects(guest.public("status", session));
  const freshSession = secret();
  await guest.public("exchange", link, { fingerprint: hash(freshSession) });
  await room.cmd("queue", { ...reopened, confirmed: true });
  const [freshMessage] = (await detail()).messages;
  const corrected = await room.read(
    "message",
    preview(freshMessage, alternate),
  );
  assert.equal(corrected.data.phone, alternate.phone);
  await assert.rejects(room.read("message", preview(freshMessage, owner)));
  assert.equal((await guest.public("status", freshSession)).state, "queued");
  console.log(
    "F07 F08 F09 PASS role-scoped reopening, fresh readiness, old link revoked and recipient change reconciled",
  );
  await untouched();
}

const db = await fresh();
try {
  await verify(db);
} finally {
  await db.end();
}
