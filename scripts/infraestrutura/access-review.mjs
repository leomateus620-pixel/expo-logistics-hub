// All grants, sessions, source changes and submissions use a newly created, isolated
// PG17 fixture. No token, document, contact, or external delivery leaves the test.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fresh, actor, asActor, park, uuid, unchanged } from "./local-db.mjs";
import { setup, secret, hash, contact } from "./service.mjs";
import { image, pdf } from "./documents-safety.mjs";
import { pointInput, entryInput, invite } from "./energy.mjs";
import { node } from "./networks.mjs";

const input = (n) => ({
  ...contact,
  location_hint: "TESTE-" + n,
  phone: String(55990000000 + n),
});
const reason = "Conferência em homologação";
const noAccess = { code: "42501" };
const blocked =
  /indisponível|fechada|inativo|mudou|Confira|conferência|revogado|expirad|responsável|permissão|escala|despacho/i;

// Run independent controls to completion, even if one of them needs attention.
// Only the names of failed controls appear in the run log.
function controls() {
  const pending = [];
  const expect = (name, ok) => {
    if (!ok) pending.push(name);
  };
  const denied = async (name, op, why = blocked) => {
    try {
      await assert.rejects(op, why);
    } catch (error) {
      if (error.code !== "ERR_ASSERTION") throw error;
      expect(name, false);
    }
  };
  const finish = () =>
    assert.deepEqual(pending, [], "Controles pendentes\n" + pending.join("\n"));
  return { expect, denied, finish };
}

async function scopes(t) {
  const { db, c, room, field, admin, grant, guest, denied } = t;
  const [{ id: second }] =
    await db`select id from infra.contexts where org_id=fake(202)`;
  for (const view of [
    "park",
    "layers",
    "food",
    "locations",
    "people",
    "networks",
    "report",
    "tv",
    "files",
    "requests",
    "revision",
  ]) {
    for (const api of [
      actor(db, 3, c),
      actor(db, 5, c),
      actor(db, 11, c),
      actor(db, 1, second),
      guest,
    ]) {
      await assert.rejects(api.read(view), noAccess);
    }
  }
  await assert.rejects(
    asActor(db, 1, (tx) => tx`select public.infra_read(${c},'park')`, true),
    noAccess,
  );
  await assert.rejects(
    actor(db, 5, second).cmd("location", {
      lot_id: uuid(501),
      sector: "Pavilhões",
    }),
    /projeto/,
  );
  const other = (await actor(db, 5, second).read("park")).data;
  assert.equal(other.project, uuid(204));
  assert.deepEqual(other.entities, []);
  assert.deepEqual(other.lots, []);
  for (const api of [
    field,
    actor(db, 10, c),
    actor(db, 6, c),
    room,
    actor(db, 7, c),
  ]) {
    const p = (await api.read("park")).data;
    assert.equal(p.project, park);
    assert.deepEqual(p.entities[0].metadata, { pavilionNumber: "1" });
    assert.ok(!JSON.stringify(p).includes("RESTRITO"));
    assert.ok(
      p.lots.every((lot) => p.entities.some((x) => x.id === lot.entityId)),
    );
    assert.ok(
      !JSON.stringify((await api.read("layers")).data).includes("RESTRITO"),
    );
  }
  await grant(1, "technical");
  const equipment = await admin.cmd("node", node("transformer", "T-1"));
  const viewer = actor(db, 7, c);
  const n = (await viewer.read("networks", equipment)).data;
  assert.equal(n.limited, true);
  assert.ok(!Object.hasOwn(n, "responsible"));
  await assert.rejects(viewer.read("load_history"), /indisponível/);
  await assert.rejects(viewer.read("point", { lot_id: uuid(501) }), noAccess);
  await assert.rejects(room.read("point", { lot_id: uuid(501) }), noAccess);

  await grant(4, "technical");
  const feature = {
    layer: "water",
    label: "Rede de ensaio",
    sector: "Pavilhões",
    shape: "line",
    accuracy: "visual",
    source: "Planta de teste",
    base_revision: (await room.read("base_revision")).data,
    path: [
      [1, 1],
      [2, 2],
    ],
  };
  const fkey = randomUUID();
  const f = await room.cmd("feature", feature, fkey);
  assert.deepEqual(await room.cmd("feature", feature, fkey), f);
  await grant(4, "technical", false);
  await assert.rejects(room.cmd("feature", feature), noAccess);
  await denied(
    "N04 · rever permissão da camada na repetição de uma marcação",
    room.cmd("feature", feature, fkey),
    noAccess,
  );
  await grant(4, "technical");
  const archiveKey = randomUUID(),
    archiveInput = { id: f.id, version: f.version, reason };
  const archived = await room.cmd("archive_feature", archiveInput, archiveKey);
  assert.deepEqual(
    await room.cmd("archive_feature", archiveInput, archiveKey),
    archived,
  );
  await grant(4, "technical", false);
  await assert.rejects(
    room.cmd("archive_feature", archiveInput, archiveKey),
    noAccess,
  );
  const edit = { ...f, ...feature, layer: "requests", reason };
  await assert.rejects(
    room.cmd("feature", {
      ...edit,
      id: (
        await admin.cmd("feature", { ...feature, label: "Ensaio de mudança" })
      ).id,
    }),
    noAccess,
  );
  assert.equal(
    (
      await db`select id from infra.map_features where context_id=${c} and layer='water' and version=1 and archived_at is not null`
    ).length,
    1,
  );

  await grant(7, "technical");
  await grant(7, "coord");
  const point = await viewer.cmd("point", pointInput(2));
  const entry = {
    ...entryInput(point.id, "Dispensa"),
    requires_meter: false,
    exception: reason,
  };
  const ekey = randomUUID();
  const e = await viewer.cmd("entry", entry, ekey);
  assert.deepEqual(await viewer.cmd("entry", entry, ekey), e);
  await grant(7, "coord", false);
  await assert.rejects(viewer.cmd("entry", entry), noAccess);
  await denied(
    "N04 · rever coordenação na repetição de uma dispensa de medição",
    viewer.cmd("entry", entry, ekey),
    noAccess,
  );
  await grant(7, "technical", false);
  console.log(
    "N04 · projeção do parque, funções, vínculos e organizações conferidos",
  );
}

