import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Uses the isolated PostgreSQL roles, sales, opaque test tokens and cadastral
// fixtures from public-map-sold-companies-db-qa. Never run against a live URL.
export async function verifyPark({
  db,
  id,
  inventory,
  detail,
  asOwner,
  migration,
  value,
  rural,
  industry,
  auto,
  pavilion,
}) {
  await asOwner(`
    UPDATE public_map_links SET revoked_at=null, expires_at=null;
    UPDATE public_map_links SET scope_kind='SEGMENT_EXTERNAL',scope_key='industria-comercio-servicos' WHERE slug='${industry}';
    ALTER TABLE commercial_lots ADD commercial_unit text DEFAULT 'SQUARE_METER',ADD commercial_package_role text,
      ADD commercial_package_principal_lot_id uuid, ADD commercial_package_reconciliation_pending boolean, ADD cession_id uuid;
    ALTER TABLE lot_sale_orders ADD logo_path text;
    CREATE SCHEMA storage;
    CREATE TABLE storage.objects(bucket_id text, name text, metadata jsonb, user_metadata jsonb,
      PRIMARY KEY (bucket_id,name));
    CREATE TABLE commercial_space_cessions(id uuid PRIMARY KEY,beneficiary text,purpose text,marker boolean);
    UPDATE map_entities SET classification='SELLABLE_LOT',metadata=metadata || '{"privatePath":"SENTINEL/path","invoiceId":"SENTINEL-invoice"}',
      description='SENTINEL-private-description';
    UPDATE map_entities SET classification='PAVILION' WHERE id='${id(204)}';
    UPDATE map_entities SET classification='INTERNAL_STAND' WHERE parent_entity_id='${id(204)}';
    INSERT INTO map_entity_geometries(id,entity_id,geometry,extrusion_height,version)
      SELECT gen_random_uuid(),id,'{"private":"SENTINEL","coordinates":[[[0,0],[1,0],[1,1],[0,0]]]}',1,1 FROM map_entities;
    UPDATE lot_sales SET document_number='SENTINEL-tax';
    UPDATE lot_sale_orders SET logo_path='SENTINEL/private.webp';
  `);
  const packageSql = await migration('20261127150000_commercial_stallonne_package.sql');
  await asOwner(
    packageSql.slice(
      packageSql.indexOf('CREATE FUNCTION app_private.public_map_package_projection'),
      packageSql.indexOf('CREATE OR REPLACE FUNCTION public.public_map_inventory('),
    ),
  );
  const cession = await migration('20261128120000_commercial_space_cessions.sql');
  await asOwner(
    cession.slice(
      cession.indexOf('CREATE OR REPLACE FUNCTION app_private.public_cession_projection'),
      cession.indexOf('CREATE OR REPLACE FUNCTION public.register_commercial_sale_order_checked'),
    ),
  );
  const dedicated = await Promise.all([rural, industry, auto, pavilion].map((slug) => inventory(slug)));
  const originalDetail = await detail(14, pavilion);
  await asOwner(await migration('20261130200000_public_park.sql'));
  await asOwner(await migration('20261130200100_public_park_review.sql'));
  await asOwner(await migration('20261130200200_public_park_revision_filter.sql'));
  await asOwner(await migration('20261130214000_public_park_logo_preview.sql'));
  await asOwner(`INSERT INTO app_private.park_publication(project_id) VALUES ('${id(100)}');
    INSERT INTO app_private.park_scopes(slug,link_id,pavilion_id,approved_lots,active)
    SELECT k.slug,k.id,CASE WHEN k.slug='${pavilion}' THEN '${id(204)}'::uuid END,
      array(SELECT l.id FROM commercial_lots l JOIN public_map_scope_entity_ids(k.id) m USING(entity_id)),true FROM public_map_links k`);
  const list = (view = null) => value('SELECT public_park_inventory($1,null) value', [view]);
  const manifest = (view = null) => value('SELECT public_park_manifest($1) value', [view]);
  const sheet = (slug, n) => value('SELECT public_park_lot($1,$2) value', [slug, id(n)]);
  const published = () => value('SELECT public_park_is_published() value');
  assert.equal(await published(), false);
  await assert.rejects(() => list(), /PARK_UNAVAILABLE/);
  await asOwner('UPDATE app_private.park_publication SET active=true');
  assert.equal(await published(), true);
  const exterior = await list();
  assert.equal(new Set(exterior.map((l) => l.id)).size, exterior.length);
  assert(!exterior.some((l) => l.id === id(14) || l.id === id(15)));
  assert(exterior.some((l) => l.id === id(17)));
  assert(!(await manifest()).scopes.includes('pavilhao-7'));
  const inside = await list(pavilion);
  assert.deepEqual(
    inside.map((l) => l.id),
    [id(14)],
  );
  await assert.rejects(() => sheet(rural, 14), /PARK_UNAVAILABLE/);
  await assert.rejects(() => sheet(null, 14), /PARK_UNAVAILABLE/);
  const dto = await sheet(rural, 4);
  assert.equal(dto.buyerTradeName, 'Revenda');
  assert(!('logoWebp' in dto));
  // A 96 x 96 solid raster, captured from a real canvas encoder.
  const logo = 'UklGRlIAAABXRUJQVlA4IEYAAACwBACdASpgAGAAPm02mUmkIyKhIOgAgA2JaQAACCWuTzwSq+XuNPeTfTp06dHAAP7vdtab1/+N/fV5VFtVEcnHqOAAAAAA';
  await asOwner(`INSERT INTO storage.objects VALUES ('commercial-sale-logos','SENTINEL/private.webp',
    '{"mimetype":"image/webp","original_filename":"SENTINEL.pdf"}','{"other":"SENTINEL-private","park_preview_webp":"${logo}"}')`);
  assert.equal((await sheet(rural, 1)).logoWebp, logo);
  assert(!(await list()).some((l) => 'logoWebp' in l));
  assert(!JSON.stringify(await sheet(rural, 1)).includes('SENTINEL'));
  assert(!('logoWebp' in (await sheet(rural, 4)))); // Resale without the original order.
  await assert.rejects(() => sheet(pavilion, 1), /PARK_UNAVAILABLE/);
  await asOwner(`INSERT INTO lot_sale_order_items(id,order_id,lot_id,sale_id,contract_state)
    VALUES ('${id(972)}','${id(400)}','${id(14)}','${id(514)}','SIGNED')`);
  assert.equal((await sheet(pavilion, 14)).logoWebp, logo);
  await asOwner(`DELETE FROM lot_sale_order_items WHERE id='${id(972)}'`);
  await assert.rejects(() => db.exec('SELECT * FROM storage.objects'), /permission denied/);
  const withTrailingData = Buffer.concat([Buffer.from(logo,'base64'), Buffer.from('SENTINEL')]).toString('base64');
  await asOwner(`UPDATE storage.objects SET user_metadata=jsonb_build_object('park_preview_webp','${withTrailingData}')`);
  assert(!('logoWebp' in (await sheet(rural, 1))));
  await asOwner(`UPDATE storage.objects SET user_metadata=jsonb_build_object('park_preview_webp','${logo}')`);
  const shapes = await value('SELECT public_park_geometry() value');
  const payload = JSON.stringify([exterior, inside, dto, shapes, await manifest()]);
  assert(
    !/SENTINEL|document_number|negotiated_value|private-document|private-1.pdf|synthetic-public-map-token/.test(
      payload,
    ),
  );
  assert(exterior.every((l) => !('pricing' in l) && !('infrastructure' in l)));
  assert(shapes.every((s) => !('metadata' in s) && !('description' in s)));
  await assert.rejects(() => db.exec('SELECT public_park_logo_object(null,null)'), /permission denied/);
  await assert.rejects(() => db.exec('SELECT * FROM app_private.park_scopes'), /permission denied/);
  await db.query('SELECT public_park_track(null,$1)', ['visit']);
  await db.query('SELECT public_park_track(null,$1)', ['SENTINEL']);
  // Finance owns the sale and confirmation. A change on its canonical lot
  // immediately changes the public revision, list and sheet, never the layout.
  for (const [scope, n] of [
    [rural, 1],
    [industry, 8],
    [auto, 17],
    [pavilion, 14],
  ]) {
    const view = scope === pavilion ? pavilion : null;
    const rows = await list(scope),
      lot = rows.find((l) => l.id === id(n)) ?? rows[0];
    const baseline = await manifest(view);
    await db.exec('RESET ROLE');
    const status = (await db.query('SELECT status FROM commercial_lots WHERE id=$1', [lot.id])).rows[0].status;
    const target = status === 'SOLD' ? 'AVAILABLE' : 'SOLD';
    await db.query('UPDATE commercial_lots SET status=$1 WHERE id=$2', [target, lot.id]);
    await db.exec('SET ROLE anon');
    const updated = await manifest(view);
    assert.notEqual(updated.revision, baseline.revision);
    assert.equal(updated.access, baseline.access);
    assert.equal(updated.geometry, baseline.geometry);
    assert.equal((await list(view)).find((l) => l.id === lot.id).availability, target);
    assert.equal((await value('SELECT public_park_inventory($1,$2) value', [scope, lot.id])).availability, target);
    await db.exec('RESET ROLE');
    await db.query('UPDATE commercial_lots SET status=$1 WHERE id=$2', [status, lot.id]);
    await db.exec('SET ROLE anon');
  }
  const interiorShapes = await value('SELECT public_park_geometry($1) value', [pavilion]);
  assert(interiorShapes.every((s) => s.roof === pavilion || s.parent === id(204)));
  assert(!shapes.some((s) => s.kind === 'INTERNAL_STAND'));
  await assert.rejects(() => value('SELECT public_park_geometry($1) value', ['pavilhao-7']), /PARK_UNAVAILABLE/);
  await asOwner(`INSERT INTO commercial_space_cessions VALUES ('${id(900)}','Cooperativa pública','Apoio',true);
    UPDATE commercial_lots SET cession_id='${id(900)}' WHERE id='${id(1)}';`);
  const ceded = await sheet(rural, 1);
  assert.equal(ceded.cession.beneficiary, 'Cooperativa pública');
  assert.equal(ceded.pricing.resolutionStatus, 'EXCLUIDO');
  assert.equal(ceded.pricing.renovacaoTotal, 0);
  assert(!ceded.buyerTradeName);
  assert(!('logoWebp' in ceded));
  await asOwner(`UPDATE commercial_lots SET cession_id=null WHERE id='${id(1)}';
    UPDATE commercial_lots SET commercial_package_role='PRINCIPAL',commercial_package_reconciliation_pending=true WHERE id='${id(1)}';
    UPDATE commercial_lots SET commercial_package_role='COMPONENT',commercial_package_principal_lot_id='${id(1)}' WHERE id='${id(2)}';`);
  const included = await sheet(rural, 2);
  assert.equal(included.packagePrincipalLotId, id(1));
  assert.equal(included.buyerIdentityEligible, false);
  assert.equal(included.buyerTradeName, null);
  assert(!('logoWebp' in included));
  assert.equal(included.pricing.resolutionStatus, 'SEM_REGRA');
  assert.equal(included.packageReconciliationPending, true);
  await asOwner(`UPDATE commercial_lots SET commercial_package_role=null,commercial_package_principal_lot_id=null,
    commercial_package_reconciliation_pending=null WHERE id IN ('${id(1)}','${id(2)}')`);
  // Removing a consented UUID changes the access revision even at equal size.
  const before = await manifest();
  await asOwner(
    `UPDATE app_private.park_scopes SET approved_lots=array_remove(approved_lots,'${id(1)}'::uuid) WHERE slug='${rural}'`,
  );
  assert.notEqual((await manifest()).access, before.access);
  await assert.rejects(() => sheet(rural, 1), /PARK_UNAVAILABLE/);
  assert(!(await list()).some((l) => l.id === id(1)));
  // Intentional overlap: the explicit vehicle entity list wins in BOTH the
  // union and single-scope detail. Revoking its dedicated link removes that grant.
  await asOwner(`UPDATE public_map_links SET scope_entity_ids=array_append(scope_entity_ids,'${id(1002)}'::uuid) WHERE slug='${auto}';
    UPDATE app_private.park_scopes SET approved_lots=array_append(approved_lots,'${id(2)}'::uuid) WHERE slug='${auto}'`);
  assert.equal((await list()).find((l) => l.id === id(2)).scope, auto);
  await assert.rejects(() => sheet(rural, 2), /PARK_UNAVAILABLE/);
  await asOwner(`UPDATE public_map_links SET revoked_at=now() WHERE slug='${auto}'`);
  assert(!(await manifest()).scopes.includes(auto));
  await assert.rejects(() => list(auto), /PARK_UNAVAILABLE/);
  assert.equal((await list()).find((l) => l.id === id(2)).scope, rural);
  await asOwner(`UPDATE public_map_links SET revoked_at=null,scope_entity_ids=array_remove(scope_entity_ids,'${id(1002)}'::uuid) WHERE slug='${auto}';
    UPDATE app_private.park_scopes SET active=false WHERE slug='${pavilion}'`);
  assert.equal((await manifest(pavilion)).allowed, false);
  await assert.rejects(() => sheet(pavilion, 14), /PARK_UNAVAILABLE/);
  const context = await value('SELECT public_park_geometry() value');
  assert(!context.some((s) => s.roof === pavilion));
  await asOwner('UPDATE app_private.park_publication SET active=false');
  assert.equal(await published(), false);
  await assert.rejects(() => manifest(), /PARK_UNAVAILABLE/);
  assert.deepEqual(await Promise.all([rural, industry, auto, pavilion].map((slug) => inventory(slug))), dedicated);
  assert.deepEqual(await detail(14, pavilion), originalDetail);
  await asOwner(`
    UPDATE app_private.park_publication SET active=true;
    UPDATE app_private.park_scopes SET active=true;
    CREATE OR REPLACE VIEW commercial_lot_pricing_2028 AS
    SELECT id AS lot_id, entity_id, 100::numeric AS renovacao_price_per_sqm,100::numeric AS renovacao_total,
      'Synthetic'::text AS renovacao_rule_label,110::numeric AS segunda_price_per_sqm,110::numeric AS segunda_total,
      'Synthetic'::text AS segunda_rule_label,'OK'::text AS resolution_status,null::text AS pavilion FROM commercial_lots;
    UPDATE app_private.park_scopes SET approved_lots=array_append(approved_lots,'${id(1)}'::uuid) WHERE slug='${rural}';
    UPDATE map_entities SET classification='SELLABLE_LOT' WHERE id='${id(1016)}';
  `);
  await asOwner(await migration('20261201210000_public_park_commercial_projection.sql'));

  const candidate = await list(rural);
  assert(candidate.length > 1);
  assert(candidate.every((l) => !('pricing' in l) && !('infrastructure' in l)));
  const lotByNumber = (n) => candidate.find(l => l.publicIdentifier === 'Fixture ' + n);
  const publicSheet = (lot) => value('SELECT public_park_lot($1,$2) value', [lot.scope, lot.id]);
  const sold = lotByNumber(1);
  const soldInfo = await publicSheet(sold);
  assert.notEqual(sold.id, id(1));
  assert.notEqual(sold.entityId, id(1001));
  assert(soldInfo.buyerTradeName && soldInfo.logoWebp === logo);
  assert(!(await publicSheet(lotByNumber(2))).pricing);
  assert(!(await detail(1)).pricing);
  assert(!('buyerTradeName' in (await publicSheet(lotByNumber(13)))));
  await assert.rejects(() => sheet(rural, 1), /PARK_UNAVAILABLE/);
  const alt = await value('SELECT public_park_inventory($1,$2) value', [sold.scope, sold.id]);
  assert.equal(alt.pricing, undefined);
  assert.deepEqual((await value('SELECT public_park_geometry() value')).find(s => s.id === sold.entityId)?.kind, 'SELLABLE_LOT');
  assert.equal((await value('SELECT public_park_marks() value'))[sold.buyerGroupKey], logo);
  const beforeOffer = (await manifest()).revision;
  const market = lotByNumber(16);
  assert.deepEqual((await publicSheet(market)).pricing, { resolutionStatus:'OK', segundaTotal:110, segundaPricePerSqm:110 });
  assert.deepEqual((await detail(16)).pricing, (await publicSheet(market)).pricing);
  const commercialBefore = await inventory();
  assert(commercialBefore.lots.every(l => l.pricing == null || (l.availability === 'AVAILABLE' && !('renovacaoTotal' in l.pricing))));
  await asOwner(`UPDATE commercial_lots SET status='SOLD' WHERE id='${id(16)}'`);
  assert.notEqual((await manifest()).revision, beforeOffer);
  assert.equal((await publicSheet(market)).pricing, undefined);
  assert.equal((await detail(16)).pricing, undefined);
  await asOwner(`UPDATE commercial_lots SET cession_id='${id(900)}',status='UNAVAILABLE' WHERE id='${id(1)}'`);
  const assignment = await publicSheet(sold);
  assert.equal(assignment.availability, 'UNAVAILABLE');
  assert(assignment.cession && !assignment.pricing && !assignment.buyerTradeName);
  assert.equal((await detail(1)).pricing, undefined);
  await assert.rejects(() => db.exec(`SELECT app_private.public_map_inventory('${rural}','unused')`), /permission denied/);

  await asOwner(`CREATE OR REPLACE FUNCTION public.public_map_require_manager(_org_id uuid) RETURNS void LANGUAGE plpgsql AS $$
  BEGIN IF current_setting('test.qr_manager', true) IS DISTINCT FROM 'yes' THEN
    RAISE EXCEPTION 'PUBLIC_MAP_FORBIDDEN' USING ERRCODE='42501'; END IF; END $$;`);
  await asOwner(await migration('20261201210100_public_park_qr.sql'));
  await assert.rejects(() => value('SELECT park_qr_current() value'), /permission denied/);
  const resolveQr = (code) => value('SELECT public_park_qr_resolve($1) value', [code]);
  assert.equal(await resolveQr('invalid'), null);
  await db.exec('RESET ROLE; SET ROLE authenticated');
  const current = () => value('SELECT park_qr_current() value');
  const issue = (previous) => value('SELECT park_qr_issue($1) value', [previous]);
  await assert.rejects(current, /PUBLIC_MAP_FORBIDDEN/);
  await db.exec("SELECT set_config('test.qr_manager','yes',false)");
  const first = await current();
  assert.equal(Date.parse(first.expiresAt) - Date.parse(first.issuedAt), 120 * 24 * 60 * 60 * 1000);
  assert.deepEqual(await issue(first.code), first);
  // Long-lived print QR: valid through 15 May 2028 (Brasília); the earlier code keeps its own deadline.
  await db.exec('RESET ROLE');
  await asOwner(await migration('20261207153000_public_park_qr_long_lived.sql'));
  await asOwner(await migration('20261207153000_public_park_qr_long_lived.sql').then((sql) => sql.slice(sql.indexOf('DO $$'), sql.indexOf('END $$;') + 7)));
  await db.exec("SET ROLE authenticated; SELECT set_config('test.qr_manager','yes',false)");
  const qr = await current();
  assert.notEqual(qr.code, first.code);
  assert.equal(Date.parse(qr.expiresAt), Date.parse('2028-05-16T03:00:00Z'));
  assert.deepEqual(await issue(qr.code), qr);
  assert.deepEqual(await issue(first.code), qr);
  assert.deepEqual(await current(), qr);
  assert.equal(await resolveQr(qr.code), 'active');
  assert.equal(await resolveQr(qr.code.toUpperCase()), 'active');
  assert.equal(await resolveQr(first.code), 'active');
  await db.exec(`RESET ROLE; UPDATE app_private.park_qr_codes SET issued_at=now()-interval '2880 hours 1 second',expires_at=now()-interval '1 second'; SET ROLE authenticated`);
  assert.equal(await resolveQr(qr.code), 'expired');
  assert.equal(await resolveQr(first.code), 'expired');
  const next = await issue(qr.code);
  assert.notEqual(next.code, qr.code);
  assert.equal(Date.parse(next.expiresAt) - Date.parse(next.issuedAt), 120 * 24 * 60 * 60 * 1000);
  assert.deepEqual(await issue(qr.code), next);
  assert.equal(await resolveQr(qr.code), 'expired');
  assert.equal(await resolveQr(next.code), 'active');
  await db.exec('RESET ROLE');
  assert.equal(await value('SELECT count(*)::int value FROM app_private.park_qr_codes WHERE is_current'), 1);
  await db.exec('SET ROLE anon');
  console.log(
    'Park SQL contracts passed with anonymous scopes, Second Stage only, safe buyer marks, opaque references, revision and QR lifecycle.',
  );
}
