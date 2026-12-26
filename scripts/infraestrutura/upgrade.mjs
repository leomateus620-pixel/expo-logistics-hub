// D06. Every database is freshly created on the private socket by local-db.
// This script accepts no deployment URL, mutates no existing database and
// intentionally leaves its generated databases available for inspection.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import { readMigrationFiles } from "drizzle-orm/migrator";
import postgres from "postgres";
import {
  fresh,
  actor,
  asActor,
  options,
  migrate,
  unchanged,
  installPrivatePlan,
  isInfraMigration,
  uuid,
} from "./local-db.mjs";
import { previousSchema, checkpoint } from "./upgrade-contracts.mjs";
import { contact, secret, hash } from "./service.mjs";
import { image } from "./documents-safety.mjs";
import { work } from "./works.mjs";

const path = "drizzle/migrations/";
const files = (await readdir(path))
  .filter((x) => x.endsWith(".sql") && isInfraMigration(x))
  .sort();
const numbers = files.map((x) => Number(x.slice(0, 4)));
assert.deepEqual(
  numbers.slice(0, 14),
  [61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74],
);
const verify = await readFile(checkpoint, "utf8");
const denied = { code: "42501" };

async function reviewCatalog(db) {
  await db.begin("read only", (t) => t.unsafe(verify));
  const [catalog] = await db`select
    (select count(*)::int from pg_class where relkind='r' and relnamespace='infra'::regnamespace and relrowsecurity) as tables,
    (select count(*)::int from pg_constraint where connamespace='infra'::regnamespace and contype='f' and cardinality(conkey)>1) as scoped_keys,
    (select count(*)::int from pg_proc where pronamespace='infra'::regnamespace) as routines,
    (select count(*)::int from pg_proc where pronamespace='public'::regnamespace and proname ~ '^infra_') as rpc`;
  assert.equal(catalog.rpc, 4);
  console.log("D06 PASS 0070 read only", JSON.stringify(catalog));
  // Deliberately broken states exist only inside failed transactions.
  const divergences = [
    [
      "update infra.plan_segments set end_z=end_z+.001 where code='a0-21420' and ordinal=1",
      /Catálogo geométrico/,
    ],
    [
      "update infra.plan_elements set z=z+.001 where code='pole-ref-129'",
      /Catálogo geométrico/,
    ],
    ["alter table infra.requests disable row level security", /RLS privada/],
    [
      "grant select (email) on infra.contacts to authenticated",
      /Acesso direto/,
    ],
    ["grant usage on sequence infra.protocol_seq to anon", /Acesso direto/],
    ["grant execute on function infra.session_ok() to anon", /Execução direta/],
    [
      "grant execute on function public.infra_context(uuid) to anon",
      /Assinatura ou autorização/,
    ],
    [
      "alter function public.infra_read(uuid,text,jsonb) set search_path=public",
      /Assinatura ou autorização/,
    ],
    [
      "alter index infra.infra_visit_single rename to fixture_unavailable",
      /Índice de unicidade/,
    ],
    [
      "alter table public.commission_people rename column display_name to fixture_unavailable",
      /Contrato externo/,
    ],
    [
      "alter table infra.requests add constraint fixture_unchecked check (true) not valid",
      /restrições de integridade/,
    ],
  ];
  for (const [ddl, expected] of divergences) {
    await assert.rejects(
      db.begin(async (t) => {
        await t.unsafe(ddl);
        await t.unsafe(verify);
      }),
      expected,
    );
  }
  await db.begin("read only", (t) => t.unsafe(verify));
  console.log(
    "D06 PASS",
    divergences.length,
    "catalog failures detected, rolled back and checked again",
  );
}

