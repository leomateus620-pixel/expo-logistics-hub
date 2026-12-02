// Produces exact, idempotent SQL for Lovable query_database. Each migration and
// its journal record share a transaction. Omit --apply for a rolled-back check.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const files = [
  '20261201210000_public_park_commercial_projection',
  '20261201210100_public_park_qr',
  '20261201210200_commercial_renewal_history',
];

const migrations = await Promise.all(files.map(async (file) => {
  const separator = file.indexOf('_');
  const version = file.slice(0, separator);
  const name = file.slice(separator + 1);
  const source = await readFile(new URL('../../supabase/migrations/' + file + '.sql', import.meta.url), 'utf8');
  const hash = createHash('sha256').update(source).digest('hex');
  const literal = '$migration_' + version + '$';
  if (source.includes(literal)) throw new Error('Unexpected delimiter in ' + file);
  return `DO $deploy$
DECLARE
  source constant text := ${literal}${source}${literal};
  previous text[];
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fenasoja-public-park-${version}',0));
  SELECT statements INTO previous FROM supabase_migrations.schema_migrations WHERE version='${version}';
  IF FOUND THEN
    IF previous IS DISTINCT FROM ARRAY[source] THEN RAISE EXCEPTION 'MIGRATION_SOURCE_CONFLICT ${version}'; END IF;
    RETURN;
  END IF;
  EXECUTE source;
  INSERT INTO supabase_migrations.schema_migrations(version,name,statements,created_by,idempotency_key)
  VALUES ('${version}','${name}',ARRAY[source],'Codex via Lovable; sha256=${hash}','public-park-${version}');
END $deploy$;`;
}));

const closing = process.argv.includes('--apply') ? 'COMMIT' : 'ROLLBACK';
process.stdout.write([
  'BEGIN;',
  "SET LOCAL lock_timeout='4s'; SET LOCAL statement_timeout='25s';",
  ...migrations,
  closing + ';',
  "SELECT version,name,encode(sha256(convert_to(statements[1],'UTF8')),'hex') AS sha256",
  'FROM supabase_migrations.schema_migrations',
  'WHERE version IN (' + files.map(file => "'" + file.slice(0, 14) + "'").join(',') + ') ORDER BY version;',
].join('\n') + '\n');