async function tracking(t) {
  const { db, c, guest, room, admin, field, grant, expect, denied } = t;
  const openKey = randomUUID(),
    first = secret(),
    session = secret(),
    data = input(3);
  const exchange = (k, s) =>
    guest.public("exchange", k, { fingerprint: hash(s) });
  const opened = await guest.public("open", first, data, openKey);
  assert.deepEqual(await guest.public("open", first, data, openKey), opened);
  assert.equal((await exchange(first, session)).purpose, "track");
  const scoped = (op, p, key) => guest.public(op, session, p, key);
  const current = await scoped("status");
  const dup = secret(),
    dupSession = secret();
  const anonRepeat = await guest.public("open", dup, {
    ...data,
    contact: "Outro contato de teste",
  });
  assert.equal((await exchange(dup, dupSession)).purpose, "receipt");
  assert.match(anonRepeat.receipt, /^REF-/);
  const repeatStatus = await guest.public("status", dupSession);
  assert.deepEqual(repeatStatus, {
    receipt: anonRepeat.receipt,
    state: "review",
  });
  await assert.rejects(
    guest.public("ready", dupSession, {
      confirmed: true,
      version: current.version,
    }),
    blocked,
  );
  await assert.rejects(guest.public("public_file", dupSession, image), /Anexo/);
  assert.equal(current.receipt, opened.receipt);
  assert.ok(!JSON.stringify(repeatStatus).includes(current.receipt));
  const roomKey = randomUUID(),
    phone = await room.cmd("open", data, roomKey);
  assert.equal(phone.protocol, current.receipt);
  assert.equal(phone.duplicate, true);
  const original = (await room.read("request", { id: phone.id })).data;
  assert.equal(original.contacts.length, 3);
  assert.ok(!JSON.stringify(current).includes(contact.phone));
  const repeated = original.contacts.find((x) => x.origin === "phone");
  const report = async () =>
    (await admin.read("report_lines", { section: "consolidated" })).data;
  const before = await report();
  assert.equal(before.total, 2);

  const other = secret(),
    otherSession = secret();
  const newRequest = await guest.public("open", other, input(4));
  await exchange(other, otherSession);
  assert.equal(
    (await scoped("status", { id: newRequest.id })).receipt,
    current.receipt,
  );
  const [{ n }] =
    await db`select count(*)::int n from infra.invites where fingerprint=infra.digest(${first}) and context_id=${c}`;
  assert.equal(n, 1);
  await assert.rejects(scoped("public_file", pdf()), /foto/);
  await assert.rejects(
    scoped("public_file", { ...image, mime: "image/jpeg" }),
    /Arquivo/,
  );
  const uploadKey = randomUUID();
  const upload = await scoped("public_file", image, uploadKey);
  assert.deepEqual(await scoped("public_file", image, uploadKey), upload);
  await assert.rejects(
    guest.public("confirm_file", otherSession, upload),
    /Arquivo/,
  );
  const fileKey = randomUUID();
  await scoped("confirm_file", upload, fileKey);
  await scoped("confirm_file", upload, fileKey);
  const [{ kind, request_id, restricted }] =
    await db`select kind,request_id,restricted from infra.files where context_id=${c} and id=${upload.id}`;
  assert.equal(kind, "public");
  assert.equal(request_id, phone.id);
  assert.equal(restricted, false);
  const otherUpload = await guest.public("public_file", otherSession, image);
  await assert.rejects(scoped("confirm_file", otherUpload), /Arquivo/);
  await assert.rejects(field.read("file", upload));
  await assert.rejects(guest.read("file", upload), noAccess);
  const more = await Promise.all(
    Array.from({ length: 4 }, () => scoped("public_file", image)),
  );
  const boundary = await Promise.allSettled([
    scoped("public_file", image),
    scoped("public_file", image),
  ]);
  expect(
    "D03 · máximo de seis anexos por convite simultâneo",
    boundary.filter((x) => x.status === "fulfilled").length === 1 &&
      boundary.filter(
        (x) => x.status === "rejected" && /Limite/.test(x.reason.message),
      ).length === 1,
  );
  const status = await scoped("status");
  assert.ok(!JSON.stringify(status).includes(upload.id));
  assert.ok(!JSON.stringify(status).includes(image.bytes));

  const replacement = secret(),
    session2 = secret(),
    control = { id: repeated.id, reason, fingerprint: hash(replacement) };
  await assert.rejects(
    room.cmd("recover", { ...control, verified: true }),
    /vínculo/,
  );
  await assert.rejects(room.cmd("verify_contact", control), /vínculo/);
  const verifyKey = randomUUID(),
    verified = { ...control, verified: true };
  const issued = await room.cmd("verify_contact", verified, verifyKey);
  assert.deepEqual(
    await room.cmd("verify_contact", verified, verifyKey),
    issued,
  );
  await assert.rejects(scoped("status"), blocked);
  await assert.rejects(scoped("confirm_file", more[0]), blocked);
  await assert.rejects(scoped("confirm_file", upload, fileKey), blocked);
  await assert.rejects(exchange(first, secret()), blocked);
  await assert.rejects(guest.public("status", dupSession), blocked);
  await assert.rejects(
    room.cmd("manual", { id: original.messages[0].id }),
    /responsável/,
  );
  await denied(
    "F08 · revogação do contato original antes do recibo repetido",
    guest.public("open", first, data, openKey),
  );
  assert.equal((await exchange(replacement, session2)).purpose, "track");
  assert.equal(
    (await guest.public("status", session2)).receipt,
    opened.receipt,
  );
  expect(
    "F01 · conferência do responsável não reclassifica eventos de entrada",
    JSON.stringify((await report()).rows) === JSON.stringify(before.rows),
  );

  const recovered = secret(),
    renewed = secret();
  await room.cmd("recover", {
    ...control,
    fingerprint: hash(recovered),
    verified: true,
  });
  await assert.rejects(guest.public("status", session2), blocked);
  await assert.rejects(
    room.cmd("verify_contact", verified, verifyKey),
    blocked,
  );
  await assert.rejects(exchange(replacement, secret()), blocked);
  await exchange(recovered, renewed);
  const [link] =
    await db`select invite_id from infra.link_sessions where context_id=${c} and fingerprint=infra.digest(${renewed})`;
  assert.notEqual(link.invite_id, issued.id);
  await db`update infra.link_sessions set expires_at=now()-interval '1 minute' where context_id=${c} and invite_id=${link.invite_id}`;
  await assert.rejects(guest.public("status", renewed), blocked);
  await denied(
    "F08 · não confirmar troca para sessão já expirada",
    exchange(recovered, renewed),
  );
  const freshSession = secret();
  await exchange(recovered, freshSession);
  await room.cmd("revoke", { id: link.invite_id });
  await assert.rejects(guest.public("status", freshSession), blocked);
  await assert.rejects(exchange(recovered, secret()), blocked);
  await grant(4, "central", false);
  await assert.rejects(room.cmd("open", data, roomKey), noAccess);
  await grant(4, "central");

  const expireKey = randomUUID(),
    past = secret(),
    pastData = input(12);
  const expired = await guest.public("open", past, pastData, expireKey);
  await db`update infra.invites set expires_at=now()-interval '1 minute' where id=${expired.id}`;
  await assert.rejects(exchange(past, secret()), blocked);
  await denied(
    "F08 · conferir validade antes do recibo de abertura repetida",
    guest.public("open", past, pastData, expireKey),
  );
  console.log(
    "F01 F02 F07 F08 D03 · contatos, recibos, sessões privadas e anexos conferidos",
  );
}