async function driverInstall(db, programs) {
  const { entries } = JSON.parse(
    await readFile(path + "meta/_journal.json", "utf8"),
  );
  const listed = entries.filter((x) => numbers.includes(x.idx));
  const hashes = programs.map((x) =>
    createHash("sha256").update(x).digest("hex"),
  );
  let pending;
  if (listed.length) {
    assert.deepEqual(
      listed.map((x) => x.tag + ".sql"),
      files,
      "The Drizzle journal must include the whole operation",
    );
    const all = readMigrationFiles({ migrationsFolder: path });
    pending = listed.map((entry) => all[entries.indexOf(entry)]);
    assert.deepEqual(
      pending.map((x) => x.hash),
      hashes,
    );
    for (const m of listed)
      assert(
        m.when > entries.find((x) => x.idx === m.idx - 1).when,
        "Drizzle ordering",
      );
  } else {
    // Worktree development only, before the parent has sealed the journal.
    console.log(
      "D06 PREVIEW journal stops at 0060. Testing the ten in-memory SQL programs only.",
    );
    pending = programs.map((sql, i) => ({
      sql: sql.split("--> statement-breakpoint"),
      folderMillis: numbers[i],
      hash: hashes[i],
      bps: true,
    }));
  }
  const client = drizzle(db);
  const apply = () =>
    client.dialect.migrate(pending, client.session, {
      migrationsSchema: "fixture_ledger",
    });
  // An unexpected public function must cause the last check to abort the
  // entire pending transaction. The old gateway is renamed only in this DB.
  await db`create function public.infra_fixture_collision() returns text language sql as $$select 'test'::text$$`;
  await assert.rejects(apply(), (e) =>
    /conjunto de funções públicas/.test(e.cause?.message ?? e.message),
  );
  const ledger = async () =>
    db`select hash,created_at from fixture_ledger.__drizzle_migrations order by id`;
  assert.equal((await ledger()).length, 0);
  assert.equal((await db`select to_regnamespace('infra') ns`)[0].ns, null);
  await db`alter function public.infra_fixture_collision() rename to fixture_collision`;
  await apply();
  await apply();
  const applied = await ledger();
  assert.deepEqual(
    applied.map((x) => x.hash),
    hashes,
  );
  assert.deepEqual(
    applied.map((x) => Number(x.created_at)),
    pending.map((x) => x.folderMillis),
  );
  console.log(
    "D06 PASS Drizzle postgres-js checkpoint rollback, retry and no double execution,",
    applied.length,
    "records,",
    listed.length ? "repository journal" : "preview",
  );
}

async function checkPrivatePlan(db, admin) {
  const [before] = await db`select infra.plan_2026_4_ready() as ready`;
  assert.equal(before.ready, false);
  await assert.rejects(
    admin.read("networks", { source: "plan" }),
    /Planta de redes indisponível/,
  );
  for (const user of [null, 1]) {
    await assert.rejects(
      asActor(
        db,
        user,
        (t) => t`select infra.install_plan_2026_4('unauthorized')`,
      ),
      denied,
    );
    await assert.rejects(
      asActor(db, user, (t) => t`select * from infra.plan_elements`),
      denied,
    );
  }
  await assert.rejects(
    db`select infra.install_plan_2026_4('different')`,
    /Pacote de geometria divergente/,
  );
  const results = await Promise.all([
    installPrivatePlan(db),
    installPrivatePlan(db),
  ]);
  assert.deepEqual(results.sort(), ["preserved", "registered"]);
  await assert.rejects(
    db`select infra.install_plan_2026_4('different')`,
    /Pacote de geometria divergente/,
  );
  const [record] = await db`select infra.plan_2026_4_ready() as ready,
    (select count(*)::int from infra.audit_events where operation='plan_2026_4') as imports,
    (select count(*)::int from infra.plan_elements) as objects,
    (select count(*)::int from infra.plan_segments) as segments`;
  assert.deepEqual(
    { ...record },
    { ready: true, imports: 1, objects: 1174, segments: 603 },
  );
  console.log(
    "D06 PASS private plan import, two simultaneous attempts, one audit, no anonymous or authenticated writes",
    JSON.stringify(record),
  );
}

async function cleanInstall() {
  const db = await fresh({ until: 60 });
  try {
    const fixed = await unchanged(db);
    const programs = await Promise.all(
      files.map((x) => readFile(path + x, "utf8")),
    );
    const install = async (t) => {
      for (const sql of programs) await t.unsafe(sql);
    };
    // Roll back the entire chain, including 0070, then install the exact same SQL.
    await assert.rejects(
      db.begin(async (t) => {
        await install(t);
        throw Error("fixture rollback after checkpoint");
      }),
      /fixture rollback after checkpoint/,
    );
    const [rolled] = await db`select to_regnamespace('infra') as ns,
   to_regprocedure('public.infra_context(uuid)') as rpc`;
    assert.equal(rolled.ns, null);
    assert.equal(rolled.rpc, null);
    await fixed();
    // Drizzle configures its own postgres.js JSON encoders. Keep those
    // isolated from the raw integration client used for RPC calls.
    const [{ database }] = await db`select current_database() as database`;
    const driver = postgres({ ...options, database });
    try {
      await driverInstall(driver, programs);
    } finally {
      await driver.end();
    }
    const [ctx] =
      await db`select id,edition,intake,enabled from infra.contexts`;
    assert.equal(ctx.edition, 2028);
    assert.equal(ctx.intake, false);
    const admin = actor(db, 1, ctx.id),
      guest = actor(db, null, ctx.id);
    assert.deepEqual(await guest.public("info", null), { open: false });
    await assert.rejects(
      guest.public("open", secret(), { ...contact, location_hint: "TESTE-1" }),
      /fechada/,
    );
    const summary = (await admin.read("summary")).data;
    assert.equal(summary.received, 0);
    assert.equal(summary.portfolio.total, 0);
    assert.equal(summary.portfolio.progress, null);
    await checkPrivatePlan(db, admin);
    await reviewCatalog(db);
    await fixed();
    console.log(
      "D06 PASS clean infra install, full DDL rollback, reinstall and public intake closed",
    );
  } finally {
    await db.end();
  }
}

