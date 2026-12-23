import assert from "node:assert/strict";
import { fresh, actor, uuid, unchanged, asActor } from "./local-db.mjs";
import { setup, contact, secret } from "./service.mjs";
import { pointInput, invite, items } from "./energy.mjs";
import { image, proof } from "./documents-safety.mjs";

const forbidden = { code: "42501" };
const redact = (value, needles) => {
  const raw = JSON.stringify(value);
  for (const hidden of needles)
    assert(
      !raw.includes(hidden),
      "Unexpected disclosure of controlled value " + hidden,
    );
};

async function catalog(db) {
  const [tables] =
    await db`select count(*)::int n, count(*) filter(where not relrowsecurity)::int no_rls
  from pg_class where relnamespace='infra'::regnamespace and relkind in ('r','p')`;
  assert.ok(tables.n > 50);
  assert.equal(tables.no_rls, 0);
  const [policies] =
    await db`select count(*)::int n from pg_policies where schemaname='infra'`;
  assert.equal(policies.n, 0);
  const gateways = await db`select proname,prosecdef,proconfig,
  has_function_privilege('authenticated',oid,'EXECUTE') member,
  has_function_privilege('anon',oid,'EXECUTE') guest,
  has_function_privilege('service_role',oid,'EXECUTE') service
   from pg_proc where pronamespace='public'::regnamespace and proname ~ '^infra_' order by proname`;
  assert.deepEqual(
    gateways.map((x) => x.proname),
    ["infra_command", "infra_context", "infra_public", "infra_read"],
  );
  for (const row of gateways) {
    assert.equal(row.prosecdef, true);
    assert.ok(row.proconfig.includes('search_path=""'));
    assert.equal(row.member, row.proname !== "infra_public");
    assert.equal(row.guest, row.proname === "infra_public");
    assert.equal(row.service, false);
  }
  for (const role of ["authenticated", "anon", "service_role"]) {
    const [acl] =
      await db`select has_schema_privilege(${role}::name,'infra','USAGE,CREATE') allowed,
    (select count(*)::int from pg_class where relnamespace='infra'::regnamespace and relkind in ('r','p','v','m')
      and has_table_privilege(${role}::name,oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) tables,
    (select count(*)::int from pg_class where relnamespace='infra'::regnamespace and case when relkind='S'
      then has_sequence_privilege(${role}::name,oid,'USAGE,SELECT,UPDATE') else false end) sequences,
    (select count(*)::int from pg_proc where pronamespace='infra'::regnamespace
      and (prosecdef or has_function_privilege(${role}::name,oid,'EXECUTE'))) functions`;
    assert.deepEqual(
      { ...acl },
      { allowed: false, tables: 0, sequences: 0, functions: 0 },
    );
  }
  for (const id of [null, 1, 2, 3, 5, 7]) {
    await assert.rejects(
      asActor(db, id, (t) => t`select * from infra.blobs`),
      forbidden,
    );
    await assert.rejects(
      asActor(db, id, (t) => t`select infra.authorize(fake(102))`),
      forbidden,
    );
    await assert.rejects(
      asActor(
        db,
        id,
        (t) => t`update infra.letters set number=null where false`,
      ),
      forbidden,
    );
  }
  console.log(
    "N04 PASS",
    tables.n,
    "private tables RLS default deny, no ACL leakage, four fixed-path RPCs",
  );
}

