// Build both ledgers from the authored SQL. Never connects to a database.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sha } from "./migration.mjs";

const read = (file) => readFileSync(file, "utf8");
export const version = "20261215070000";
export const tag = "0050_fenasoja_ai_daily";
const source =
  ["daily-db", "daily-sources"]
    .map((name) => read("scripts/fenasoja-ai/" + name + ".sql").trimEnd())
    .join("\n\n") + "\n\nNOTIFY pgrst, 'reload schema';\n";
if (/\$(?:src|deploy)\$|--> statement-breakpoint/.test(source))
  throw Error("Reserved migration delimiter");
const prerequisites = ["0048_fenasoja_ai", "0049_fenasoja_ai_install"].map(
  (name, i) => {
    const hash = sha(read("drizzle/migrations/" + name + ".sql"));
    const when = [1797149370282, 1797179134548][i];
    return `NOT EXISTS (SELECT FROM drizzle.__drizzle_migrations WHERE created_at=${when} AND hash='${hash}')`;
  },
);
const base = sha(read("supabase/migrations/20261213063000_fenasoja_ai.sql"));
const signature = "public.fenasoja_ai_daily(uuid,text,uuid,uuid,text,integer)";
const output = `DO $deploy$
DECLARE
  source constant text := $src$${source}$src$;
  expected constant text := '${sha(source)}';
  previous text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fenasoja-ai-${version}',0));
  IF encode(sha256(convert_to(source,'UTF8')),'hex') <> expected THEN
    RAISE EXCEPTION 'MIGRATION_SOURCE_HASH_MISMATCH';
  END IF;
  IF ${prerequisites.join("\n    OR ")}
    OR to_regprocedure('public.fenasoja_ai_scope(uuid)') IS NULL
    OR NOT EXISTS (SELECT FROM supabase_migrations.schema_migrations WHERE version='20261213063000'
      AND encode(sha256(convert_to(array_to_string(statements,E'\\n'),'UTF8')),'hex')='${base}')
  THEN RAISE EXCEPTION 'FENASOJA_AI_0049_REQUIRED'; END IF;
  SELECT encode(sha256(convert_to(array_to_string(statements,E'\\n'),'UTF8')),'hex') INTO previous
    FROM supabase_migrations.schema_migrations WHERE version='${version}';
  IF FOUND THEN
    IF previous IS DISTINCT FROM expected OR to_regprocedure('${signature}') IS NULL THEN
      RAISE EXCEPTION 'FENASOJA_AI_DAILY_MIGRATION_CONFLICT';
    END IF;
    RETURN;
  END IF;
  EXECUTE source;
  INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
  VALUES ('${version}','fenasoja_ai_daily',ARRAY[source]);
END $deploy$;
`;
const grants = source.split("\n").filter((line) => /^GRANT /.test(line));
if (
  grants.some(
    (s) => !/^GRANT EXECUTE ON FUNCTION .+ TO authenticated;$/.test(s),
  )
)
  throw Error("Check grants before generating rollback");
const disable = grants
  .map((g) =>
    g
      .replace(/^GRANT /, "REVOKE ")
      .replace(/ TO authenticated;$/, " FROM authenticated,anon,PUBLIC;"),
  )
  .reverse();
const wrap = (title, statements) =>
  "-- " +
  title +
  ". Preserve daily receipts, bindings, conversations and both ledgers.\nBEGIN;\n" +
  statements.join("\n") +
  "\nNOTIFY pgrst, 'reload schema';\nCOMMIT;\n";
export const outputs = new Map([
  ["supabase/migrations/" + version + "_fenasoja_ai_daily.sql", source],
  ["drizzle/migrations/" + tag + ".sql", output],
  [
    "docs/fenasoja-ai/daily-rollback.sql",
    wrap("Disable only daily reception", disable),
  ],
  [
    "docs/fenasoja-ai/daily-restore.sql",
    wrap("Restore daily reception after checking hashes", grants),
  ],
]);
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [file, contents] of outputs) {
    if (process.argv.includes("--check")) {
      if (read(file) !== contents) throw Error("Regenerate " + file);
    } else writeFileSync(file, contents);
  }
  console.log("Supabase", sha(source), "Drizzle", sha(output));
}
