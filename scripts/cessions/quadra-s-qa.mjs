import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import postgres from 'postgres';

const port = Number(process.env.GASTRONOMY_QA_PORT);
assert.ok(Number.isInteger(port));
const connection = {
  host: '127.0.0.1',
  port,
  database: 'gastronomy_qa',
  user: 'postgres',
  max: 1,
  onnotice() {},
};
const db = postgres(connection),
  other = postgres(connection);
const read = (name) => readFile(new URL(name, import.meta.url), 'utf8');
const migration = await read('../../supabase/migrations/20261219233000_exporural_quadras_instituicoes.sql');
const body = migration.trim().slice('BEGIN;'.length, -'COMMIT;'.length);
assert.equal(
  (await read('../../drizzle/migrations/0057_exporural_cessoes_quadra_s.sql')).trim(),
  body.trim(),
);
const geometry = JSON.parse(await read('./quadra-s-geometry.json'));
const project = '0538d132-34dd-4347-a33c-526edac7339c';
const seller = '00000000-0000-4000-a000-000000000010';
const org = '00000000-0000-4000-a000-000000000001';
const origin = 'e02f21cc-345d-4882-8dd2-a916b937ab64';
const expected = {
  '805b6580-d024-4e61-b6cd-d24f3a987bbd': ['Q-S-21', 'Q-S-22', 'Q-S-23'],
  '0fe4d599-fd7b-47af-95b7-1254cf675fae': ['Q-S-25'],
  '454792cf-b668-4fb2-9b57-0324ce60f2af': ['Q-S-27'],
  [origin]: ['Q-S-26', 'Q-V-01', 'Q-V-02', 'Q-V-03', 'Q-V-04', 'Q-V-05'],
};
const asUser = async (tx, user = seller) => {
  await tx.unsafe('SET LOCAL ROLE authenticated');
  await tx`SELECT set_config('request.jwt.claim.sub',${user},true)`;
};
const all = async (tx) =>
  (await tx`SELECT to_jsonb(l) lot FROM commercial_lots l ORDER BY id`).map((x) => x.lot);
const counts = async (tx) =>
  (
    await tx`SELECT (SELECT count(*) FROM commercial_space_cessions) ops,
 (SELECT count(*) FROM map_activity_logs) logs,(SELECT count(*) FROM lot_sale_orders) orders,
 (SELECT count(*) FROM lot_sale_installments) bills,(SELECT count(*) FROM lot_contract_versions) versions,
 pg_get_functiondef('app_private.guard_cession_assignment()'::regprocedure) guard`
  )[0];
