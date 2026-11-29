// Run with NODE_PATH pointing to an installation of @electric-sql/pglite.
// Disposable in-memory PostgreSQL, no application credentials or database URL.
const { PGlite } = require('@electric-sql/pglite');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const project = '0538d132-34dd-4347-a33c-526edac7339c';
const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
async function main() {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.viewer',true),'')::uuid $$;
      CREATE TABLE map_projects(id uuid,org_id uuid,is_archived boolean default false);
      CREATE TABLE org_members(user_id uuid,org_id uuid,is_active boolean,role text);
      CREATE TABLE user_capabilities(user_id uuid,org_id uuid,capability text);
      CREATE TABLE map_segments(id uuid,project_id uuid,slug text,is_active boolean default true);
      CREATE TABLE map_entities(id uuid,project_id uuid,parent_entity_id uuid,segment_id uuid,classification text,metadata jsonb default '{}',is_archived boolean default false);
      CREATE TABLE commercial_lots(id uuid,entity_id uuid,project_id uuid,status text,created_at timestamptz,archived_at timestamptz,is_covered boolean default false,
        commercial_unit text default 'SQUARE_METER',commercial_package_role text,cession_id uuid);
      CREATE TABLE lot_sale_orders(id uuid,project_id uuid,exhibitor_id uuid,buyer_trade_name text,buyer_name text,created_at timestamptz,status text default 'CONFIRMED');
      CREATE TABLE lot_sales(id uuid,lot_id uuid,created_at timestamptz,status text,reverted_at timestamptz);
      CREATE TABLE lot_sale_order_items(id uuid,lot_id uuid,sale_id uuid,order_id uuid,contract_state text,signed_at timestamptz,cancelled_at timestamptz,created_at timestamptz);
      CREATE TABLE map_activity_logs(id uuid default gen_random_uuid(),project_id uuid,lot_id uuid,action text,created_at timestamptz,after_state jsonb,before_state jsonb);
      CREATE TABLE lot_status_history(lot_id uuid,changed_at timestamptz,new_status text);
      CREATE TABLE map_entity_geometries(id uuid,entity_id uuid,project_id uuid,version int,geometry jsonb,elevation numeric,extrusion_height numeric,
        created_at timestamptz,updated_at timestamptz,is_current boolean);
      CREATE TABLE map_geometry_versions(geometry_id uuid,entity_id uuid,project_id uuid,version int,geometry jsonb,elevation numeric,extrusion_height numeric,
        created_at timestamptz,superseded_at timestamptz);
      CREATE TABLE commercial_signature_completions(order_id uuid,project_id uuid,item_ids uuid[],registered_at timestamptz,completed_at timestamptz,cycle int);
      CREATE FUNCTION commercial_buyer_display_name(text,text) RETURNS text LANGUAGE sql AS $$ SELECT coalesce($1,$2) $$;
    `);
    const sql = readFileSync(
      new URL('../../supabase/migrations/20261128130000_commercial_timeline.sql', 'file://' + __filename),
      'utf8',
    );
    await db.exec(sql);
    const read = async (pr = project) =>
      (await db.query('select commercial_map_timeline($1) payload', [pr])).rows[0].payload;
    const denied = (action) => assert.rejects(action, (e) => e.code === '42501');
    const org = id(1),
      viewer = id(2);
    await db.query('insert into map_projects(id,org_id) values ($1,$2)', [project, org]);
    await db.exec('SET ROLE anon');
    await denied(() => read());
    await db.exec('SET ROLE authenticated');
    await denied(() => read());
    await db.query("select set_config('test.viewer',$1,false)", [viewer]);
    await denied(() => read());
    await db.exec('RESET ROLE');
    await db.query("insert into org_members values ($1,$2,true,'operador')", [viewer, org]);
    await db.query(
      "insert into user_capabilities values ($1,$2,'restricted_scope'),($1,$2,'exporural_access')",
      [viewer, org],
    );
    await denied(() => read());
    await db.query("insert into user_capabilities values ($1,$2,'map.view')", [viewer, org]);
    await denied(() => read(id(111)));
    assert.equal((await read()).firstAt, null);
    for (const [n, slug] of [
      'espaco-automovel',
      'industria-comercio-servicos',
      'exporural',
      'gastronomia',
    ].entries()) {
      await db.query('insert into map_segments(id,project_id,slug) values ($1,$2,$3)', [
        id(10 + n),
        project,
        slug,
      ]);
    }
    const born = '2020-01-01T12:00Z',
      open = '2020-01-02T02:59Z',
      partial = '2020-01-02T03:01Z',
      complete = '2020-01-05T14:00Z';
    for (let n = 0; n < 12; n++) {
      const seg = n === 9 ? 13 : n === 2 ? 11 : 10;
      await db.query('insert into map_entities(id,project_id,segment_id,classification) values ($1,$2,$3,$4)', [
        id(100 + n),
        project,
        id(seg),
        n === 8 ? 'INTERNAL_STAND' : 'SELLABLE_LOT',
      ]);
      await db.query(
        'insert into commercial_lots(id,entity_id,project_id,status,created_at,commercial_unit,cession_id) values ($1,$2,$3,$4,$5,$6,$7)',
        [
          id(200 + n),
          id(100 + n),
          project,
          n === 6 ? 'UNAVAILABLE' : n === 7 ? 'BLOCKED' : 'SOLD',
          born,
          n === 10 ? 'FIXED_PACKAGE' : 'SQUARE_METER',
          n === 6 ? id(3) : null,
        ],
      );
    }
    await db.query('insert into lot_sale_orders values ($1,$2,$3,$4,$4)', [
      id(300),
      project,
      id(400),
      'Expositor sintético',
    ]);
    for (const n of [0, 1, 2, 3, 8, 9, 10]) {
      await db.query('insert into lot_sales values ($1,$2,$3,$4,null)', [
        id(500 + n),
        id(200 + n),
        open,
        'CONFIRMED',
      ]);
      await db.query("insert into lot_sale_order_items values ($1,$2,$3,$4,'SIGNED',$5,null)", [
        id(600 + n),
        id(200 + n),
        id(500 + n),
        id(300),
        n === 0 ? partial : complete,
      ]);
      for (const [action, at, detail] of [
        ['LOT_SALE_OPEN', open, { status: 'SALE_OPEN', sale_order_id: id(300) }],
        ['LOT_SALE_CONFIRMED', n === 0 ? partial : complete, { item_id: id(600 + n) }],
      ])
        await db.query(
          'insert into map_activity_logs(project_id,lot_id,action,created_at,after_state) values ($1,$2,$3,$4,$5)',
          [project, id(200 + n), action, at, JSON.stringify(detail)],
        );
    }
    await db.query('insert into commercial_signature_completions values($1,$2,$3,$4,$5,1)', [
      id(300),
      project,
      [0, 1, 2, 3, 8, 9, 10].map((n) => id(600 + n)),
      open,
      complete,
    ]);
    await db.query("insert into lot_sales values ($1,$2,$3,'CONFIRMED',null)", [id(505), id(205), born]);
    await db.query(
      "insert into map_activity_logs(project_id,lot_id,action,created_at) values($1,$2,'SPACE_CEDED',$3)",
      [project, id(206), complete],
    );
    await db.query("insert into lot_status_history values ($1,$2,'UNAVAILABLE')", [id(206), complete]);
    await db.query(
      "insert into map_activity_logs(project_id,action,created_at,after_state,before_state) values($1,'SALE_EXHIBITOR_EDITED',$2,$3,$4)",
      [
        project,
        '2020-01-04T12:00Z',
        JSON.stringify({ order_id: id(300), phone: 'NEVER_EXPOSE' }),
        JSON.stringify({ buyer_name: 'Nome anterior', document_number: 'NEVER_EXPOSE' }),
      ],
    );
    const geom = JSON.stringify({
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
    });
    await db.query('insert into map_geometry_versions values($1,$2,$3,1,$4,0,.1,$5,$6)', [
      id(700),
      id(100),
      project,
      geom,
      born,
      complete,
    ]);
    await db.query('insert into map_entity_geometries values($1,$2,$3,2,$4,0,.1,$5,$6,true)', [
      id(700),
      id(100),
      project,
      geom,
      born,
      complete,
    ]);
    await db.exec('SET ROLE authenticated');
    const p = await read();
    assert.equal(Date.parse(p.firstAt), Date.parse(open));
    assert.equal(p.undatedSales, 1);
    assert.equal(p.unverifiedCompletions, 1);
    assert.equal(p.lots.length, 9);
    assert.deepEqual(
      [...new Set(p.events.map((e) => e.lot))].sort(),
      [0, 1, 2, 3].map((n) => id(200 + n)),
    );
    assert.equal(new Set(p.events.filter((e) => e.kind === 'completed').map((e) => e.order)).size, 1);
    assert.equal(p.events.filter((e) => e.kind === 'signed').length, 4);
    assert.equal(p.events.find((e) => e.kind === 'open').name, 'Nome anterior');
    assert.equal(p.events.find((e) => e.kind === 'completed').name, 'Expositor sintético');
    assert.ok(!JSON.stringify(p).includes('NEVER_EXPOSE'));
    assert.equal(p.states.find((s) => s.lot === id(206)).status, 'CEDED');
    assert.equal(p.lots.find((l) => l.id === id(211)).conflict, true);
    assert.deepEqual(
      p.shapes.map((s) => Date.parse(s.since)),
      [Date.parse(born), Date.parse(complete)],
    );
    await db.exec('RESET ROLE');
    await db.query('update org_members set is_active=false');
    await denied(() => read());
    console.log('OK · RPC, privilégios, recorte, datas, versões da planta e reconciliação');
  } finally {
    await db.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
