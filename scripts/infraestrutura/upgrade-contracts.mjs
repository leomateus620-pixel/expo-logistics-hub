// Source contract for D06. Parse declarations, never replay old mutations,
// RLS rewrites or data migrations from the rest of the portal.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { fresh, park } from "./local-db.mjs";

const dir = "drizzle/migrations/";
const source = "supabase/migrations/";
export const checkpoint = dir + "0070_infra_verify.sql";

function columnsOf(sql) {
  const result = new Map();
  const contract = /\('(public\.\w+)','(\w+)','([a-z_ ]+)'\)/g;
  for (const [, table, type, columns] of sql.matchAll(contract)) {
    for (const field of columns.split(" "))
      result.set(table + "." + field, type);
  }
  assert.ok(result.size > 0, "No dependency manifest in " + checkpoint);
  return result;
}

// The view uses additional fields internally. They are not part of any
// Infraestrutura projection and are absent from the ordinary small fixture.
const extras = {
  "public.map_entities": ["description"],
  "public.commercial_lots": [
    "food_type",
    "display_order",
    "status",
    "commercial_package_role",
    "price_source",
  ],
  "public.lot_sale_order_items": ["pricing_stage", "item_total"],
  "public.lot_sales": ["sale_date"],
  "public.commercial_space_cessions": ["beneficiary", "created_at"],
  "public.lot_prices": [
    "id",
    "lot_id",
    "is_active",
    "pricing_mode",
    "base_price",
    "created_at",
  ],
};
const normalize = (type) =>
  type
    .replace(/\(.+$/, "")
    .replace(/^boolean$/, "bool")
    .replace(/^integer$/, "int4")
    .replace(/^public\.org_role$/, "role");
function checkTypes(types, key, type) {
  const [, table, field] = key.split(".");
  const row = types
    .split("\n      " + table + ": {")[1]
    ?.match(/Row: \{([^}]+)\}/)?.[1];
  const actual = row
    ?.split("\n          " + field + ": ")[1]
    ?.split("\n")[0]
    ?.split(" | ")[0]
    ?.trim()
    ?.replace("NonNullable<Json>", "Json");
  const expected =
    {
      numeric: "number",
      int4: "number",
      bool: "boolean",
      jsonb: "Json",
      role: 'Database["public"]["Enums"]["org_role"]',
    }[type] ?? "string";
  assert.equal(actual, expected, key + " in generated Supabase types");
}

