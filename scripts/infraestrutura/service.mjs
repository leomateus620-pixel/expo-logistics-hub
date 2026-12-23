import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { fresh, actor, uuid, asActor, unchanged } from "./local-db.mjs";
export const secret = () => randomBytes(32).toString("hex");
export const hash = (s) => createHash("sha256").update(s).digest("hex");
export const contact = {
  service: "energy",
  ready: true,
  clear: true,
  company: "Montagem de ensaio",
  email: "contato@example.invalid",
  contact: "Teste da sala",
  phone: "55999999999",
  description: "Acesso pelo portão lateral",
  origin: "phone",
};
export async function setup(sql) {
  const c = (await sql`select id from infra.contexts`)[0].id;
  await sql`insert into infra.contexts(org_id,project_id,edition) values(fake(202),fake(204),2028)`;
  const admin = actor(sql, 1, c);
  const grant = (i, task, active = true) =>
    admin.cmd("grant", {
      actor: uuid(i),
      task,
      active,
      reason: "Homologação isolada",
    });
  await admin.cmd("settings", { version: 0, intake: true });
  await grant(4, "central");
  const location = async (i) =>
    (
      await admin.cmd("location", {
        lot_id: uuid(500 + i),
        sector: "Pavilhões",
      })
    ).id;
  const plan = {
    specialty: "energy",
    name: "Elétrica",
    responsible: uuid(302),
    starts_at: new Date(Date.now() - 36e5),
    ends_at: new Date(Date.now() + 8 * 36e5),
  };
  const { shift_id, id: team_id } = await admin.cmd("team", plan);
  return { admin, c, location, shift_id, team_id, grant, plan };
}
export async function check(sql) {
  const untouched = await unchanged(sql);
  const { admin, c, location, shift_id, grant, plan } = await setup(sql);
  const field = actor(sql, 2, c),
    room = actor(sql, 4, c),
    guest = actor(sql, null, c);
  for (const user of [1, 2, 4, 6, 10])
    assert.equal(
      (await actor(sql, user, c).call("infra_context", [uuid(102)])).length,
      1,
    );
  for (const user of [3, 5, 11])
    await assert.rejects(actor(sql, user, c).read("requests"), {
      code: "42501",
    });
  await assert.rejects(
    asActor(sql, 1, (t) => t`select public.infra_read(${c},'requests')`, true),
    { code: "42501" },
  );
  for (const user of [1, 2, 3, 5, null])
    await assert.rejects(
      asActor(sql, user, (t) => t`select * from infra.requests`),
      { code: "42501" },
    );
  await assert.rejects(guest.read("requests"), { code: "42501" });
  await assert.rejects(room.cmd("team", plan), { code: "42501" });
  await assert.rejects(
    admin.cmd("team", { ...plan, name: "Colisão" }),
    /escala/,
  );
  assert.equal((await admin.read("teams")).data.length, 1);
  console.log(
    "N03 N04 PASS membership, aliases, RLS, session, role and collision",
  );
  for (let i = 1; i <= 8; i++) await location(i);
  const A = secret(),
    key = randomUUID(),
    data = { ...contact, location_hint: "TESTE-1" };
  const open = await guest.public("open", A, data, key);
  assert.deepEqual(await guest.public("open", A, data, key), open);
  await assert.rejects(
    guest.public("open", A, { ...data, contact: "Outro" }, key),
    { code: "PT409" },
  );
  const incoming = await Promise.all(
    Array.from({ length: 4 }, (_, i) =>
      guest.public("open", secret(), { ...data, contact: "Outro " + i }),
    ),
  );
  assert(
    incoming.every(
      (x) =>
        x.receipt.startsWith("REF-") &&
        !JSON.stringify(x).includes(open.receipt),
    ),
  );
  const phone = await room.cmd("open", data);
  assert.equal(phone.duplicate, true);
  assert.equal(phone.protocol, open.receipt);
  assert.equal((await room.read("requests")).data.total, 1);
  const ticket = async (id, api = room) =>
    (await api.read("request", { id })).data;
  const first = await ticket(phone.id);
  assert.equal(first.contacts.length, 6);
  const second = await room.cmd("open", { ...data, entry_code: "2" });
  assert.equal(second.duplicate, false);
  const extra = await Promise.all(
    Array.from({ length: 5 }, () =>
      room.cmd("open", { ...data, location_hint: "TESTE-5" }),
    ),
  );
  assert.equal(new Set(extra.map((x) => x.id)).size, 1);
  console.log(
    "F01 F02 PASS retry, two channels, five concurrent calls and separate entry",
  );
  const queue = async (x) => room.cmd("queue", x);
  const a = await queue(phone);
  const B = await queue(
    await room.cmd("open", { ...data, location_hint: "TESTE-2" }),
  );
  const C = await queue(
    await room.cmd("open", { ...data, location_hint: "TESTE-3" }),
  );
  const claims = await Promise.allSettled([
    room.cmd("claim", { ...a, shift_id }),
    admin.cmd("claim", { ...a, shift_id }),
  ]);
  const won = claims.find((x) => x.status === "fulfilled")?.value;
  assert(won);
  assert.equal(
    claims.filter((x) => x.status === "rejected" && x.reason.code === "PT409")
      .length,
    1,
  );
  assert.equal((await field.read("requests")).data.total, 1);
  await assert.rejects(ticket(B.id, field));
  console.log("F03 PASS one winner, one PT409");
  const working = await field.cmd("arrive", won);
  const finish = {
    ...working,
    outcome: "exhibitor",
    cause: "access",
    reply: "Retire o caminhão antes de retornar.",
    confirmed: true,
  };
  await assert.rejects(field.cmd("finish", finish));
  const repeated = randomUUID(),
    blocked = await field.cmd(
      "finish",
      { ...finish, no_photo_reason: "Chuva" },
      repeated,
    );
  assert.deepEqual(
    await field.cmd(
      "finish",
      { ...finish, no_photo_reason: "Chuva" },
      repeated,
    ),
    blocked,
  );
  const session = secret();
  await guest.public("exchange", A, { fingerprint: hash(session) });
  const report = await guest.public("status", session, { id: B.id });
  assert.equal(report.receipt, open.receipt);
  assert.equal(report.state, "exhibitor");
  assert(!JSON.stringify(report).includes(contact.email));
  await assert.rejects(guest.public("status", secret()));
  const ready = { confirmed: true, version: report.version };
  await Promise.all([
    guest.public("ready", session, ready),
    guest.public("ready", session, ready),
  ]);
  const order = async () =>
    (await room.read("requests", { state: "queued" })).data.rows.map(
      (t) => t.id,
    );
  assert.deepEqual(await order(), [B.id, C.id, a.id]);
  console.log("F04 PASS B,C,A, one reinsertion");
  const claim = (x) => room.cmd("claim", { ...x, shift_id });
  const b = await claim(B);
  const old = await room.cmd("unassign", { ...b, reason: "Mudança de turno" });
  await assert.rejects(field.cmd("arrive", b), { code: "PT409" });
  const internal = await field.cmd("finish", {
    ...finish,
    ...(await field.cmd("arrive", await claim(old))),
    outcome: "internal",
    cause: "material",
    owner: uuid(302),
    reason: "Repor cabo",
    reply: "Aguardando material",
    no_photo_reason: "Sem foto",
  });
  await room.cmd("resume", internal);
  assert.deepEqual(await order(), [B.id, C.id, a.id]);
  const freshA = await ticket(a.id);
  const visit = await field.cmd(
    "arrive",
    await admin.cmd("claim", {
      id: a.id,
      version: freshA.version,
      shift_id,
      reason: "Atendimento excepcional auditado",
    }),
  );
  await field.cmd("finish", {
    ...visit,
    outcome: "done",
    reply: "Ligação concluída.",
    confirmed: true,
    no_photo_reason: "Chuva",
  });
  const complete = await ticket(a.id);
  assert.equal(complete.visits.length, 2);
  assert.equal(complete.state, "done");
  assert.equal(complete.visits[0].cause, "access");
  assert.equal((await guest.public("status", session)).state, "done");
  console.log(
    "F05 F09 PASS internal priority, stale offline write rejected, 2 visits 1 completion",
  );
  const msg = complete.messages[0];
  await room.cmd("failed", { id: msg.id, reason: "Teste isolado de falha" });
  await room.cmd("retry", { id: msg.id });
  assert.equal((await ticket(a.id)).messages.length, complete.messages.length);
  const refused = await room.cmd("refuse", {
    ...second,
    reason: "Teste",
    reply: "Pedido recusado",
  });
  const reopened = await admin.cmd("reopen", {
    ...refused,
    reason: "Retificação",
  });
  assert.equal(
    (
      await room.cmd("cancel", {
        ...reopened,
        reason: "Pedido retirado",
        reply: "Cancelado",
      })
    ).state,
    "cancelled",
  );
  await room.cmd("revoke", { id: open.id });
  await assert.rejects(guest.public("status", session));
  await assert.rejects(
    guest.public("exchange", A, { fingerprint: hash(secret()) }),
  );
  await grant(4, "central", false);
  await assert.rejects(room.cmd("open", data), { code: "42501" });
  console.log(
    "F07 F08 PASS retry, refusal, cancel, revoke, no access by protocol or after loss of grant",
  );
  await untouched();
}
if (import.meta.url === "file://" + process.argv[1]) {
  const sql = await fresh();
  try {
    await check(sql);
  } finally {
    await sql.end();
  }
}
