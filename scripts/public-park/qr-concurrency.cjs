const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { Client } = require('pg');

const bin = process.env.PG_TEST_BIN;
const root = mkdtempSync('/tmp/fenasoja-qr-db-');
const data = join(root, 'db');
const config = { host: root, user: 'postgres', database: 'postgres', port: 55493 };
const run = (tool, args) => execFileSync(bin ? join(bin, tool) : tool, args, { stdio: 'pipe' });
const uuid = '3047bde2-5b9c-49b4-b128-791205567b8e';
const first = (result) => result.rows[0].value;
async function main() {
  run('initdb', ['-D', data, '--username=postgres', '--auth=trust', '--no-locale']);
  run('pg_ctl', ['-D', data, '-l', join(root, 'postgres.log'), '-w', 'start',
    '-o', "-c listen_addresses='' -k " + root + ' -p ' + config.port]);
  const admin = new Client(config);
  const operators = Array.from({ length: 8 }, () => new Client(config));
  try {
    await admin.connect();
    await admin.query(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE SCHEMA app_private;
      CREATE TABLE public.map_projects(id uuid PRIMARY KEY, org_id uuid);
      CREATE TABLE app_private.park_publication (singleton bool PRIMARY KEY,project_id uuid,active bool);
      CREATE VIEW app_private.park_active_scopes AS SELECT 1 scope FROM app_private.park_publication WHERE active;
      CREATE FUNCTION public.public_map_require_manager(uuid) RETURNS void LANGUAGE plpgsql AS $$
      BEGIN
        IF current_setting('test.manager',true) IS DISTINCT FROM 'yes' THEN
          RAISE EXCEPTION 'PUBLIC_MAP_FORBIDDEN' USING ERRCODE='42501';
        END IF;
      END $$;
      INSERT INTO public.map_projects VALUES ('${uuid}','${uuid}');
      INSERT INTO app_private.park_publication VALUES (true,'${uuid}',true);
    `);
    await admin.query(readFileSync('supabase/migrations/20261201210100_public_park_qr.sql','utf8'));
    await admin.query(readFileSync('supabase/migrations/20261207153000_public_park_qr_long_lived.sql','utf8'));
    const connect = operators.map(async operator => {
      await operator.connect();
      await operator.query("SET ROLE authenticated; SET test.manager='yes'");
      return operator;
    });
    await Promise.all(connect);
    async function get(operator) { return first(await operator.query('SELECT park_qr_current() value')); }
    async function issueAll(prior) {
      return await Promise.all(operators.map(async operator =>
        first(await operator.query('SELECT park_qr_issue($1) value', [prior]))));
    }
    const original = await get(operators[0]);
    assert(original.active);
    assert.equal(Date.parse(original.expiresAt), Date.parse('2028-05-16T03:00:00Z'));
    for (const concurrent of await issueAll(original.code)) assert.deepEqual(concurrent, original);
    await admin.query(`UPDATE app_private.park_qr_codes
      SET issued_at=now()-interval '2880 hours 1 second',expires_at=now()-interval '1 second'`);
    const [renewed, ...others] = await issueAll(original.code);
    assert.notEqual(renewed.code, original.code);
    assert(renewed.active);
    assert.equal(Date.parse(renewed.expiresAt) - Date.parse(renewed.issuedAt), 120 * 86400_000);
    for (const second of others) assert.deepEqual(second, renewed);
    assert.equal(first(await admin.query('SELECT count(*)::int value FROM app_private.park_qr_codes')), 3);
    assert.equal(first(await admin.query('SELECT public_park_qr_resolve($1) value', [original.code])), 'expired');
    console.log('Eight separate PostgreSQL sessions returned the same issuance; the old QR stayed expired.');
  } finally {
    await Promise.allSettled([admin.end(), ...operators.map(operator => operator.end())]);
    run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
  }
}
main().catch(error => { console.error(error.stderr?.toString() || error.message); process.exitCode = 1; })
  .finally(() => rmSync(root, { recursive: true, force: true }));
