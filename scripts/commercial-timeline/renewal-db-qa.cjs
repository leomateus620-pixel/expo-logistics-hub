const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');

const project = '0538d132-34dd-4347-a33c-526edac7339c';
const fake = (number) => '99999999-0000-4000-8000-' + String(number).padStart(12, '0');
const migration = (file) => readFileSync(new URL('../../supabase/migrations/' + file, pathToFileURL(__filename)), 'utf8');
async function run() {
  const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE).href);
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.viewer',true),'')::uuid $$;
      CREATE FUNCTION public.map_has_explicit_capability(uuid,text) RETURNS boolean LANGUAGE sql AS $$
        SELECT auth.uid() = '${fake(1)}'::uuid AND $1 = '${fake(2)}'::uuid AND $2='map.manage_sales'
      $$;
      CREATE TABLE public.map_projects(id uuid PRIMARY KEY,org_id uuid);
      CREATE TABLE public.lot_sale_orders(id uuid PRIMARY KEY,project_id uuid,created_at timestamptz,reverted_at timestamptz,
        exhibitor_id uuid,buyer_name text,buyer_trade_name text,stage text,status text);
      CREATE TABLE public.lot_sale_order_items(id uuid PRIMARY KEY,order_id uuid,lot_id uuid,sale_id uuid,
        created_at timestamptz,contract_state text,cancelled_at timestamptz,pricing_stage text,public_identifier text,display_name_snapshot text);
      CREATE TABLE public.commercial_lots(id uuid PRIMARY KEY,project_id uuid);
      CREATE TABLE public.lot_sales(id uuid PRIMARY KEY,lot_id uuid,created_at timestamptz,reverted_at timestamptz);
      CREATE TABLE public.commercial_signature_completions(order_id uuid,project_id uuid,cycle int,completed_at timestamptz,item_ids uuid[],
        PRIMARY KEY(order_id,cycle));
      CREATE TABLE public.map_activity_logs(project_id uuid,lot_id uuid,created_at timestamptz,action text,after_state jsonb);
      CREATE FUNCTION public.commercial_buyer_display_name(text,text) RETURNS text LANGUAGE sql AS $$ SELECT coalesce($1,$2) $$;
      INSERT INTO public.map_projects VALUES ('${project}','${fake(2)}');
    `);
    const analytics = migration('20261021223000_commercial_sales_analytics.sql');
    await db.exec(analytics.slice(analytics.indexOf('CREATE OR REPLACE FUNCTION public._commercial_analytics_access'), analytics.indexOf('-- Integer transportation')));
    await db.exec(migration('20261201210200_commercial_renewal_history.sql'));
    const read = async () => (await db.query('SELECT public.commercial_renewal_history($1) AS history', [project])).rows[0].history;
    await db.exec('SET ROLE anon');
    await assert.rejects(read, /permission denied/);
    await db.exec(`RESET ROLE; SELECT set_config('test.viewer','${fake(9)}',false); SET ROLE authenticated;`);
    await assert.rejects(read, /MAP_PERMISSION_DENIED/);
    await db.exec('RESET ROLE');

    const first = '2026-10-02T02:59:00Z';  // São Paulo is still October 1.
    const nextMonth = '2026-11-01T03:00:00Z';
    const last = '2026-12-01T02:59:59Z'; // Last minute of November 30.
    const after = '2026-12-01T03:00:00Z';
    const day = (data, date) => data.days.find(x => x.day === date);
    async function order(n, at, stage = 'RENOVACAO', reversed = null) {
      await db.query('INSERT INTO lot_sale_orders VALUES ($1,$2,$3,$4,$5,$6,$6,$7,$8)',
        [fake(n), project, at, reversed, fake(17), 'Empresa sintética', stage, reversed ? 'REVERTED' : 'CONFIRMED']);
    }
    async function lot(n, orderNumber, at, { stage = 'RENOVACAO', cancelled = null, state = 'SIGNED', originalLot } = {}) {
      const lotID = fake(originalLot ?? 200 + n);
      if (!originalLot) await db.query('INSERT INTO commercial_lots VALUES ($1,$2)', [lotID, project]);
      await db.query('INSERT INTO lot_sales VALUES ($1,$2,$3,$4)', [fake(400 + n), lotID, at, cancelled]);
      await db.query('INSERT INTO lot_sale_order_items VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL)',
        [fake(500 + n), fake(orderNumber), lotID, fake(400 + n), at, state, cancelled, stage, 'Q-S-' + n]);
    }
    async function signature(n, at, items, cycle = 1) {
      await db.query('INSERT INTO commercial_signature_completions VALUES ($1,$2,$3,$4,$5)',
        [fake(n), project, cycle, at, items.map(i => fake(500 + i))]);
    }
    await order(20, first);
    for (let n = 1; n <= 4; n++) await lot(n, 20, first);
    await signature(20, nextMonth, [1, 2, 3, 4]);
    await signature(20, after, [1, 2, 3, 4], 2); // A revision is not another original signature.
    await order(21, '2026-10-03T14:00:00Z', 'SEGUNDA_ETAPA');
    await lot(5, 21, '2026-10-03T14:00:00Z', { stage: 'SEGUNDA_ETAPA' });
    await signature(21, '2026-10-03T17:00:00Z', [5]);
    const reversal = '2026-10-05T14:00:00Z';
    await order(22, '2026-10-04T14:00:00Z', 'RENOVACAO', reversal);
    await lot(6, 22, '2026-10-04T14:00:00Z', { cancelled: reversal, state: 'CANCELLED' });
    await order(23, last);
    await lot(7, 23, last);
    await signature(23, after, [7]);
    await order(24, after); // December orders cannot be added to the October/November cohort.
    await lot(8, 24, after);
    await order(25, '2026-11-02T14:00:00Z');
    await lot(9, 25, '2026-11-03T14:00:00Z', { state: 'LEGACY_UNVERIFIED' });

    await db.exec(`SELECT set_config('test.viewer','${fake(1)}',false); SET ROLE authenticated;`);
    const history = await read();
    assert.equal(history.start, '2026-10-01');
    assert.equal(history.end, '2026-11-30');
    assert.equal(history.firstSale, '2026-10-01');
    assert.equal(history.days.length, 61);
    const group = day(history, '2026-10-01');
    assert.deepEqual([group.sales, group.lots, group.signatures, group.records.length], [1, 4, 0, 1]);
    assert.equal(group.records[0].refs.length, 4);
    const empty = day(history, '2026-10-03');
    assert.deepEqual([empty.sales, empty.lots, empty.signatures, empty.records.length], [0, 0, 0, 0]);
    assert.equal(day(history, '2026-10-05').records[0].state, 'Estornada');
    assert.equal(day(history, '2026-10-05').records[0].cancelledLots, 1);
    assert.equal(day(history, '2026-11-01').signatures, 1);
    assert.equal(day(history, '2026-11-30').sales, 1);
    assert.equal(day(history, '2026-11-30').signatures, 0);
    assert.deepEqual(history.afterWindow.map(item => [item.order,item.day]), [[fake(23),'2026-12-01']]);
    assert.equal(history.coverage.unplacedLots, 1);
    assert.equal(history.coverage.legacyWithoutConfirmation, 1);
    console.log('Renewal history passed with scope, time zone, zero days, grouped sale, signatures, reversal and evidence gaps.');
  } finally {
    await db.close();
  }
}
run().catch((err) => { console.error(err); process.exitCode = 1; });