export async function check(db) {
  const fixed = await unchanged(db);
  await db`update public.map_entities set metadata='{"pavilionNumber":"1","buyer":"RESTRITO","prices":"RESTRITO","contracts":"RESTRITO"}'::jsonb where id=fake(401)`;
  const jobs = await setup(db);
  const { c, location } = jobs;
  const t = {
    ...jobs,
    db,
    ...controls(),
    field: actor(db, 2, c),
    room: actor(db, 4, c),
    guest: actor(db, null, c),
  };
  for (let i = 1; i <= 17; i++) await location(i);
  try {
    await scopes(t);
    await tracking(t);
    await reconciliation(t);
    await contactChanges(t);
    await service(t);
    await sources(t);
    await throttle(t);
  } finally {
    await db`update public.map_entities set metadata='{}'::jsonb where id=fake(401)`;
  }
  await fixed();
  t.finish();
  console.log("PASS N04 F01 F02 F03 F04 F05 F06 F07 F08 F09 D03");
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh();
  try {
    await check(db);
  } finally {
    await db.end();
  }
}

async function service(t) {
  const { db, c, admin, room, field, shift_id, denied, expect, guest, grant } =
    t;
  const initialData = input(5),
    first = secret(),
    key = randomUUID(),
    session = secret();
  const incoming = await Promise.all([
    guest.public("open", first, initialData, key),
    guest.public("open", first, initialData, key),
  ]);
  assert.deepEqual(incoming[0], incoming[1]);
  await guest.public("exchange", first, { fingerprint: hash(session) });
  const a = await room.cmd("queue", await room.cmd("open", initialData));
  const b = await room.cmd("queue", await room.cmd("open", input(6)));
  const z = await room.cmd("queue", await room.cmd("open", input(7)));
  const claim = (api, x) => api.cmd("claim", { ...x, shift_id });
  await assert.rejects(claim(room, b), noAccess);
  const winners = await Promise.allSettled([claim(room, a), claim(admin, a)]);
  const dispatch = winners.find((x) => x.status === "fulfilled")?.value;
  assert.ok(dispatch);
  assert.equal(
    winners.filter((x) => x.status === "rejected" && x.reason.code === "PT409")
      .length,
    1,
  );
  const order = async () =>
    (await room.read("requests", { state: "queued" })).data.rows.map(
      (x) => x.id,
    );
  const onSite = await field.cmd("arrive", dispatch);
  const obstacle = {
    ...onSite,
    outcome: "exhibitor",
    cause: "access",
    reply: "Libere o acesso.",
    confirmed: true,
    no_photo_reason: "Chuva de ensaio",
  };
  const doneKey = randomUUID();
  const blockedVisit = await field.cmd("finish", obstacle, doneKey);
  assert.deepEqual(await field.cmd("finish", obstacle, doneKey), blockedVisit);
  await assert.rejects(
    field.cmd("finish", { ...obstacle, cause: "cabling" }, doneKey),
    { code: "PT409" },
  );
  const ready = { version: blockedVisit.version, confirmed: true };
  await Promise.all([
    guest.public("ready", session, ready),
    guest.public("ready", session, ready),
  ]);
  assert.deepEqual(await order(), [b.id, z.id, a.id]);
  const next = await claim(room, b);
  const undone = await room.cmd("unassign", { ...next, reason });
  await assert.rejects(field.cmd("arrive", next), { code: "PT409" });
  const working = await field.cmd("arrive", await claim(room, undone));
  const blockedInternal = await field.cmd("finish", {
    ...obstacle,
    ...working,
    outcome: "internal",
    cause: "material",
    owner: uuid(302),
    reason,
    reply: "Aguardando material.",
  });
  await room.cmd("resume", blockedInternal);
  assert.deepEqual(await order(), [b.id, z.id, a.id]);
  const msg = (await room.read("request", b)).data.messages[0];
  await room.cmd("failed", { id: msg.id, reason });
  await room.cmd("retry", { id: msg.id });
  const queue = async (x) => (await room.read("request", { id: x.id })).data;
  await room.cmd("cancel", {
    ...(await queue(b)),
    reason,
    reply: "Cancelamento de ensaio",
  });
  await room.cmd("refuse", { ...z, reason, reply: "Recusa de ensaio" });
  const retry = await claim(room, await queue(a));
  const returned = await field.cmd("arrive", retry);
  const operation = {
    ...returned,
    outcome: "done",
    confirmed: true,
    no_photo_reason: "Chuva",
    reply: "Ligação concluída.",
  };
  const pending = randomUUID();
  const completions = await Promise.all([
    field.cmd("finish", operation, pending),
    field.cmd("finish", operation, pending),
  ]);
  assert.deepEqual(completions[0], completions[1]);
  assert.equal((await guest.public("status", session)).state, "done");
  const complete = await queue(a);
  assert.equal(complete.visits.length, 2);
  assert.equal(complete.events.filter((e) => e.state === "done").length, 1);
  const previous = (
    await db`select starts_at,ends_at from infra.shifts where context_id=${c} and id=${shift_id}`
  )[0];
  await db`update infra.shifts set starts_at=now()-interval '2 hours',ends_at=now()-interval '1 minute' where context_id=${c} and id=${shift_id}`;
  await denied(
    "F09 · não devolver conclusão após fim da escala",
    field.cmd("finish", operation, pending),
  );
  await db`update infra.shifts set starts_at=${previous.starts_at},ends_at=${previous.ends_at} where context_id=${c} and id=${shift_id}`;

  const changing = await room.cmd("queue", await room.cmd("open", input(8)));
  const fieldSession = await field.cmd("arrive", await claim(room, changing));
  await db`update gastro_private.points set commercial_operator_id=fake(802) where id=fake(508)`;
  try {
    await assert.rejects(field.cmd("start", fieldSession), /referência mudou/);
    await denied(
      "F09 · revalidar ocupação antes de concluir ligação",
      field.cmd("finish", { ...operation, ...fieldSession }),
    );
    const remedy = await field.cmd("finish", {
      ...obstacle,
      ...fieldSession,
      outcome: "internal",
      cause: "material",
      owner: uuid(302),
      reason,
      reply: "Aguardando verificação do local.",
    });
    await assert.rejects(room.cmd("resume", remedy), /responsável/);
  } finally {
    await db`update gastro_private.points set commercial_operator_id=fake(801) where id=fake(508)`;
  }
  const active = await queue(changing);
  if (active.state === "internal")
    await room.cmd("cancel", { ...active, reason, reply: "Local a conferir" });
  const stale = await room.cmd("queue", await room.cmd("open", input(9)));
  await db`update gastro_private.points set commercial_operator_id=fake(802) where id=fake(509)`;
  try {
    await assert.rejects(claim(room, stale), /mudou/);
  } finally {
    await db`update gastro_private.points set commercial_operator_id=fake(801) where id=fake(509)`;
  }
  expect(
    "F09 · fila sem atribuição após troca de operador",
    (await queue(stale)).state === "queued",
  );
  const override = await room.cmd("queue", await room.cmd("open", input(2)));
  const later = { ...override, shift_id, reason };
  await assert.rejects(room.cmd("claim", later), noAccess);
  await grant(4, "coord");
  const overrideKey = randomUUID(),
    exception = await room.cmd("claim", later, overrideKey);
  assert.deepEqual(await room.cmd("claim", later, overrideKey), exception);
  await grant(4, "coord", false);
  await assert.rejects(room.cmd("claim", later, overrideKey), noAccess);
  await room.cmd("unassign", { ...exception, reason });
  assert.deepEqual(await order(), [stale.id, override.id]);
  console.log(
    "F03 F04 F05 F06 F07 F09 · disputa, ordem, duas visitas, correção e mudança de plantão conferidas",
  );
}

