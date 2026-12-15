// A dedicated PostgreSQL 16 instance on loopback:55493 is required for the database section.
// No deployed credentials, provider calls or business writes outside the disposable fixtures.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const node = process.execPath;
const require = createRequire(import.meta.url);
const tsx = createRequire(require.resolve('drizzle-kit')).resolve('tsx');
const dir = 'scripts/fenasoja-ai/';
const edge = 'supabase/functions/fenasoja-ai/';
const deno = ['--config', edge + 'deno.json'];
function run(command, ...args) {
  const proc = spawnSync(command, args, { stdio: 'inherit' });
  if (proc.error) throw proc.error;
  if (proc.status !== 0) process.exit(proc.status ?? 1);
}
function ts(file, ...args) {
  run(node, '--import', tsx, dir + file, ...args);
}
ts('catalog.ts', '--check');
for (const file of ['migration', 'daily-migration', 'dashboard']) run(node, dir + file + '.mjs', '--check');
run(node, 'node_modules/vitest/vitest.mjs', 'run', 'src/features/fenasoja-ai');
run('deno', 'check', ...deno, edge + 'index.ts');
run('deno', 'test', '--allow-env', ...deno, edge + 'handler_test.ts');
if (!process.argv.includes('--without-postgres')) {
  for (const file of ['migration-test', 'db-test', 'daily-db-test'])
    run(node, dir + file + '.mjs');
  for (const file of ['http', 'daily', 'daily-sources', 'modules', 'discovery', 'corpus'])
    ts(file + '-test.mts');
  if (process.env.AI_QA_BIN) ts('real-http.mts');
}
