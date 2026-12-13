// Keep the exact SQL source in both ledgers. No database connection is used here.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const base = 'supabase/migrations/20261213063000_fenasoja_ai.sql';
const dest = 'drizzle/migrations/0048_fenasoja_ai.sql';
const source = readFileSync(base, 'utf8');
export const sha = (s) => createHash('sha256').update(s).digest('hex');
if (/\$(?:src|deploy)\$|--> statement-breakpoint/.test(source)) throw Error('Reserved migration delimiter');
const output = `DO $deploy$
DECLARE
  source constant text := $src$${source}$src$;
  expected constant text := '${sha(source)}';
  previous text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fenasoja-ai-20261213063000',0));
  IF encode(sha256(convert_to(source,'UTF8')),'hex') <> expected THEN
    RAISE EXCEPTION 'MIGRATION_SOURCE_HASH_MISMATCH';
  END IF;
  SELECT encode(sha256(convert_to(array_to_string(statements,E'\\n'),'UTF8')),'hex') INTO previous
    FROM supabase_migrations.schema_migrations WHERE version='20261213063000';
  IF FOUND THEN
    IF previous IS DISTINCT FROM expected OR to_regprocedure('public.fenasoja_ai_scope(uuid)') IS NULL THEN
      RAISE EXCEPTION 'FENASOJA_AI_MIGRATION_CONFLICT';
    END IF;
    RETURN;
  END IF;
  EXECUTE source;
  INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
  VALUES ('20261213063000','fenasoja_ai',ARRAY[source]);
END $deploy$;
`;
const grants = source.split('\n').filter((line) => /^GRANT /.test(line));
if (grants.some((line) => !line.endsWith(' TO authenticated;')))
  throw Error('Check grants before generating rollback');
const disable = grants
  .map((line) =>
    line.replace(/^GRANT /, 'REVOKE ').replace(/ TO authenticated;$/, ' FROM authenticated,anon,PUBLIC;'),
  )
  .reverse();
const wrap = (title, statements) =>
  '-- ' +
  title +
  '. Preserve agendas, receipts, audit and both migration histories.\nBEGIN;\n' +
  statements.join('\n') +
  "\nNOTIFY pgrst, 'reload schema';\nCOMMIT;\n";
export const outputs = new Map([
  [dest, output],
  ['docs/fenasoja-ai/rollback.sql', wrap('Disable this release only', disable)],
  ['docs/fenasoja-ai/restore.sql', wrap('Restore this release after checking its hash', grants)],
]);
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [file, contents] of outputs) {
    if (process.argv.includes('--check')) {
      if (readFileSync(file, 'utf8') !== contents) throw Error('Regenerate ' + file);
    } else writeFileSync(file, contents);
  }
  console.log('Supabase', sha(source), 'Drizzle', sha(output));
}