async function sources(t) {
  const { db, admin, guest, c, denied, expect } = t;
  const priv = secret(),
    session = secret();
  const info = () => guest.public("info", "", {});
  assert.equal((await info()).open, true);
  await guest.public("open", priv, input(10));
  await guest.public("exchange", priv, { fingerprint: hash(session) });
  const pt = await admin.cmd("point", pointInput(11));
  const loadKey = randomUUID(),
    payload = {
      point_id: pt.id,
      fingerprint: hash(secret()),
      reviewed_contact: "responsavel@example.invalid",
      confirmed: true,
    };
  const first = await admin.cmd("invite_load", payload, loadKey);
  assert.deepEqual(await admin.cmd("invite_load", payload, loadKey), first);
  const invitation = await invite(admin, guest, pt.id);
  await assert.rejects(admin.cmd("invite_load", payload, loadKey), blocked);
  const freeze = async (label) => {
    await assert.rejects(admin.read("park"), noAccess);
    expect(
      "N04 · " + label + " fecha a entrada pública",
      (await info()).open === false,
    );
    await denied(
      "N04 · " + label + " bloqueia novos pedidos",
      guest.public("open", secret(), input(11)),
    );
    await denied(
      "F08 · " + label + " bloqueia troca de segredo",
      guest.public("exchange", priv, { fingerprint: hash(secret()) }),
    );
    await denied(
      "F08 · " + label + " invalida sessão de acompanhamento",
      guest.public("status", session),
    );
    await denied(
      "F08 · " + label + " invalida convite da declaração",
      invitation.read("load_form"),
    );
  };
  await db`update infra.contexts set intake=false where id=${c}`;
  assert.equal((await info()).open, false);
  await assert.rejects(guest.public("open", secret(), input(10)), /fechada/);
  assert.equal((await guest.public("status", session)).state, "received");
  await db`update infra.contexts set enabled=false,intake=true where id=${c}`;
  await freeze("edição desativada");
  await db`update infra.contexts set enabled=true where id=${c}`;
  await db`update public.map_projects set is_archived=true where id=${park}`;
  try {
    await freeze("projeto arquivado");
  } finally {
    await db`update public.map_projects set is_archived=false where id=${park}`;
  }
  await db`update infra.contexts set org_id=fake(202) where id=${c}`;
  try {
    await freeze("projeto fora da organização");
  } finally {
    await db`update infra.contexts set org_id=fake(102) where id=${c}`;
  }
  assert.equal((await info()).open, true);
  assert.equal((await guest.public("status", session)).state, "received");
  assert.ok(await invitation.read("load_form"));
  console.log("N04 F08 · bloqueio e recuperação de sessão e fontes conferidos");
}

