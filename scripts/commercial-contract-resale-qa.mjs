// Run against an isolated PGlite instance. No project credentials or commercial data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { PGlite } = await import(
  process.env.PGLITE_MODULE || "@electric-sql/pglite"
);
const db = new PGlite();
const migration = readFileSync(
  "drizzle/migrations/0053_commercial_contract_resale.sql",
  "utf8",
);
const trigger = readFileSync(
  "supabase/migrations/20261130170000_signed_sale_relocation.sql",
  "utf8",
).split("-- A database migration")[0];
const [
  org,
  project,
  lot,
  sale,
  order,
  doc,
  nextSale,
  nextOrder,
  shared,
  other,
] = Array.from(
  { length: 10 },
  (_, i) => "'00000000-0000-0000-0000-" + String(i + 1).padStart(12, "0") + "'",
);
const one = async (sql) => (await db.query(sql)).rows[0];
const history = async () =>
  (await one(`SELECT get_lot_contract_history(${lot}) data`)).data;
const upload = (saleId, id = "null", version = "null") =>
  db.query(`SELECT register_lot_contract_version(
  ${lot},${org}||'/'||${lot}||'/'||gen_random_uuid(),'teste.pdf','application/pdf',10,'N',${saleId},${id},${version})`);
try {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT ${org}::uuid $$;
    CREATE FUNCTION map_has_explicit_capability(uuid,text) RETURNS boolean LANGUAGE sql AS $$
      SELECT $2='map.manage_sales' OR current_setting('test.docs',true)='on' $$;
    SET test.docs='on';
    CREATE FUNCTION can_view_commercial_map(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION lock_commercial_contract_upload(text) RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE TABLE map_projects(id uuid,org_id uuid);
    CREATE TABLE commercial_lots(id uuid,project_id uuid,entity_id uuid,status text,commercial_unit text,archived_at timestamptz,cession_id uuid,commercial_package_role text);
    CREATE TABLE lot_sales(id uuid,lot_id uuid,status text,created_at timestamptz,reverted_at timestamptz);
    CREATE TABLE lot_sale_orders(id uuid,project_id uuid,status text);
    CREATE TABLE lot_sale_order_items(sale_id uuid,lot_id uuid,order_id uuid,contract_state text,cancelled_at timestamptz);
    CREATE TABLE lot_contracts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),lot_id uuid,scope text DEFAULT 'LOT',sale_id uuid,
      is_active boolean DEFAULT true,created_at timestamptz DEFAULT now(),updated_at timestamptz,active_version int,
      created_by uuid,contract_number text,order_id uuid);
    CREATE UNIQUE INDEX active_per_lot ON lot_contracts(lot_id) WHERE is_active;
    CREATE TABLE lot_contract_versions(id uuid DEFAULT gen_random_uuid(),contract_id uuid,version int,storage_path text,original_name text,
      mime_type text,file_size bigint,uploaded_by uuid,covered_lot_ids uuid[],superseded_at timestamptz);
    CREATE TABLE lot_contract_lots(lot_id uuid,contract_id uuid,removed_at timestamptz);
    CREATE TABLE map_activity_logs(id uuid DEFAULT gen_random_uuid(),org_id uuid,project_id uuid,entity_id uuid,lot_id uuid,action text,
      before_state jsonb,after_state jsonb,reason text,actor_user_id uuid,created_at timestamptz DEFAULT now());
    CREATE TABLE profiles(user_id uuid,full_name text);
    CREATE TABLE lot_sale_order_revisions(id uuid,actor_user_id uuid,created_at timestamptz,before_state jsonb,after_state jsonb,order_id uuid);
    CREATE FUNCTION commercial_contract_audit_action(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION commercial_history_state(jsonb,boolean) RETURNS jsonb LANGUAGE sql AS $$ SELECT $1 $$;
    CREATE FUNCTION commercial_signed_food_point_sale(commercial_lots) RETURNS uuid LANGUAGE sql AS $$ SELECT null::uuid $$;
    CREATE FUNCTION commercial_contract_versions_json(lot_contracts,uuid) RETURNS jsonb LANGUAGE sql AS $$
      SELECT jsonb_agg(version) FROM lot_contract_versions WHERE contract_id=$1.id $$;
    INSERT INTO map_projects VALUES (${project},${org});
    INSERT INTO commercial_lots VALUES (${lot},${project},null,'AVAILABLE','SQUARE_METER');
    INSERT INTO lot_sales VALUES (${sale},${lot},'REVERTED','2026-10-01','2026-11-01');
    INSERT INTO lot_sale_orders VALUES (${order},${project},'CONFIRMED');
    INSERT INTO lot_sale_order_items VALUES (${sale},${lot},${order},'CANCELLED','2026-11-01');
    INSERT INTO lot_contracts(id,lot_id,created_at,active_version) VALUES (${doc},${lot},'2026-10-10',1);
    INSERT INTO lot_contract_versions(contract_id,version) VALUES (${doc},1);
    INSERT INTO lot_contracts(id,scope,order_id,active_version) VALUES (${shared},'ORDER_ITEMS',${order},1);
    INSERT INTO lot_contract_lots VALUES (${lot},${shared},'2026-11-01'),(${other},${shared},null);
    ${trigger}
    ${migration}
    CREATE TRIGGER retire_food_point_contracts AFTER UPDATE OF status ON lot_sales FOR EACH ROW
      WHEN (NEW.status='REVERTED' AND OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION retire_food_point_contracts();
    ${migration}
  `);
  assert.equal(
    (await one("SELECT count(*)::int n FROM map_activity_logs")).n,
    1,
  );
  assert.equal(
    (await one(`SELECT is_active FROM lot_contracts WHERE id=${shared}`))
      .is_active,
    true,
  );
  assert.equal(
    (
      await one(
        `SELECT count(*)::int n FROM lot_contract_lots WHERE removed_at IS NULL`,
      )
    ).n,
    1,
  );
  const old = await history();
  assert.equal(old.canUpload, false);
  assert.equal(old.contracts.length, 2);
  assert.ok(old.contracts.every((c) => !c.isCurrent));
  assert.equal(
    old.contracts.find((c) => c.scope === "LOT").saleId,
    sale.slice(1, -1),
  );
  await assert.rejects(upload(sale), /SALE_NOT_SIGNED/);
  await db.exec(`UPDATE commercial_lots SET status='SALE_OPEN';
    INSERT INTO lot_sales VALUES (${nextSale},${lot},'OPEN',now());
    INSERT INTO lot_sale_orders VALUES (${nextOrder},${project},'CONFIRMED');
    INSERT INTO lot_sale_order_items VALUES (${nextSale},${lot},${nextOrder},'PENDING_SIGNATURE');`);
  await assert.rejects(upload(nextSale), /SALE_NOT_SIGNED/);
  await db.exec(`UPDATE commercial_lots SET status='SOLD'; UPDATE lot_sales SET status='CONFIRMED' WHERE id=${nextSale};
    UPDATE lot_sale_order_items SET contract_state='SIGNED' WHERE sale_id=${nextSale}; SET test.docs='off';`);
  assert.deepEqual((await history()).contracts, []);
  await assert.rejects(upload(nextSale), /MAP_PERMISSION_DENIED/);
  await db.exec("SET test.docs='on'");
  assert.equal((await history()).canUpload, true);
  await assert.rejects(upload(sale), /SALE_CHANGED/);
  await assert.rejects(upload(nextSale, doc, 1), /CONTRACT_CHANGED/);
  await upload(nextSale);
  const current = (await history()).contracts.find((c) => c.isCurrent);
  const id = "'" + current.contractId + "'";
  assert.notEqual(id, doc);
  await upload(nextSale, id, 1);
  await assert.rejects(upload(nextSale, id, 1), /CONTRACT_CHANGED/);
  await db.exec(migration);
  assert.equal(
    (await history()).contracts.find((c) => c.isCurrent).activeVersion,
    2,
  );
  await db.exec(
    `UPDATE lot_sale_order_items SET contract_state='CANCELLED' WHERE sale_id=${nextSale};`,
  );
  assert.equal(
    (await one(`SELECT is_active FROM lot_contracts WHERE id=${id}`)).is_active,
    false,
  );
  await db.exec(`UPDATE lot_sales SET status='REVERTED', reverted_at=now() WHERE id=${nextSale};
    UPDATE commercial_lots SET status='AVAILABLE';`);
  assert.ok((await history()).contracts.every((c) => !c.isCurrent));
  assert.equal(
    (await one("SELECT count(*)::int n FROM lot_contract_versions")).n,
    3,
  );
  await db.exec(`INSERT INTO lot_sales VALUES (${other},${lot},'CONFIRMED',now());
    UPDATE commercial_lots SET status='SOLD';`);
  await upload(other);
  await db.exec(
    `UPDATE lot_sales SET status='REVERTED',reverted_at=now() WHERE id=${other};`,
  );
  assert.equal(
    (
      await one(
        `SELECT count(*)::int n FROM lot_contracts WHERE scope='LOT' AND is_active`,
      )
    ).n,
    0,
  );
  console.log(
    "OK: repair, idempotency, partial coverage, permissions, resale, concurrent replacement and reversals",
  );
} finally {
  await db.close();
}