try {
  assert.equal(
    (await db`select name from map_projects where id=${project} and org_id=${org}`)[0]?.name,
    'Fenasoja 2028 QA',
  );
  if (!(await db`SELECT 1 FROM commercial_lots WHERE public_identifier='Q-S-21'`).length) {
    await db.begin(async (tx) => {
      const [parent] = await tx`select id,layer_id from map_entities where public_identifier='QUADRA-S'`;

      await tx`INSERT INTO commercial_exhibitors(id,org_id,name,trade_name,document_number,document_normalized)
    VALUES ('504ef1ab-017b-4ec5-939a-68007c8597c9',${org},'Instituição QA','UNIJUI CAMPUS SANTA ROSA','00000000099','00000000099')`;
      for (const l of geometry) {
        assert.ok(!['Q-S-25', 'Q-S-26'].includes(l.code));
        await tx`INSERT INTO map_entities(id,project_id,layer_id,parent_entity_id,public_identifier,name,classification,is_sellable,metadata)
     VALUES(${l.entity_id},${project},${parent.layer_id},${parent.id},${l.code},${l.display_name},'SELLABLE_LOT',${l.is_sellable},'{"segmentId":"exporural"}')`;
        await tx`INSERT INTO map_entity_geometries(project_id,entity_id,geometry,elevation,extrusion_height,rotation,change_reason)
     VALUES(${project},${l.entity_id},${tx.json(l.geometry)},0,0.03,0,'QA')`;
        await tx`INSERT INTO commercial_lots(id,entity_id,project_id,public_identifier,display_name,block,lot_number,official_area_sqm)
     VALUES(${l.id},${l.entity_id},${project},${l.code},${l.display_name},'S',${l.lot_number},${l.area})`;
      }
    });
    await db.unsafe(await read('../../supabase/migrations/20261202050000_exporural_fenasoja_cessions.sql'));
  }
  const before = await all(db),
    initial = await counts(db);
  const s25 = before.find((l) => l.public_identifier === 'Q-S-25');
  assert.equal(s25.cession_id, origin);
  const noChange = async () => {
    assert.deepEqual(await all(db), before);
    assert.deepEqual(await counts(db), initial);
  };
  await db.begin(async (tx) => {
    await tx.unsafe(body);
    assert.equal((await counts(tx)).ops, '7');
    await tx.unsafe('ROLLBACK');
  });
  await noChange();
  await assert.rejects(
    db.begin(async (tx) => {
      const path = org + '/cessions/' + origin + '/qa.pdf';
      await tx`INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('map-contracts',${path},${seller},'{"size":1024,"mimetype":"application/pdf"}')`;
      await asUser(tx);
      await tx`SELECT attach_cession_contract(${origin},0,${path},'qa.pdf','application/pdf',1024)`;
      await tx`SELECT sign_cession_contract(${origin},1)`;
      await tx.unsafe('RESET ROLE');
      await tx.unsafe(body);
    }),
    /Q-S-25: vínculo/,
  );
  await noChange();
  await assert.rejects(
    db.begin((tx) =>
      tx.unsafe(
        body.replace(
          "emater constant uuid := '" + origin + "'",
          "emater constant uuid := '" + crypto.randomUUID() + "'",
        ),
      ),
    ),
    /Q-S-25: vínculo/,
  );
  await assert.rejects(
    db.begin(async (tx) => {
      await tx.unsafe(`CREATE FUNCTION pg_temp.fail_last() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'FAIL_LAST'; END$$;
     CREATE TRIGGER qa_last BEFORE UPDATE ON commercial_lots FOR EACH ROW WHEN (NEW.public_identifier='Q-S-27') EXECUTE FUNCTION pg_temp.fail_last()`);
      await tx.unsafe(body);
    }),
    /FAIL_LAST/,
  );
  await noChange();
  await db.unsafe(migration);
  const after = await all(db),
    final = await counts(db);
  assert.deepEqual(final, {
    ...initial,
    ops: '7',
    logs: String(Number(initial.logs) + 5),
  });
  for (const [op, codes] of Object.entries(expected)) {
    assert.deepEqual(
      after
        .filter((l) => l.cession_id === op)
        .map((l) => l.public_identifier)
        .sort(),
      codes,
    );
  }
  const unchanged = (rows) =>
    rows.filter((l) => !['Q-S-21', 'Q-S-22', 'Q-S-23', 'Q-S-25', 'Q-S-27'].includes(l.public_identifier));
  assert.deepEqual(unchanged(after), unchanged(before));
  const moved = after.find((l) => l.id === s25.id);
  assert.deepEqual({ ...moved, updated_at: s25.updated_at, cession_id: origin }, s25);
  assert.equal(
    (
      await db`SELECT count(*) n FROM map_activity_logs WHERE lot_id=${s25.id} AND action IN ('SPACE_CEDED','SPACE_CESSION_TRANSFERRED')`
    )[0].n,
    '2',
  );
  await db.unsafe(migration);
  assert.deepEqual(await all(db), after);
  assert.deepEqual(await counts(db), final);
  await assert.rejects(db`UPDATE commercial_lots SET cession_id=${origin} WHERE id=${s25.id}`, /LOT_CEDED/);
  const oldIds = before.filter((l) => l.cession_id === origin).map((l) => l.id);
  await assert.rejects(
    db`SELECT app_private.create_space_cession(${origin},${project},'Emater Ascar',NULL,'Espaço cedido por patrocínio',${oldIds}::uuid[],NULL)`,
    /IDEMPOTENCY_SCOPE_MISMATCH/,
  );
  await db.begin(async (tx) => {
    await asUser(tx);
    for (const [op, codes] of Object.entries(expected)) {
      const [{ detail }] = await tx`SELECT space_cession_detail(${op}) detail`;
      assert.deepEqual(
        detail.lots.map((l) => l.code),
        codes,
      );
      assert.deepEqual(detail.versions, []);
      if (op === origin) assert.equal(detail.transfers[0].previousLots.length, 7);
    }
  });
  const free = geometry.find((l) => l.code === 'Q-S-28');
  const fair = (tx, key) =>
    tx`SELECT register_fair_space_cession(${key},${project},'Festival',ARRAY[${free.id}::uuid]) id`;
  const sale = (tx) =>
    tx.unsafe(
      `SELECT register_commercial_sale_order_checked($1,$2,$3,'RENOVACAO',ARRAY[$4::uuid],
    jsonb_build_object($4::text,$5::numeric),'Empresa QA',NULL,NULL,NULL,'CASH',1,'PIX',NULL,
    jsonb_build_array(jsonb_build_object('amount',$5::numeric,'due_date','2028-01-15')),$5,NULL,NULL,0,0,0,NULL)`,
      [project, seller, crypto.randomUUID(), free.id, Number(free.area) * 14],
    );
  const denied = async (user, action) =>
    assert.rejects(
      db.begin(async (tx) => {
        if (user) await asUser(tx, user);
        else await tx.unsafe('SET LOCAL ROLE anon');
        await action(tx);
      }),
      /permission denied|MAP_PERMISSION_DENIED/,
    );
  for (const user of [null, crypto.randomUUID()]) {
    await denied(user, (tx) => fair(tx, crypto.randomUUID()));
    await denied(
      user,
      (tx) =>
        tx`SELECT register_space_cession(${crypto.randomUUID()},${project},'QA',NULL,'QA',ARRAY[${free.id}::uuid])`,
    );
    await denied(user, (tx) => tx`SELECT space_cession_detail(${origin})`);
  }
  await db.begin(async (tx) => {
    await asUser(tx);
    const id = crypto.randomUUID();
    for (let i = 0; i < 2; i++) assert.equal((await fair(tx, id))[0].id, id);
    assert.equal(
      (await tx`SELECT marker FROM commercial_space_cessions WHERE id=${id}`)[0].marker,
      'FENASOJA',
    );
    for (const attempt of [sale, (tx) => fair(tx, crypto.randomUUID())]) {
      await assert.rejects(
        other.begin(async (contender) => {
          await asUser(contender);
          await contender.unsafe("SET LOCAL lock_timeout='300ms'");
          await attempt(contender);
        }),
        { code: '55P03' },
      );
    }
    await tx.unsafe('ROLLBACK');
  });
  await db.begin(async (tx) => {
    await asUser(tx);
    const id = crypto.randomUUID();
    await tx`SELECT register_space_cession(${id},${project},'Fenasoja',NULL,'QA',ARRAY[${free.id}::uuid])`;
    assert.equal((await tx`SELECT marker FROM commercial_space_cessions WHERE id=${id}`)[0].marker, null);
    await tx.unsafe('ROLLBACK');
  });
  assert.deepEqual(await all(db), after);
  assert.deepEqual(await counts(db), final);
  console.log(
    'Quadra S OK: reversão, contrato, origem, falha final, auditoria, reexecução, permissões e concorrência.',
  );
  // 0058 corrige o destino. Toda a conferência anterior é o retrato real da 0057.
  const correctedSql = await read('../../drizzle/migrations/0058_exporural_retifica_s25_s28.sql');
  const wrapped = await read('../../supabase/migrations/20261220001500_exporural_retifica_s25_s28.sql');
  assert.equal(wrapped, 'BEGIN;\n\n' + correctedSql + '\nCOMMIT;\n');
  const campusOp = '0fe4d599-fd7b-47af-95b7-1254cf675fae';
  const checkBeforeCorrection = async () => {
    assert.deepEqual(await all(db), after);
    assert.deepEqual(await counts(db), final);
  };
  for (const current of [origin, campusOp]) {
    await assert.rejects(
      db.begin(async (tx) => {
        const path = org + '/cessions/' + current + '/qa.pdf';
        await tx`INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('map-contracts',${path},${seller},'{"size":1024,"mimetype":"application/pdf"}')`;
        await asUser(tx);
        await tx`SELECT attach_cession_contract(${current},0,${path},'qa.pdf','application/pdf',1024)`;
        await tx.unsafe('RESET ROLE');
        await tx.unsafe(correctedSql);
      }),
      /conferir contratos/,
    );
    await checkBeforeCorrection();
  }
  await assert.rejects(
    db.begin(async (tx) => {
      await asUser(tx);
      await sale(tx);
      await tx.unsafe('RESET ROLE');
      await tx.unsafe(correctedSql);
    }),
    /conferir contratos/,
  );
  await checkBeforeCorrection();
  await db.begin(async (tx) => {
    await tx.unsafe(correctedSql);
    await assert.rejects(
      other.begin(async (contender) => {
        await asUser(contender);
        await contender.unsafe("SET LOCAL lock_timeout='300ms'");
        await sale(contender);
      }),
      { code: '55P03' },
    );
    await tx.unsafe('ROLLBACK');
  });
  await checkBeforeCorrection();
  await db.unsafe(wrapped);
  const fixed = await all(db);
  const fixedCounts = { ...final, logs: String(Number(final.logs) + 5) };
  assert.deepEqual(await counts(db), fixedCounts);
  const untouched = (rows) => rows.filter((l) => l.id !== s25.id && l.id !== free.id);
  assert.deepEqual(untouched(fixed), untouched(after));
  const fixed25 = fixed.find((l) => l.id === s25.id);
  const fixed28 = fixed.find((l) => l.id === free.id);
  assert.deepEqual({ ...fixed25, updated_at: s25.updated_at }, s25);
  assert.equal(fixed28.cession_id, campusOp);
  assert.equal(fixed28.status, 'UNAVAILABLE');
  assert.equal(fixed28.cession_value, 0);
  assert.deepEqual(fixed28.cession_original_pricing, {
    renewal: 6300,
    second: 6930,
    defaultRenewal: 6300,
    defaultSecond: 6930,
  });
  assert.equal(fixed.filter((l) => l.cession_id).length, 20);
  const corrected = {
    ...expected,
    [origin]: ['Q-S-25', ...expected[origin]],
    [campusOp]: ['Q-S-28'],
  };
  await db.begin(async (tx) => {
    await asUser(tx);
    for (const [op, codes] of Object.entries(corrected)) {
      const [{ detail }] = await tx`SELECT space_cession_detail(${op}) detail`;
      assert.deepEqual(
        detail.lots.map((l) => l.code),
        codes,
      );
      assert.equal(detail.total, 0);
      assert.deepEqual(detail.versions, []);
      if (op !== origin) assert.equal(detail.purpose, 'Cessão de espaço na Exporural 2028');
      if ([origin, campusOp].includes(op)) {
        assert.deepEqual(
          detail.transfers.map((t) => [t.code, t.to]),
          [
            ['Q-S-25', 'UNIJUI CAMPUS SANTA ROSA'],
            ['Q-S-25', 'Emater Ascar'],
          ],
        );
        assert.deepEqual(detail.transfers[1].previousLots, ['Q-S-25']);
      }
    }
  });
  await assert.rejects(
    db.begin(async (tx) => {
      await asUser(tx);
      await sale(tx);
    }),
    /Q-S-28/,
  );
  await assert.rejects(db`UPDATE commercial_lots SET cession_id=${campusOp} WHERE id=${s25.id}`, /LOT_CEDED/);
  await assert.rejects(
    db.begin((tx) => tx.unsafe(body)),
    /IDEMPOTENCY_SCOPE_MISMATCH|revisar histórico/,
  );
  await db.unsafe(wrapped);
  assert.deepEqual(await all(db), fixed);
  assert.deepEqual(await counts(db), fixedCounts);
  console.log(
    '0058 OK: S25 e S26 da Emater, S28 da UNIJUÍ, 7 operações, 20 lotes, guarda, histórico e reexecução.',
  );
} finally {
  await Promise.all([db.end(), other.end()]);
}
