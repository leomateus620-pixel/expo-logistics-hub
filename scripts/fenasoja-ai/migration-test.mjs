import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { mkdirSync, mkdtempSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { outputs, sha } from './migration.mjs';
import { startDb, readSql, migration } from './local-db.mjs';
import { seed, who, org, id } from './seed.mjs';
const { db, cleanup } = await startDb({ installAssistant: false });
const temp = mkdtempSync(join(tmpdir(), 'fenasoja-local-'));
try {
  const folder = 'drizzle/migrations/';
  const journal = JSON.parse(readSql(folder + 'meta/_journal.json'));
  const entry = journal.entries.find((e) => e.tag === '0048_fenasoja_ai');
  assert.ok(entry?.when > journal.entries[47].when);
  mkdirSync(join(temp, 'meta'));
  writeFileSync(join(temp, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: [entry] }));
  const path = folder + entry.tag + '.sql';
  copyFileSync(path, join(temp, entry.tag + '.sql'));
  for (const [file, content] of outputs) assert.equal(readSql(file), content);
  await db
    .unsafe(
      'create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key,name text,statements text[])',
    )
    .simple();
  const apply = () => migrate(drizzle(db), { migrationsFolder: temp });
  await apply();
  await apply();
  await db.unsafe(readSql(path)).simple();
  const history = await db`select version,name,statements from supabase_migrations.schema_migrations`;
  assert.equal(history.length, 1);
  assert.equal(history[0].version, '20261213063000');
  assert.equal(history[0].name, 'fenasoja_ai');
  assert.equal(history[0].statements[0], migration('20261213063000'));
  const applied = await db`select hash,created_at::text from drizzle.__drizzle_migrations`;
  assert.equal(applied.length, 1);
  assert.equal(applied[0].hash, sha(readSql(path)));
  assert.equal(applied[0].created_at, String(entry.when));
  const rls = await db`select relname,relrowsecurity,has_table_privilege('anon',oid,'select') exposed
   from pg_class where relnamespace='fenasoja_ai_private'::regnamespace and relkind='r'`;
  assert.equal(rls.length, 2);
  assert.ok(rls.every((v) => v.relrowsecurity && !v.exposed));
  const permissions = () => db`select proname,has_function_privilege('anon',oid,'execute') exposed,
 has_function_privilege('authenticated',oid,'execute') allowed from pg_proc
 where pronamespace='public'::regnamespace and starts_with(proname,'fenasoja_ai_') order by proname`;
  const funcs = await permissions();
  assert.equal(funcs.length, 14);
  assert.ok(funcs.every((v) => !v.exposed && v.allowed));
  await seed(db);
  const can = () =>
    who(db, id(1), async (tx) => (await tx`select fenasoja_ai_scope(${org}) sc`)[0].sc.agenda);
  assert.equal(await can(), true);
  const saved = await who(
    db,
    id(1),
    async (tx) =>
      (
        await tx`select cronograma_save_event(jsonb_build_object('request_id',gen_random_uuid(),'source_key','no-delete','org_id',${org}::uuid,'title','Evento de QA','start_date',current_date,'has_exact_date',true,'category','Reunião','event_type','reuniao','source_year',2026,'status','planejado','priority','media','location','CASA FENASOJA'),null) item`
      )[0].item,
  );
  assert.ok(saved.id);
  const executeFile = async (file) => {
    const conn = await db.reserve();
    try {
      await conn.unsafe(readSql(file)).simple();
    } finally {
      conn.release();
    }
  };
  await executeFile('docs/fenasoja-ai/rollback.sql');
  assert.ok((await permissions()).every((v) => !v.exposed && !v.allowed));
  await assert.rejects(can(), { code: '42501' });
  assert.equal((await db`select count(*)::int n from cronograma_eventos where id=${saved.id}`)[0].n, 1);
  await executeFile('docs/fenasoja-ai/restore.sql');
  assert.equal(await can(), true);
  assert.deepEqual(await permissions(), funcs);
  await db`update supabase_migrations.schema_migrations set statements=array['divergente'] where version='20261213063000'`;
  await assert.rejects(db.unsafe(readSql(path)).simple(), /MIGRATION_CONFLICT/);
  console.log(
    'OK • Drizzle e Supabase, repetição, divergência, 14 RPCs, RLS, reversão sem perda e reativação.',
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
  await cleanup();
}
