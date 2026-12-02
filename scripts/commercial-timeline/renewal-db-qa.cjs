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
    const updatedReport = migration('20261202233000_commercial_renewal_december.sql');
    const reportAsOf = (at) => db.exec(updatedReport.replace('statement_timestamp()', `'${at}'::timestamptz`));
    await reportAsOf('2026-12-20T12:00:00Z');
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
    const lateDecember = '2026-12-16T02:59:59.999999Z'; // December 15, last microsecond in São Paulo.
    const closed = '2026-12-16T03:00:00Z';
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
    await order(25, '2026-11-02T14:00:00Z');
    await lot(9, 25, '2026-11-03T14:00:00Z', { state: 'LEGACY_UNVERIFIED' });
    await order(26, lateDecember, 'SEGUNDA_ETAPA');
    await lot(10, 26, lateDecember, { stage: 'SEGUNDA_ETAPA' });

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
    assert.deepEqual(history.afterWindow, []);
    assert.equal(history.coverage.unplacedLots, 1);
    assert.equal(history.coverage.legacyWithoutConfirmation, 1);

    await db.exec('RESET ROLE');
    await signature(23, after, [7]);
    await order(24, after);
    await lot(8, 24, after);
    await signature(24, closed, [8]);
    await db.exec('SET ROLE authenticated');
    const extended = await read();
    assert.equal(extended.end, '2026-12-01');
    assert.equal(extended.days.length, 62);
    assert.deepEqual([day(extended, '2026-12-01').sales, day(extended, '2026-12-01').lots, day(extended, '2026-12-01').signatures], [1, 1, 1]);
    assert.equal(day(extended, '2026-12-01').records.find(record => record.sales > 0).company, group.records[0].company);
    assert.deepEqual(extended.afterWindow.map(item => [item.order, item.day]), [[fake(24), '2026-12-16']]);

    await db.exec('RESET ROLE');
    await order(27, lateDecember);
    await lot(11, 27, lateDecember);
    await signature(27, lateDecember, [11]);
    await order(28, closed);
    await lot(12, 28, closed);
    await reportAsOf('2026-12-14T12:00:00Z');
    await db.exec('SET ROLE authenticated');
    assert.equal((await read()).end, '2026-12-01');
    await db.exec('RESET ROLE');
    await reportAsOf('2026-12-20T12:00:00Z');
    await db.exec('SET ROLE authenticated');
    const throughDeadline = await read();
    assert.equal(throughDeadline.end, '2026-12-15');
    assert.equal(throughDeadline.days.length, 76);
    assert.deepEqual(day(throughDeadline, '2026-12-15').records.map(record => record.order), [fake(27)]);
    assert.deepEqual([day(throughDeadline, '2026-12-15').sales, day(throughDeadline, '2026-12-15').lots, day(throughDeadline, '2026-12-15').signatures], [1, 1, 1]);
    assert.equal(day(throughDeadline, '2026-12-16'), undefined);
    assert.deepEqual([throughDeadline.days.reduce((sum, row) => sum + row.sales, 0),
      throughDeadline.days.reduce((sum, row) => sum + row.lots, 0),
      throughDeadline.days.reduce((sum, row) => sum + row.signatures, 0)], [6, 8, 3]);
    console.log('Histórico da Renovação aprovado em São Paulo: corte inclusivo de 15/12, horizonte por movimento, etapa, vínculo, assinatura e pós-período.');
  } finally {
    await db.close();
  }
}
run().catch((err) => { console.error(err); process.exitCode = 1; });