async function digests(db, subset) {
  const rows =
    await db`select tablename from pg_tables where schemaname='infra' order by 1`;
  const tables = rows
    .map((x) => x.tablename)
    .filter((x) => !subset || subset.includes(x));
  const result = {};
  for (const table of tables) {
    const [row] =
      await db`select count(*)::int n,md5(string_agg(x,'|' order by x)) as hash
    from (select jsonb_strip_nulls(to_jsonb(v))::text x from infra.${db(table)} v) s`;
    result[table] = [row.n, row.hash];
  }
  return result;
}

async function seedPreviousRelease(db) {
  const key = randomUUID();
  const data = { ...contact, location_hint: "TESTE-1" };
  return db.begin(async (t) => {
    await t`select set_config('request.jwt.claim.sub',fake(1)::text,true)`;
    const [{ id: c }] = await t`select id from infra.contexts`;
    // 0063 has the domain procedures but no public gateways yet.
    await t`select infra.schedule(${c},'location',jsonb_build_object('lot_id',fake(501),'sector','Pavilhões'))`;
    await t`select infra.start_command(${c},auth.uid()::text,'open',${key},${t.json(data)})`;
    const [ticket] =
      await t`select infra.open_request(${c},${t.json(data)}) as value`;
    await t`select infra.finish_command(${c},auth.uid()::text,'open',${key},${t.json(ticket.value)})`;
    const [project] =
      await t`select infra.work_command(${c},'work',${t.json(work)}) as value`;
    const [file] =
      await t`select infra.upload(${c},${t.json({ ...image, kind: "photo", caption: "Registro anterior à atualização" })}) as id`;
    await t`update infra.files set confirmed_at=now(), request_id=${ticket.value.id} where context_id=${c} and id=${file.id}`;
    return { c, key, data, ticket: ticket.value, project: project.value, file };
  });
}

async function changeAvailability(db, c, actorId, enable, reason) {
  const key = randomUUID();
  return db.begin(async (t) => {
    const [context] =
      await t`select enabled,intake,revision from infra.contexts where id=${c} for update`;
    assert.equal(context.enabled, !enable);
    const [next] =
      await t`update infra.contexts set enabled=${enable},intake=${enable},revision=revision+1,
    updated_at=clock_timestamp(),updated_by=${actorId} where id=${c} and revision=${context.revision}
    returning revision`;
    assert.ok(next);
    await t`insert into infra.audit_events(context_id,actor,operation,command_id,resource,reason)
      values(${c},${actorId},${enable ? "resume_context" : "suspend_context"},${key},${c},${reason})`;
    return key;
  });
}

async function emergencyReturn(db, previous) {
  const { c, key, data, ticket, file, project } = previous;
  const admin = actor(db, 1, c),
    guest = actor(db, null, c);
  const next = secret(),
    session = secret();
  const version = Number(
    (await db`select revision from infra.contexts where id=${c}`)[0].revision,
  );
  await admin.cmd("settings", { version, intake: true });
  const active = await guest.public("open", next, {
    ...contact,
    location_hint: "TESTE-2",
  });
  await guest.public("exchange", next, { fingerprint: hash(session) });
  const status = await guest.public("status", session);
  assert.equal(status.receipt, active.receipt);
  const row = await admin.read("request", { id: ticket.id });
  const before = await digests(db);
  const { audit_events: audit, contexts, ...unchangedTables } = before;
  const suspended = await changeAvailability(
    db,
    c,
    uuid(1),
    false,
    "Ensaio isolado de interrupção",
  );
  assert.equal((await admin.call("infra_context", [uuid(102)])).length, 0);
  await assert.rejects(admin.read("request", { id: ticket.id }), denied);
  await assert.rejects(admin.cmd("open", data, key), denied);
  await assert.rejects(guest.public("status", session), /indisponível/);
  await assert.rejects(guest.public("open", secret(), { ...data }), /fechada/);
  assert.deepEqual(await guest.public("info", null), { open: false });
  const restored = await changeAvailability(
    db,
    c,
    uuid(1),
    true,
    "Validação do retorno autorizado",
  );
  const [{ database }] = await db`select current_database() as database`;
  assert.match(database, /^infra_test_[0-9a-f]{32}$/);
  const other = postgres({ ...options, database });
  try {
    const after = actor(other, 1, c),
      external = actor(other, null, c);
    assert.deepEqual(await external.public("status", session), status);
    assert.deepEqual(
      (await after.read("request", { id: ticket.id })).data,
      row.data,
    );
    assert.equal(
      (await after.read("file", file)).data.bytes.replaceAll("\n", ""),
      image.bytes,
    );
    assert.equal(
      (await after.read("work", { id: project.id })).data.sections[0].planned,
      1000,
    );
    assert.deepEqual(await after.cmd("open", data, key), ticket);
    const {
      audit_events: history,
      contexts: scopes,
      ...all
    } = await digests(other);
    assert.equal(scopes[0], contexts[0]);
    assert.equal(history[0], audit[0] + 2);
    assert.deepEqual(all, unchangedTables);
    const actions = await other`select operation from infra.audit_events
   where command_id in (${suspended},${restored}) and actor=fake(1) and context_id=${c} order by id`;
    assert.deepEqual(
      actions.map((x) => x.operation),
      ["suspend_context", "resume_context"],
    );
    console.log(
      "D06 PASS private/public access suspended and restored,",
      Object.keys(all).length,
      "unchanged tables, two audit events, independent connection",
    );
  } finally {
    await other.end();
  }
}