export async function sourceContracts() {
  const contract = columnsOf(await readFile(checkpoint, "utf8"));
  const wanted = new Set(contract.keys());
  for (const [table, fields] of Object.entries(extras))
    for (const field of fields) wanted.add(table + "." + field);
  const declared = new Map(),
    paths = new Set();
  const sources = (await readdir(source))
    .filter((x) => x.endsWith(".sql"))
    .sort()
    .map((x) => source + x);
  const prior = (await readdir(dir))
    .filter((x) => /^\d{4}_.+\.sql$/.test(x) && parseInt(x, 10) <= 60)
    .sort()
    .map((x) => dir + x);
  // Only simple CREATE TABLE and ADD/ALTER COLUMN forms used by these sources.
  // A new migration with an unsupported type is a contract review, not a guess.
  for (const path of [...sources, ...prior]) {
    const sql = (await readFile(path, "utf8")).replace(/--[^\n]*/g, "");
    const tables =
      /\b(create|alter)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?(?:public\.)?(\w+)\s*([^;]+);/gi;
    for (const [, verb, name, body] of sql.matchAll(tables)) {
      const table = "public." + name.toLowerCase();
      const pattern =
        verb.toLowerCase() === "create"
          ? /(?:^|[,(])\s*(\w+)\s+((?:public\.)?\w+(?:\(\d+,\s*\d+\))?)/gi
          : /(?:add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?|alter\s+column\s+)(\w+)\s+(?:(?:set\s+data\s+)?type\s+)?((?:public\.)?\w+(?:\(\d+,\s*\d+\))?)/gi;
      for (const [, field, rawType] of body.matchAll(pattern)) {
        const key = table + "." + field.toLowerCase();
        const typ = rawType.toLowerCase().replaceAll(" ", "");
        if (!wanted.has(key) || ["set", "drop"].includes(typ)) continue;
        if (verb.toLowerCase() === "create" && declared.has(key)) continue;
        assert.match(
          typ,
          /^(?:uuid|text|boolean|integer|date|jsonb|numeric(?:\(\d+,\d+\))?|timestamptz|public\.org_role)$/,
          path + " " + key,
        );
        declared.set(key, typ);
        paths.add(path);
      }
    }
  }
  const ts = await readFile("src/integrations/supabase/types.ts", "utf8");
  for (const key of wanted) {
    assert(declared.has(key), "No originating column for " + key);
    const actual = normalize(declared.get(key));
    if (contract.has(key))
      assert.equal(actual, contract.get(key), "DDL drift at " + key);
    checkTypes(ts, key, actual);
  }
  console.log(
    "D06 PASS",
    contract.size,
    "public API dependencies +",
    wanted.size - contract.size,
    "view-only fields from",
    paths.size,
    "DDL sources agree with Supabase types",
  );
  return { declared, contract };
}

async function originalParts() {
  const org = await readFile(
    source + "20260221234744_6e5bcff2-8e30-4e84-a1c3-0da50239763f.sql",
    "utf8",
  );
  const session = await readFile(
    source + "20261202203000_fenasoja_session_status.sql",
    "utf8",
  );
  const catalog = await readFile(
    source + "20261130100000_gastronomia_catalog.sql",
    "utf8",
  );
  const role = org.match(
    /CREATE TYPE public\.org_role AS ENUM \([^;]+\);/i,
  )?.[0];
  const view = catalog.match(
    /CREATE VIEW gastro_private\.points WITH \(security_invoker=true\) AS[^;]+;/i,
  )?.[0];
  assert.ok(
    role &&
      view &&
      session.includes(
        "CREATE OR REPLACE FUNCTION public.fenasoja_session_status()",
      ),
  );
  return { role, view, session };
}

export async function previousSchema(db) {
  const [{ database, private_socket }] =
    await db`select current_database() as database,inet_server_addr() is null as private_socket`;
  assert.match(database, /^infra_test_[0-9a-f]{32}$/);
  assert.ok(private_socket);
  const { declared, contract } = await sourceContracts();
  const { role, view, session } = await originalParts();
  await db.begin(async (t) => {
    // Exact enum and numeric precision, including two coordinates where a
    // generic numeric would otherwise conceal loss of precision.
    await t.unsafe(role);
    await t`alter table public.org_members alter column role type public.org_role using role::public.org_role`;
    for (const [key, type] of contract) {
      if (type !== "numeric") continue;
      const [, table, field] = key.split(".");
      await t.unsafe(
        "alter table public." +
          table +
          " alter column " +
          field +
          " type " +
          declared.get(key),
      );
    }
    await t`create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,not_after timestamptz)`;
    await t`insert into auth.sessions select id,id,now()-interval '1 hour',null from auth.users`;
    await t`create function auth.jwt() returns jsonb language sql stable as $$
    select jsonb_build_object('session_id',case when current_setting('fixture.expired',true)='yes' then null else auth.uid() end)
  $$`;
    await t.unsafe(session);
    for (const [table, fields] of Object.entries(extras)) {
      const additions = fields.map(
        (field) => field + " " + declared.get(table + "." + field),
      );
      if (table === "public.lot_prices")
        await t.unsafe(
          "create table " + table + "(" + additions.join(",") + ")",
        );
      else
        await t.unsafe(
          "alter table " +
            table +
            " add column " +
            additions.join(", add column "),
        );
    }
    // Test-only historic source records. The actual projection, including
    // cession, sale, package and pricing joins, replaces the fixture table.
    await t`alter table gastro_private.points rename to fixture_points`;
    await t`insert into public.map_segments values(fake(820),${park},'gastronomia',true)`;
    await t`insert into public.map_entities(id,project_id,public_identifier,name,classification,description,metadata)
     values(fake(821),${park},'ESTRUTURA','Estrutura de ensaio','FOOD_AREA','Referência de teste','{}')`;
    await t`update public.map_entities set segment_id=fake(820),parent_entity_id=fake(821) where classification='FOOD_POINT'`;
    await t`insert into public.map_entity_geometries(project_id,entity_id,geometry,version)
      values(${park},fake(821),'{"type":"Polygon","coordinates":[[[1,1],[1,2],[2,2],[2,1],[1,1]]]}',1)`;
    await t`insert into public.commercial_space_cessions(id,project_id,exhibitor_id,beneficiary,created_at)
      values(fake(822),${park},fake(801),'NomeConfidencial',now()-interval '3 days')`;
    await t`update public.commercial_lots set cession_id=fake(822),commercial_package_role='NONE',
    display_name=public_identifier,price_source='{"workbook":"OrigemConfidencial"}',status='AVAILABLE'`;
    await t`insert into public.lot_prices values(fake(823),fake(501),true,'FIXED_TOTAL',54321.12,now())`;
    await t`insert into public.lot_sales(id,lot_id,status,sale_date) values(fake(824),fake(502),'CONFIRMED',current_date-3)`;
    await t`insert into public.lot_sale_orders(id,project_id,status,exhibitor_id) values(fake(825),${park},'CONFIRMED',fake(802))`;
    await t`insert into public.lot_sale_order_items(id,lot_id,order_id,sale_id,contract_state,created_at,pricing_stage,item_total)
      values(fake(826),fake(502),fake(825),fake(824),'SIGNED',now()-interval '3 days','RENOVACAO',67891.23)`;
    await t`update public.commercial_lots set cession_id=null where id=fake(502)`;
    await t`insert into public.gastro_operator_links(project_id,lot_id,supplier_id,starts_on)
      values(${park},fake(503),fake(802),current_date-1)`;
    await t.unsafe(view);
    const [result] =
      await t`select count(*)::int n,sum(reference_price)::text price,sum(contracted)::text amount from gastro_private.points`;
    assert.equal(
      result.n,
      (await t`select count(*)::int n from gastro_private.fixture_points`)[0].n,
    );
    assert.equal(Number(result.price), 54321.12);
    assert.equal(Number(result.amount), 67891.23);
  });
  console.log(
    "D06 PASS prior session, enum and Gastronomia view installed on private fixture",
  );
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh({ until: 60 });
  try {
    await previousSchema(db);
  } finally {
    await db.end();
  }
}
