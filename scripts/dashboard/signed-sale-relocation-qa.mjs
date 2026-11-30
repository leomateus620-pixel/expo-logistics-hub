// Run against the disposable gastronomy_qa fixture with the Stallonne catalog installed.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import postgres from 'postgres';

const db = postgres({ host: '127.0.0.1', port: Number(process.env.GASTRONOMY_QA_PORT || 55438),
  database: 'gastronomy_qa', user: 'postgres', max: 1, onnotice: () => {} });
const read = path => readFile(new URL('../../' + path, import.meta.url), 'utf8');
const migration = await read('supabase/migrations/20261130170000_signed_sale_relocation.sql');
const repair = await read('supabase/migrations/20261130170100_botas_postal_p13.sql');
const cancel = await read('drizzle/migrations/0031_cancel_signed_sale_items.sql');
const target = '9784d08a-4bdd-4a25-90b3-9b9fb740061c';
const seller = '00000000-0000-4000-a000-000000000010';
const tested = new Error('rollback disposable test');
try {
  await db.begin(async tx => {
    assert.equal((await tx`SELECT count(*)::int AS n FROM map_projects WHERE name='Fenasoja 2028 QA'`)[0].n,1);
    await tx.unsafe(cancel);
    await tx.unsafe(migration);
    await tx.unsafe(`
      INSERT INTO map_entities(id,project_id,layer_id,public_identifier,name,classification)
      SELECT 'e8e160bb-bed0-4c88-8dbd-cfb4db54c211',project_id,layer_id,'B5','Pavilhão 13','PAVILION'
      FROM map_entities WHERE public_identifier='B1';
      INSERT INTO map_entities(project_id,layer_id,parent_entity_id,public_identifier,name,classification,is_sellable)
      SELECT project_id,layer_id,id,'B5-M'||lpad(n::text,3,'0'),'Módulo '||n,'INTERNAL_STAND',true FROM map_entities
      CROSS JOIN unnest(ARRAY[43,44,45,46,96,97,98,99]) n WHERE public_identifier='B5';
      INSERT INTO commercial_lots(project_id,entity_id,public_identifier,display_name,block,lot_number,status,official_area_sqm,area_validation_status)
      SELECT project_id,id,public_identifier,name,'P13',substring(name from '[0-9]+$'),
        CASE WHEN name IN ('Módulo 43','Módulo 44','Módulo 45','Módulo 46') THEN 'SOLD' ELSE 'AVAILABLE' END,3,'VALIDATED'
      FROM map_entities WHERE parent_entity_id='e8e160bb-bed0-4c88-8dbd-cfb4db54c211';
      INSERT INTO commercial_price_rules(project_id,stage,scope_type,pavilion_identifier,price_per_sqm,priority,label)
      SELECT project_id,stage,'PAVILION','P13',776,10,'QA' FROM map_entities CROSS JOIN unnest(ARRAY['RENOVACAO','SEGUNDA_ETAPA']) stage WHERE public_identifier='B5';
      INSERT INTO lot_sale_orders(id,project_id,buyer_name,stage,official_area_total,negotiated_total,spaces_subtotal,fees_total,
        payment_type,installment_count,payment_method,salesperson_user_id,idempotency_key)
      SELECT '${target}',project_id,'BOTAS POSTAL','RENOVACAO',12,9419,9312,107,'INSTALLMENTS',17,'BOLETO_PARCELADO','${seller}','qa-relocation'
      FROM map_entities WHERE public_identifier='B5';
      INSERT INTO lot_sales(lot_id,buyer_name,negotiated_value,sale_date,salesperson_user_id,salesperson_name,created_at)
      SELECT id,'BOTAS POSTAL',2328,'2026-10-06','${seller}','QA','2026-10-06' FROM commercial_lots WHERE block='P13' AND status='SOLD';
      INSERT INTO lot_sale_order_items(order_id,lot_id,public_identifier,official_area_snapshot,price_per_sqm_snapshot,
        pricing_stage,item_total,original_status,sale_id,contract_state,signed_at,signed_by)
      SELECT '${target}',l.id,l.public_identifier,3,776,'RENOVACAO',2328,'AVAILABLE',s.id,'SIGNED','2026-10-13','${seller}'
      FROM commercial_lots l JOIN lot_sales s ON s.lot_id=l.id WHERE l.block='P13';
      -- Older cancellations timestamped the item but only marked the sale REVERTED.
      WITH earlier AS (
        INSERT INTO lot_sales(lot_id,buyer_name,negotiated_value,sale_date,salesperson_user_id,salesperson_name,status,created_at)
        SELECT id,'Anterior',2328,'2026-10-01','${seller}','QA','REVERTED','2026-10-01' FROM commercial_lots WHERE block='P13' AND lot_number='43'
        RETURNING id,lot_id
      ) INSERT INTO lot_sale_order_items(order_id,lot_id,public_identifier,official_area_snapshot,price_per_sqm_snapshot,
        pricing_stage,item_total,original_status,sale_id,contract_state,cancelled_at)
        SELECT '${target}',lot_id,'B5-M043',3,776,'RENOVACAO',2328,'AVAILABLE',id,'CANCELLED','2026-10-05' FROM earlier;
      INSERT INTO lot_contracts(id,lot_id,created_by,created_at)
      SELECT CASE lot_number WHEN '43' THEN '1b58b7da-a4fc-4709-8524-6eea5fd33c0b'::uuid
        ELSE '608332f0-0816-4cef-a0c2-9b84a2a7cf4b'::uuid END,id,'${seller}','2026-11-01' FROM commercial_lots WHERE block='P13' AND lot_number IN ('43','44');
      INSERT INTO lot_sale_installments(order_id,installment_number,due_date,amount,payment_status)
      SELECT '${target}',n,date '2026-12-05'+(n-1)*interval '1 month',CASE WHEN n<=15 THEN 554.06 ELSE 554.05 END,
        CASE WHEN n=1 THEN 'PAID' ELSE 'PENDING' END FROM generate_series(1,17) n;
    `);
    const [state] = await tx`SELECT id,updated_at::text AS version FROM lot_sale_orders WHERE id=${target}`;
    const [pair] = await tx`SELECT jsonb_build_array(jsonb_build_object('item_id',i.id,'lot_id',d.id))::text pairs
      FROM lot_sale_order_items i JOIN commercial_lots s ON s.id=i.lot_id CROSS JOIN commercial_lots d
      WHERE i.order_id=${target} AND s.lot_number='43' AND d.block='P13' AND d.lot_number='96'`;
    const move = (sub,version) => sub.unsafe('SELECT revise_sale_order_items($1,$2::text::jsonb,$3::text::timestamptz,$4)',[target,pair.pairs,version,'QA']);
    await assert.rejects(tx.savepoint(async sub => { await sub.unsafe('SET LOCAL ROLE authenticated'); await move(sub,state.version); }), /MAP_PERMISSION_DENIED/);
    await assert.rejects(tx.savepoint(async sub => {
      await sub.unsafe("UPDATE commercial_lots SET status='RESERVED' WHERE block='P13' AND lot_number='97'");
      await sub.unsafe(repair);
    }), /BOTAS_MODULES_CHANGED/);
    await assert.rejects(tx.savepoint(async sub => {
      await sub.unsafe(`SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='${seller}'`);
      await move(sub,'2000-01-01');
    }), /ORDER_CHANGED/);
    await assert.rejects(tx.savepoint(async sub => {
      await sub.unsafe(`SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='${seller}'`);
      await move(sub,state.version); throw tested;
    }), e => e === tested);
    await tx.unsafe(repair);
    await tx.unsafe(repair);
    assert.equal((await tx`SELECT count(*)::int n FROM lot_sale_order_revisions WHERE order_id=${target}`)[0].n,1);
    const [{version,ids}] = await tx`SELECT o.updated_at::text AS version,array_agg(i.id)::text AS ids FROM lot_sale_orders o
      JOIN lot_sale_order_items i ON i.order_id=o.id WHERE o.id=${target} AND i.contract_state='SIGNED' GROUP BY o.id`;
    const [file] = await tx`INSERT INTO lot_contracts(order_id,scope,created_by) VALUES(${target},'ORDER_ITEMS',${seller}) RETURNING id`;
    await tx.unsafe(`SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub"='${seller}'`);
    await tx`SELECT archive_sale_contract(${target},${file.id},1)`;
    const [detail] = await tx`SELECT get_commercial_sale_order_detail(${target},NULL) AS d`;
    assert.equal(detail.d.contracts.filter(c => c.isActive === false).length,3);
    await tx.unsafe('SELECT cancel_sale_order_items($1,$2::uuid[],$3,$4::text::timestamptz)',[target,ids,'QA',version]);
    const [schedule] = await tx`SELECT count(*) FILTER(WHERE payment_status='PAID')::int paid,
      count(*) FILTER(WHERE payment_status='CANCELLED')::int cancelled FROM lot_sale_installments WHERE order_id=${target}`;
    assert.deepEqual({...schedule},{paid:1,cancelled:16});
    throw tested;
  });
} catch (e) { if (e !== tested) throw e; }
finally { await db.end(); }
console.log('Verified signed relocation, conflicts, permissions, archived contracts, replay, cancellation and installments.');