async function throttle(t) {
  const { guest } = t,
    phone = input(14);
  // Exhaust exactly one synthetic contact. Internal callers and other contacts
  // must still be able to work, even if this contact has to wait.
  for (let i = 0; i < 12; i++) await guest.public("open", secret(), phone);
  await assert.rejects(guest.public("open", secret(), phone), {
    code: "PT429",
  });
  assert.ok((await guest.public("open", secret(), input(13))).receipt);
  assert.equal((await t.room.cmd("open", phone)).duplicate, true);
  console.log(
    "F02 F08 · limite por contato preserva os demais solicitantes e o registro pela sala",
  );
}

// Two reports start without a common destination. The older one is the
// duplicate. A prior contact must never become the default message recipient
// merely because the inbox sorts contacts chronologically.
async function reconciliation({ db, c, admin, room, guest }) {
  const sourceKey = secret(),
    targetKey = secret(),
    firstSession = secret(),
    secondSession = secret();
  const external = async (n, key, session) => {
    const data = {
      ...input(n),
      location_hint: n === 15 ? "Portão lateral a conferir" : "TESTE-1",
    };
    const intake = await guest.public("open", key, data);
    await guest.public("exchange", key, { fingerprint: hash(session) });
    const ticket = (await room.read("requests", { q: intake.receipt })).data
      .rows[0];
    const detail = (await room.read("request", ticket)).data;
    return {
      ticket,
      intake,
      owner: detail.contacts[0],
      message: detail.messages[0],
    };
  };
  const older = await external(15, sourceKey, firstSession);
  const current = await external(16, targetKey, secondSession);
  const summary = async () =>
    (await admin.read("report_lines", { section: "consolidated" })).data;
  const before = await summary();
  await admin.cmd("merge", {
    id: older.ticket.id,
    version: older.ticket.version,
    target: current.ticket.id,
    reason,
  });
  const detail = async () =>
    (await room.read("request", { id: current.ticket.id })).data;
  const refreshed = await detail();
  assert.equal(refreshed.contacts.length, 2);
  assert.equal(refreshed.contacts.filter((k) => k.main).length, 1);
  assert.equal(refreshed.contacts[0].id, current.owner.id);
  assert.equal(refreshed.repeat_count, 1);
  assert.ok(
    refreshed.messages.every((x) => x.contact_id === refreshed.contacts[0].id),
  );
  const firstView = await guest.public("status", firstSession);
  assert.equal(firstView.state, "merged");
  assert.equal(firstView.receipt, older.intake.receipt);
  assert.ok(!JSON.stringify(firstView).includes(current.intake.receipt));
  await assert.rejects(
    guest.public("public_file", firstSession, image),
    blocked,
  );
  const after = await summary();
  assert.equal(after.total, before.total + 1);
  const replacement = secret(),
    verifiedSession = secret();
  const change = {
    id: older.owner.id,
    verified: true,
    fingerprint: hash(replacement),
    reason,
  };
  await assert.rejects(room.cmd("recover", change), /vínculo/);
  await room.cmd("verify_contact", change);
  await assert.rejects(guest.public("status", firstSession), blocked);
  await assert.rejects(guest.public("status", secondSession), blocked);
  await guest.public("exchange", replacement, {
    fingerprint: hash(verifiedSession),
  });
  assert.equal(
    (await guest.public("status", verifiedSession)).receipt,
    current.intake.receipt,
  );
  const redirected = await detail();
  assert.equal(redirected.contacts[0].id, older.owner.id);
  assert.equal(redirected.contacts.filter((k) => k.main).length, 1);
  assert.equal(redirected.repeat_count, 1);
  assert.deepEqual((await summary()).rows, after.rows);
  assert.ok(
    !JSON.stringify(redirected.messages).includes(older.intake.receipt),
  );
  await assert.rejects(
    room.cmd("manual", { id: older.message.id }),
    /responsável/,
  );
  await assert.rejects(
    room.cmd("manual", { id: current.message.id }),
    /responsável/,
  );
  const queued = await room.cmd("queue", {
    id: redirected.id,
    version: redirected.version,
  });
  const latest = await detail();
  assert.equal(latest.messages.length, 1);
  assert.equal(latest.messages[0].contact_id, older.owner.id);
  assert.ok(latest.messages[0].message.includes(current.intake.receipt));
  const [{ n }] =
    await db`select count(*)::int n from infra.request_events where action='open' and context_id=${c}
    and request_id=${older.ticket.id} and contact_id=${older.owner.id}`;
  assert.equal(n, 1);
  await room.cmd("cancel", {
    ...queued,
    reason,
    reply: "Encerramento do ensaio.",
  });
  console.log(
    "F01 F08 · destinatário da conciliação manual conferido antes e após verificação",
  );
}