async function upgrade() {
  const db = await fresh({ until: 60 });
  try {
    await previousSchema(db);
    const fixed = await unchanged(db);
    for (const file of files.slice(0, 3)) await migrate(db, file);
    const previous = await seedPreviousRelease(db);
    const before = await digests(db);
    assert.ok(
      before.contacts[0] === 1 &&
        before.request_events[0] === 1 &&
        before.outbox[0] === 1 &&
        before.audit_events[0] === 1,
    );
    assert.ok(
      before.works[0] === 1 &&
        before.paint_sections[0] === 1 &&
        before.blobs[0] === 1 &&
        before.files[0] === 1,
    );
    for (const file of files.slice(3)) {
      // Verify that an interrupted step does not lose an existing operation.
      if (Number(file.slice(0, 4)) !== 70) {
        await migrate(db, file, true);
        assert.deepEqual(await digests(db, Object.keys(before)), before);
      }
      await migrate(db, file);
    }
    assert.deepEqual(await digests(db, Object.keys(before)), before);
    await db.begin("read only", (t) => t.unsafe(verify));
    await fixed();
    console.log(
      "D06 PASS residual data unchanged in all",
      Object.keys(before).length,
      "pre-0064 tables through interrupted migrations and retries",
    );
    const { c, ticket, key, data, file, project } = previous;
    const admin = actor(db, 1, c);
    assert.deepEqual(await admin.cmd("open", data, key), ticket);
    assert.equal(
      (await admin.read("request", { id: ticket.id })).data.protocol,
      ticket.protocol,
    );
    assert.equal(
      (await admin.read("work", { id: project.id })).data.sections[0].planned,
      1000,
    );
    assert.equal(
      (await admin.read("file", file)).data.bytes.replaceAll("\n", ""),
      image.bytes,
    );
    await assert.rejects(
      asActor(db, 1, (t) => t`select public.infra_read(${c},'files')`, true),
      denied,
    );
    await assert.rejects(actor(db, 3, c).read("park"), denied);
    await admin.cmd("grant", {
      actor: uuid(1),
      task: "technical",
      active: true,
      reason: "Revisão de contrato em ensaio",
    });
    const scene = (await admin.read("park")).data;
    assert.equal(scene.version, 6);
    const rows = [];
    do {
      const { data: page } = await admin.read("food", {
        offset: rows.length,
        limit: 11,
      });
      rows.push(...page.rows);
      if (rows.length >= page.total || !page.rows.length) break;
    } while (true);
    const original = await db`select id from gastro_private.points order by id`;
    assert.deepEqual(
      rows.map((x) => x.id).sort(),
      original.map((x) => x.id),
    );
    assert.ok(
      rows.every((x) => x.anchor === "structure" && x.anchor_id === uuid(821)),
    );
    const point = async (n) =>
      (await admin.read("point", { lot_id: uuid(500 + n) })).data;
    const cession = await point(1),
      sale = await point(2),
      conflict = await point(3);
    assert.equal(cession.operator_id, uuid(801));
    assert.equal(sale.operator_id, uuid(802));
    assert.equal(conflict.conflict, true);
    assert.doesNotMatch(
      JSON.stringify({ scene, rows, cession, sale, conflict }),
      /price|beneficiary|Confidencial|54321\.12|67891\.23|order_id|item_total/i,
    );
    console.log(
      "E01 D06 PASS",
      rows.length,
      "source IDs, shared anchor, cession, sale and conflict verified without contact or financial leaks",
    );
    await emergencyReturn(db, previous);
    await fixed();
  } finally {
    await db.end();
  }
}

if (import.meta.url === "file://" + process.argv[1]) {
  await cleanInstall();
  await upgrade();
}
