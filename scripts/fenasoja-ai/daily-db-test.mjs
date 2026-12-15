import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  copyFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { startDb, readSql, migration } from "./local-db.mjs";
import { seed, who, org, other, id } from "./seed.mjs";
import { sha } from "./migration.mjs";
import { outputs, tag, version } from "./daily-migration.mjs";

// Run the real Drizzle runner over a disposable database, including the previous
// two releases. No imported production history, fake claims only in this cluster.
const { db, cleanup } = await startDb({ installAssistant: false });
const temp = mkdtempSync(join(tmpdir(), "fena-daily-"));
const execute = async (sql) => {
  const conn = await db.reserve();
  try {
    await conn.unsafe(sql).simple();
  } finally {
    conn.release();
  }
};
try {
  const root = "drizzle/migrations/";
  const journal = JSON.parse(readSql(root + "meta/_journal.json"));
  const entries = journal.entries.slice(48, 52);
  assert.equal(entries[2].tag, tag);
  assert.equal(entries[3].tag, "0051_fenasoja_ai_daily_install");
  assert.ok(entries[3].when > entries[2].when);
  assert.ok(entries[2].when > entries[1].when);
  const snapshot = (idx) =>
    JSON.parse(readSql(root + "meta/00" + idx + "_snapshot.json"));
  assert.equal(snapshot(50).prevId, snapshot(49).id);
  assert.equal(snapshot(51).prevId, snapshot(50).id);
  for (const [path, value] of outputs) assert.equal(readSql(path), value);
  mkdirSync(join(temp, "meta"));
  writeFileSync(
    join(temp, "meta/_journal.json"),
    JSON.stringify({ ...journal, entries }),
  );
  for (const entry of entries)
    copyFileSync(root + entry.tag + ".sql", join(temp, entry.tag + ".sql"));
  await execute(`CREATE SCHEMA supabase_migrations;
    CREATE TABLE supabase_migrations.schema_migrations(version text primary key,name text,statements text[]);`);
  await execute(readSql("scripts/fenasoja-ai/daily-sources-fixture.sql"));
  const apply = () => migrate(drizzle(db), { migrationsFolder: temp });
  await apply();
  await apply();
  const missing = await db.unsafe(
    readSql("scripts/fenasoja-ai/daily-db-preflight.sql"),
  );
  assert.deepEqual([...missing], []);
  const release = readSql(root + tag + ".sql");
  await execute(release);
  const ledger =
    await db`SELECT hash,created_at::text FROM drizzle.__drizzle_migrations ORDER BY created_at`;
  assert.deepEqual(
    [...ledger],
    entries.map((entry) => ({
      hash: sha(readSql(root + entry.tag + ".sql")),
      created_at: String(entry.when),
    })),
  );
  const history =
    await db`SELECT version,statements FROM supabase_migrations.schema_migrations ORDER BY version`;
  assert.deepEqual(
    [...history].map((row) => row.version),
    ["20261213063000", version],
  );
  for (const row of history)
    assert.deepEqual(row.statements, [migration(row.version)]);
  const tables = await db`SELECT relname,relrowsecurity,
    has_table_privilege('anon',oid,'select,insert,update,delete') exposed,
    has_table_privilege('authenticated',oid,'select,insert,update,delete') allowed
    FROM pg_class WHERE relnamespace='fenasoja_ai_private'::regnamespace
    AND relkind='r' AND starts_with(relname,'daily_')`;
  assert.equal(tables.length, 3);
  assert.ok(tables.every((r) => r.relrowsecurity && !r.exposed && !r.allowed));
  const permissions = () => db`SELECT proname,prosecdef,
    'search_path=""'=ANY(proconfig) fixed,
    has_function_privilege('anon',oid,'execute') exposed,
    has_function_privilege('authenticated',oid,'execute') allowed FROM pg_proc
    WHERE (pronamespace='public'::regnamespace AND starts_with(proname,'fenasoja_ai_daily'))
      OR (pronamespace='fenasoja_ai_private'::regnamespace AND proname='daily_transition')
    ORDER BY proname`;
  const routines = await permissions();
  assert.equal(routines.length, 6);
  assert.ok(routines.every((r) => r.fixed && !r.exposed && r.allowed));
  assert.deepEqual(
    routines.filter((r) => r.prosecdef).map((r) => r.proname),
    ["daily_transition", "fenasoja_ai_daily_sales"],
  );
  await seed(db);
  const user = id(1);
  const session = id(900);
  const call = (
    mode,
    {
      actor = user,
      sid = session,
      organization = org,
      attempt = null,
      lease = null,
      theme = "agenda",
      variant = 0,
    } = {},
  ) =>
    who(
      db,
      actor,
      async (tx) =>
        (
          await tx`SELECT public.fenasoja_ai_daily(${organization},${mode},${attempt},${lease},${theme},${variant}) value`
        )[0].value,
      sid,
    );
  const won = { ok: true };
  const lost = { ok: false };
  const denied = { code: "42501" };
  const invalid = { code: "22023" };
  await assert.rejects(
    who(db, user, (tx) => tx`SELECT * FROM fenasoja_ai_private.daily_bindings`),
    denied,
  );
  await assert.rejects(
    who(db, user, (tx) => tx`DELETE FROM fenasoja_ai_private.daily_debut`),
    denied,
  );
  await assert.rejects(call("manual", { organization: other }), denied);
  await assert.rejects(call("manual", { sid: null }), denied);
  await assert.rejects(call("reserve"), invalid);
  await assert.rejects(call("reset"), invalid);
  await db`INSERT INTO org_members(org_id,user_id,nome_exibicao) VALUES (${other},${user},'Outro vínculo')`;
  await db`UPDATE org_members SET nome_exibicao='Exemplo de homônimo' WHERE user_id IN (${user},${id(2)})`;
  await db`INSERT INTO fenasoja_ai_private.daily_bindings(actor,org,persona) VALUES (${user},${org},'fernanda')`;
  await assert.rejects(
    db`INSERT INTO fenasoja_ai_private.daily_bindings(actor,org,persona)
    VALUES (${id(2)},${org},'fernanda')`,
    { code: "23505" },
  );
  const manual = await who(
    db,
    user,
    async (tx) =>
      (await tx`SELECT public.fenasoja_ai_daily(${org},'manual') value`)[0]
        .value,
  );
  assert.equal(manual.first, false);
  assert.equal(manual.external, false);
  assert.equal(manual.lease, null);
  assert.equal(manual.persona, "fernanda");
  assert.equal((await call("manual", { actor: id(2) })).persona, null);
  assert.equal((await call("manual", { organization: other })).persona, null);
  assert.equal((await call("manual", { organization: null })).persona, null);
  assert.equal(
    (await db`SELECT 1 FROM fenasoja_ai_private.daily_deliveries`).length,
    0,
  );

  // Twelve attempts, including a second organization and concurrent logins.
  const attempts = Array.from({ length: 12 }, (_, i) => ({
    attempt: randomUUID(),
    sid: id(900 + Math.floor(i / 2)),
    organization: i % 3 ? org : other,
  }));
  const results = await Promise.all(attempts.map((a) => call("reserve", a)));
  assert.equal(results.filter((r) => r.ok).length, 1);
  const index = results.findIndex((r) => r.ok);
  const reserved = results[index];
  const mine = { ...attempts[index], lease: reserved.lease };
  assert.equal(reserved.first, true);
  assert.equal(
    reserved.date,
    (
      await db`SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date::text today`
    )[0].today,
  );
  assert.deepEqual(await call("reserve", mine), reserved);
  assert.deepEqual(await call("consume", { ...mine, sid: id(999) }), lost);
  assert.deepEqual(
    await call("consume", { ...mine, lease: randomUUID() }),
    lost,
  );
  assert.deepEqual(
    await call("consume", { ...mine, attempt: randomUUID() }),
    lost,
  );
  assert.deepEqual(
    await call("consume", {
      ...mine,
      organization: mine.organization === org ? other : org,
    }),
    lost,
  );
  assert.deepEqual(
    await call("consume", { ...mine, organization: org, actor: id(2) }),
    lost,
  );
  assert.deepEqual(await call("presented", mine), lost);
  assert.deepEqual(await call("check", mine), lost);
  await assert.rejects(
    call("consume", { ...mine, theme: "customer-data" }),
    invalid,
  );
  await assert.rejects(call("consume", { ...mine, variant: 16 }), invalid);
  const receipts = await Promise.all(
    Array.from({ length: 8 }, () => call("consume", mine)),
  );
  assert.equal(receipts.filter((r) => r.ok).length, 1);
  assert.deepEqual(await call("reserve", mine), lost);
  assert.deepEqual(await call("abandon", mine), lost);
  assert.deepEqual(await call("check", mine), reserved);
  assert.equal(
    (await db`SELECT 1 FROM fenasoja_ai_private.daily_debut`).length,
    0,
  );
  const record = async () =>
    (
      await db`SELECT presented_at,authorized_at,audio_at,interrupted_at
    FROM fenasoja_ai_private.daily_deliveries WHERE actor=${user}`
    )[0];
  assert.equal((await record()).presented_at, null);
  for (const phase of ["presented", "audio", "interrupted"]) {
    assert.deepEqual(await call(phase, mine), won);
    const once = await record();
    assert.deepEqual(await call(phase, mine), won);
    assert.deepEqual(await record(), once);
  }
  assert.ok(Object.values(await record()).every(Boolean));
  assert.deepEqual(await call("check", mine), reserved);
  assert.deepEqual(
    await call("reserve", { attempt: randomUUID(), sid: id(998) }),
    lost,
  );
  assert.deepEqual(
    await call("reserve", { attempt: randomUUID(), organization: null }),
    lost,
  );

  // Give the isolated test database a deterministic clock. There is no production
  // date argument, setting, or authorization path for this override.
  await db`UPDATE fenasoja_ai_private.daily_debut SET first_day='2027-12-01'`;
  await db`UPDATE fenasoja_ai_private.daily_deliveries SET civil_day='2027-12-01'`;
  const [{ definition }] =
    await db`SELECT pg_get_functiondef(oid) definition FROM pg_proc
    WHERE proname='daily_transition' AND pronamespace='fenasoja_ai_private'::regnamespace`;
  await execute(`CREATE TABLE public.qa_clock(at_time timestamptz);
    INSERT INTO public.qa_clock VALUES ('2028-02-29 23:59:50-03');
    ${definition.replaceAll("clock_timestamp()", "(SELECT at_time FROM public.qa_clock)")}`);
  const advance = (when) => db`UPDATE public.qa_clock SET at_time=${when}`;
  const start = async (actor = user, organization = org) => {
    const attempt = randomUUID();
    const data = await call("reserve", { actor, organization, attempt });
    assert.equal(data.ok, true);
    return { data, ref: { actor, organization, attempt, lease: data.lease } };
  };
  const feb = await start();
  assert.equal(feb.data.date, "2028-02-29");
  const tokyo = await who(db, user, async (tx) => {
    await tx`SET LOCAL TIME ZONE 'Asia/Tokyo'`;
    return (await tx`SELECT public.fenasoja_ai_daily(${org},'manual') data`)[0]
      .data;
  });
  assert.equal(tokyo.date, feb.data.date);
  assert.equal(feb.data.first, false); // Durable marker survives cleanup.
  assert.deepEqual(feb.data.recent, []);
  assert.equal(
    (await db`SELECT 1 FROM fenasoja_ai_private.daily_deliveries`).length,
    1,
  );
  assert.deepEqual(await call("consume", feb.ref), won);
  assert.deepEqual(await call("presented", feb.ref), won);
  const ambiguous = await start(id(2));
  assert.deepEqual(await call("consume", ambiguous.ref), won);
  assert.deepEqual(
    await call("reserve", { actor: id(2), attempt: randomUUID() }),
    lost,
  );
  const stale = await start(id(3));
  await advance("2028-03-01 00:00:01-03");
  assert.deepEqual(await call("reserve", stale.ref), lost);
  assert.deepEqual(await call("consume", stale.ref), lost);
  assert.equal((await start(id(3))).data.first, true);
  assert.equal((await start(id(2))).data.first, true); // Authorized, never painted.
  const march = await start();
  assert.equal(march.data.date, "2028-03-01");
  assert.equal(march.data.first, false);
  assert.deepEqual(march.data.recent, [{ theme: "agenda", variant: 0 }]);
  assert.equal(
    Date.parse(march.data.lastPresented),
    Date.parse("2028-02-29T23:59:50-03:00"),
  );
  assert.deepEqual((await call("manual", { organization: other })).recent, []);
  await advance("2028-03-01 00:01:00-03");
  assert.deepEqual(await call("consume", march.ref), lost);
  assert.deepEqual(await call("reserve", march.ref), lost);
  const takeover = await start();
  assert.deepEqual(await call("abandon", march.ref), lost);
  assert.deepEqual(await call("consume", march.ref), lost);
  assert.deepEqual(await call("abandon", takeover.ref), won);
  assert.deepEqual(await call("reserve", march.ref), lost);
  const renewed = await call("reserve", { attempt: march.ref.attempt });
  assert.ok(renewed.ok && renewed.lease !== march.ref.lease);
  assert.deepEqual(await call("consume", march.ref), lost);
  assert.deepEqual(
    await call("consume", { ...march.ref, lease: renewed.lease }),
    won,
  );
  assert.deepEqual(
    await call("presented", { ...march.ref, lease: renewed.lease }),
    won,
  );

  for (let day = 2; day <= 9; day++) {
    await advance("2028-03-0" + day + " 11:59:00-03");
    const { data, ref } = await start();
    assert.equal(data.first, false);
    assert.equal(data.recent.length, Math.min(day, 7));
    assert.deepEqual(
      await call("consume", { ...ref, variant: day, theme: "change" }),
      won,
    );
    assert.deepEqual(await call("presented", ref), won);
  }
  assert.deepEqual(
    (await call("manual")).recent.map((v) => v.variant),
    [8, 7, 6, 5, 4, 3, 2],
  );
  await advance("2028-03-10 11:59:00-03");
  const pending = await start();
  await db`UPDATE fenasoja_ai_private.daily_bindings SET external=true WHERE actor=${user}`;
  assert.deepEqual(await call("consume", pending.ref), lost);
  await advance("2028-03-10 12:00:00-03");
  const changed = await start();
  assert.equal(changed.data.external, true);
  await db`INSERT INTO user_capabilities VALUES (${org},${user},'map.analytics.view')`;
  assert.deepEqual(await call("consume", changed.ref), lost);
  await advance("2028-03-10 12:01:00-03");
  const approved = await start();
  assert.deepEqual(await call("consume", approved.ref), won);
  await db`DELETE FROM fenasoja_ai_private.daily_bindings WHERE actor=${user}`;
  assert.deepEqual(await call("check", approved.ref), lost);
  await db`UPDATE org_members SET is_active=false WHERE user_id=${user} AND org_id=${org}`;
  await assert.rejects(call("manual"), denied);
  await assert.rejects(call("check", approved.ref), denied);
  await db`UPDATE org_members SET is_active=true WHERE user_id=${user} AND org_id=${org}`;

  // Rollback denies daily RPCs without disabling the manual assistant or erasing
  // receipts. A diverging ledger must fail instead of loading another SQL body.
  await execute(readSql("docs/fenasoja-ai/daily-rollback.sql"));
  assert.ok((await permissions()).every((r) => !r.allowed && !r.exposed));
  await assert.rejects(call("manual"), denied);
  assert.ok(
    (await who(db, user, (tx) => tx`SELECT fenasoja_ai_scope(${org}) scope`))[0]
      .scope.agenda,
  );
  await execute(readSql("docs/fenasoja-ai/daily-restore.sql"));
  assert.deepEqual(await permissions(), routines);
  assert.deepEqual(await call("reserve", { attempt: randomUUID() }), lost);
  await db`UPDATE supabase_migrations.schema_migrations SET statements=array['divergent'] WHERE version=${version}`;
  await assert.rejects(execute(release), /DAILY_MIGRATION_CONFLICT/);
  await db`UPDATE drizzle.__drizzle_migrations SET hash='divergent' WHERE created_at=${entries[1].when}`;
  await assert.rejects(execute(release), /0049_REQUIRED/);
  await execute(`CREATE OR REPLACE FUNCTION public.fenasoja_session_status()
    RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{"remaining_ms":0}'::jsonb $$;`);
  await assert.rejects(call("manual"), { code: "PT401" });
  await assert.rejects(
    call("reserve", { attempt: randomUUID(), organization: null }),
    { code: "PT401" },
  );
  console.log(
    "OK • 0048 → 0051, dois históricos, 12 reservas, 8 consumos, RLS, troca de data, revogação, retenção e reversão.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
  await cleanup();
}
