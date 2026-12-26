// Run only against an isolated postgres cluster. A dedicated, newly created
// database is required each time. No DATABASE_URL, hosted credentials or teardown.
import postgres from "postgres";
import { readFile, readdir, stat } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
export const privateInput =
  process.env.INFRA_PRIVATE_PLAN ||
  join(process.env.T || process.env.INFRA_TEST_SOCKET || ".", "private-input");
const file = join(privateInput, "park-vectors.json");
export const isInfraMigration = (name) =>
  /^\d{4}_(?:infra_|verify_infra_)/.test(name);

export async function installPrivatePlan(db) {
  const [{ database }] = await db`select current_database() as database`;
  assert.match(database, /^infra_test_[0-9a-f]{32}$/);
  assert(
    ((await stat(privateInput)).mode & 0o077) === 0 &&
      ((await stat(file)).mode & 0o077) === 0,
    "Use a entrada local privada e restrita.",
  );
  const content = await readFile(file, "utf8");
  const [{ status }] =
    await db`select infra.install_plan_2026_4(${content}) as status`;
  return status;
}

export const uuid = (i) =>
  "00000000-0000-4000-8000-" + String(i).padStart(12, "0");
export const park = "0538d132-34dd-4347-a33c-526edac7339c";
export const options = {
  host: process.env.INFRA_TEST_SOCKET,
  port: 55531,
  user: "postgres",
  max: 10,
  onnotice: () => {},
};
export async function fresh({
  inventory = false,
  until = 9999,
  installPlan = true,
} = {}) {
  assert(
    options.host?.startsWith("/") && (await stat(options.host)).mode % 64 === 0,
    "Private Unix socket directory required",
  );
  const root = postgres({ ...options, database: "postgres" });
  const database = "infra_test_" + randomUUID().replaceAll("-", "");
  await root.unsafe("create database " + database);
  console.log(database, (await root`show server_version`)[0].server_version);
  await root.end();
  const db = postgres({ ...options, database });
  try {
    await db.unsafe(
      await readFile("scripts/infraestrutura/fixture.sql", "utf8"),
    );
    if (inventory) await parkData(db, inventory);
    const files = (await readdir("drizzle/migrations"))
      .filter((f) => f.endsWith(".sql") && isInfraMigration(f))
      .sort();
    for (const file of files) {
      if (Number(file.slice(0, 4)) > until) break;
      await migrate(db, file);
    }
    if (installPlan && until >= 70 && existsSync(file)) {
      assert.equal(await installPrivatePlan(db), "registered");
    }
    return db;
  } catch (e) {
    await db.end();
    throw e;
  }
}
export async function migrate(db, file, rollback = false) {
  const sql = await readFile("drizzle/migrations/" + file, "utf8");
  try {
    await db.begin(async (tx) => {
      await tx.unsafe(sql);
      if (rollback) throw Error("dry run");
    });
  } catch (e) {
    if (rollback && e.message === "dry run") return;
    const pos = Number(e.position) - 1;
    console.error(
      file,
      "line",
      sql.slice(0, pos).split("\n").length,
      e.message,
      sql.slice(Math.max(0, pos - 100), pos + 150),
      e.where,
    );
    throw e;
  }
}
async function parkData(sql, file) {
  const data = JSON.parse(await readFile(file, "utf8"));
  const insert = async (table, rows, fields) => {
    for (let i = 0; i < rows.length; i += 250)
      await sql`insert into ${sql(table)} ${sql(
        rows.slice(i, i + 250).map((row) => ({ ...row, project_id: park })),
        ...fields.split(" "),
      )}`;
  };
  await insert(
    "map_entities",
    data.map_entities,
    "id project_id layer_id parent_entity_id public_identifier name classification verification_status metadata is_sellable is_archived",
  );
  await insert(
    "map_layers",
    data.map_layers,
    "id project_id layer_key name color opacity sort_order is_visible",
  );
  await insert(
    "map_entity_geometries",
    data.map_entity_geometries,
    "project_id entity_id geometry version calibration_version rotation elevation extrusion_height",
  );
  await insert(
    "commercial_lots",
    data.commercial_lots,
    "id project_id entity_id public_identifier block lot_number display_name official_area_sqm frontage_meters depth_meters is_covered",
  );
  await sql`update map_entities set parent_entity_id=(select id from map_entities where public_identifier='D1') where classification='FOOD_POINT' and public_identifier<>'TESTE-55'`;
  await sql`update gastro_private.points p set structure_id=e.parent_entity_id,structure_code=a.public_identifier,structure_name=a.name from map_entities e join map_entities a on a.id=e.parent_entity_id where e.id=p.entity_id`;
}
export async function asActor(sql, user, run, expired = false) {
  return sql.begin(async (t) => {
    await t`select set_config('request.jwt.claim.sub',${user ? uuid(user) : ""},true),set_config('fixture.expired',${expired ? "yes" : "no"},true)`;
    await t.unsafe(
      user ? "set local role authenticated" : "set local role anon",
    );
    return run(t);
  });
}
export function actor(sql, user, c) {
  const call = (fn, args) =>
    asActor(sql, user, async (t) => {
      const [row] = await t.unsafe(
        "select public." +
          fn +
          "(" +
          args.map((_, i) => "$" + (i + 1)).join(",") +
          ") as value",
        args,
      );
      return row.value;
    });
  return {
    call,
    cmd: (name, data = {}, key = randomUUID()) =>
      call("infra_command", [c, name, key, data]),
    read: (name, filter = {}) => call("infra_read", [c, name, filter]),
    public: (name, secret, data = {}, key = randomUUID()) =>
      call("infra_public", [name, secret, key, data]),
  };
}
export async function unchanged(sql) {
  const snapshot = async () => {
    const tables =
      await sql`select schemaname,tablename from pg_tables where schemaname in ('auth','public','gastro_private') order by 1,2`;
    return Promise.all(
      tables.map(
        async (row) =>
          (
            await sql`select md5(string_agg(to_jsonb(t)::text,'|' order by to_jsonb(t)::text)) as digest from ${sql(row.schemaname)}.${sql(row.tablename)} t`
          )[0].digest,
      ),
    );
  };
  const before = await snapshot();
  return async () => {
    assert.deepEqual(await snapshot(), before);
    console.log("PASS external snapshots", before.length);
  };
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh({ inventory: process.argv[2] });
  await db.end();
}