export async function check(db) {
  const fixed = await unchanged(db);
  await catalog(db);
  const { admin: a, c, grant, plan, shift_id } = await setup(db);
  const guest = actor(db, null, c),
    view = actor(db, 7, c),
    stock = actor(db, 8, c),
    safety = actor(db, 9, c);
  const field = actor(db, 2, c),
    office = actor(db, 4, c),
    secondField = actor(db, 10, c);
  await grant(1, "cost");
  await grant(1, "technical");
  await grant(8, "stock");
  await grant(9, "safety");
  const otherContext = (
    await db`select id from infra.contexts where org_id=fake(202)`
  )[0].id;
  for (const user of [3, 5, 11, null]) {
    for (const what of [
      "requests",
      "teams",
      "metrics",
      "summary",
      "report",
      "tv",
      "safety",
      "stock",
      "letters",
      "files",
      "park",
    ])
      await assert.rejects(actor(db, user, c).read(what), forbidden);
  }
  await assert.rejects(
    asActor(db, 1, (t) => t`select public.infra_read(${c},'tv')`, true),
    forbidden,
  );
  await assert.rejects(actor(db, 1, otherContext).read("tv"), forbidden);
  await assert.rejects(a.public("info", null), forbidden);
  assert.equal((await actor(db, 5, otherContext).read("tv")).data.total, 0);
  const extra = "ContatoExclusivoTeste";
  const privateFields = [
    contact.company,
    contact.contact,
    contact.description,
    contact.email,
    contact.phone,
    extra,
  ];
  const anonymous = await guest.public("open", secret(), {
    ...contact,
    location_hint: "Local " + extra,
    entry_code: "ENTRADA " + extra,
    sector: "SETOR " + extra,
  });
  const unverified = (await a.read("requests", { q: extra })).data.rows[0];
  assert.equal(anonymous.receipt, unverified.protocol);
  const point = await a.cmd("point", pointInput(1));
  const declaration = await invite(a, guest, point.id);
  const declared = await declaration.send(items);
  const customer = { location_hint: "TESTE-1", ...contact, entry_code: "E-1" };
  const request = await a.cmd("open", customer);
  const queued = await office.cmd("queue", request);
  const assigned = await office.cmd("claim", { ...queued, shift_id });
  const proofPhoto = await a.cmd("file", {
    ...image,
    kind: "photo",
    caption: "Anexo " + extra,
  });
  await a.cmd("file_commit", { ...proofPhoto, request_id: request.id });
  await a.cmd("expense", {
    request_id: request.id,
    amount: 4123.45,
    label: "Despesa " + extra,
    source: "Pedido de teste",
  });
  const forbiddenValues = [
    ...privateFields,
    proofPhoto.id,
    "4123.45",
    "Voluntário 2",
    "teste@example.invalid",
  ];
  for (const api of [view, stock, safety]) {
    const queue = (await api.read("requests", { board: true })).data;
    assert.equal(queue.rows.length, 2);
    const row = queue.rows.find((x) => x.id === unverified.id);
    assert.equal(row.place, "A conferir");
    assert.equal(row.entry_code, null);
    redact(queue, forbiddenValues);
    assert.equal((await api.read("requests", { q: extra })).data.total, 0);
    const roster = (await api.read("teams")).data;
    assert.equal(roster[0].responsible, null);
    assert.deepEqual(roster[0].shifts[0].people, []);
    redact(roster, forbiddenValues);
    await assert.rejects(api.read("request", { id: request.id }));
    await assert.rejects(api.read("point", { id: point.id }));
    await assert.rejects(api.read("declaration", { id: declared.id }));
    await assert.rejects(api.read("file", proofPhoto), forbidden);
    await assert.rejects(api.read("costs"), forbidden);
    await assert.rejects(api.read("audit"), forbidden);
    await assert.rejects(api.cmd("claim", { ...queued, shift_id }), forbidden);
    const metrics = (await api.read("metrics")).data;
    assert.equal(metrics.received, 2);
    redact(metrics, forbiddenValues);
    const dashboard = (await api.read("summary")).data;
    const report = (await api.read("report")).data;
    assert.equal(dashboard.received, 2);
    for (const data of [dashboard, report]) {
      assert.equal(data.portfolio.total, 0);
      assert.equal("finance" in data, false);
      assert.equal("power" in data, false);
      assert.equal("prevention" in data, api === safety);
      assert.equal("procurement" in data, api === stock);
      assert.equal("office" in data, false);
      redact(data, forbiddenValues);
    }
    await assert.rejects(api.read("history"), forbidden);
  }
  const projectionKeys = [
    "anchor",
    "approximate",
    "created_at",
    "entered_at",
    "ordinal",
    "priority",
    "protocol",
    "sector",
    "service",
    "state",
    "team",
  ];
  for (const api of [a, view, safety, stock, office]) {
    const tv = (await api.read("tv", { plan: true })).data;
    assert.equal(tv.total, 2);
    assert.equal(tv.working, 1);
    assert.equal(tv.queue.length, 2);
    redact(tv, [
      ...forbiddenValues,
      request.id,
      unverified.id,
      anonymous.receipt,
      point.id,
      declared.id,
    ]);
    for (const line of tv.queue) {
      assert.equal(line.protocol.length, 5);
      assert.deepEqual(Object.keys(line).sort(), projectionKeys);
    }
    assert.equal(
      tv.queue.find((line) => line.protocol === unverified.protocol.slice(-5))
        .sector,
      "A conferir",
    );
  }
  console.log(
    "N04 D05 PASS isolated organizations, query-only roles, unknown location redaction and TV allowlist",
  );
  const read = async (api, target, id) => (await api.read(target, { id })).data;
  const ticket = await read(field, "request", request.id);
  assert.equal(ticket.contacts, null);
  assert.equal(ticket.messages, null);
  assert.equal(ticket.links, null);
  const document = await read(field, "declaration", declared.id);
  assert.equal(document.watts, 13500);
  assert.equal(document.phone, undefined);
  assert.equal(document.email, undefined);
  assert.deepEqual((await read(field, "point", point.id)).invitations, []);
  for (const action of [
    "mount",
    "reading",
    "entry",
    "assign_meter",
    "check_load",
    "review_load",
    "node",
    "interference",
  ]) {
    await assert.rejects(field.cmd(action, { point_id: point.id }), forbidden);
  }
  const next = await a.cmd("team", {
    ...plan,
    responsible: uuid(310),
    name: "Troca de turno de ensaio",
  });
  const requeue = await office.cmd("unassign", { ...assigned, ...proof });
  const second = await office.cmd("claim", {
    ...requeue,
    shift_id: next.shift_id,
  });
  for (const target of ["request", "point", "declaration"]) {
    const id =
      target === "request"
        ? request.id
        : target === "point"
          ? point.id
          : declared.id;
    await assert.rejects(field.read(target, { id }));
    await read(secondField, target, id);
  }
  await assert.rejects(field.cmd("arrive", second), /escala/);
  await assert.rejects(field.read("file", proofPhoto), forbidden);
  assert.equal((await field.read("requests")).data.total, 0);
  assert.equal((await field.read("tv")).data.total, 0);
  const active = await secondField.cmd("arrive", second);
  await db`update infra.shifts set ends_at=now()-interval '1 second' where context_id=${c} and id=${next.shift_id}`;
  assert.equal((await secondField.read("requests")).data.total, 0);
  await assert.rejects(secondField.cmd("start", active), /escala/);
  await assert.rejects(secondField.read("declaration", { id: declared.id }));
  await assert.rejects(secondField.read("file", proofPhoto), forbidden);
  console.log(
    "N04 F09 PASS current shift visibility, assignment transfer, technical actions denied to field-only role",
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