async function contactChanges({ room, admin, guest, db, c }) {
  const requested = await room.cmd("open", input(17));
  await Promise.all(
    ["Outro A", "Outro B"].map((name) =>
      room.cmd("open", { ...input(17), contact: name }),
    ),
  );
  const details = async () =>
    (await room.read("request", { id: requested.id })).data;
  const additions = (await details()).contacts.filter((x) => !x.main);
  assert.equal(additions.length, 2);
  const keys = [secret(), secret()];
  const links = await Promise.all(
    additions.map((x, i) =>
      [room, admin][i].cmd("verify_contact", {
        id: x.id,
        verified: true,
        reason,
        fingerprint: hash(keys[i]),
      }),
    ),
  );
  const verified = await details();
  assert.equal(verified.contacts.filter((x) => x.main).length, 1);
  const chosen = additions.findIndex((x) => x.id === verified.contacts[0].id);
  assert.ok(chosen >= 0);
  const [active] =
    await db`select count(*)::int n from infra.invites where context_id=${c} and revoked_at is null
    and id in (${links[0].id},${links[1].id})`;
  assert.equal(active.n, 1);
  assert.equal(
    (
      await guest.public("exchange", keys[chosen], {
        fingerprint: hash(secret()),
      })
    ).purpose,
    "track",
  );
  await assert.rejects(
    guest.public("exchange", keys[1 - chosen], { fingerprint: hash(secret()) }),
    blocked,
  );
  console.log(
    "F08 · duas conferências simultâneas mantêm um responsável e um acesso válido",
  );
}
