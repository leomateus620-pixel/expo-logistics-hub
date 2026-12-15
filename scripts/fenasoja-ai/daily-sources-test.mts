// Full projections against an isolated PostgreSQL database, using the authenticated role.
import assert from "node:assert/strict";
import { setup } from "./harness.mts";
import { readSql, migration } from "./local-db.mjs";
import { id, org, other, central, logistics } from "./seed.mjs";
import { seedModules } from "./module-seed.mjs";
import {
  scopeSchema,
  type Runtime,
} from "../../supabase/functions/_shared/fenasoja-ai/domain.ts";
import { registry } from "../../supabase/functions/_shared/fenasoja-ai/registry.ts";
import { dailySources } from "../../supabase/functions/_shared/fenasoja-ai/daily-sources.ts";
import { previousMonth } from "../../supabase/functions/_shared/fenasoja-ai/daily-source-executive.ts";

const qa = await setup(registry, false);
const { db, session, today, tomorrow } = qa;

async function runtime(actor: number): Promise<Runtime> {
  const auth = session(actor);
  return {
    org,
    auth,
    today,
    time: "00:00",
    now: new Date(today + "T00:00:00-03:00"),
    scope: scopeSchema.parse(
      await auth.rpc("fenasoja_ai_scope", { _org: org }),
    ),
    flags: qa.service.flags,
    input: {
      version: 2,
      orgId: org,
      turnId: id(2090),
      command: { kind: "check" },
    },
    previous: { state: {}, actions: [], turnId: id(2090) },
    meter: async () => false,
  };
}
const profile = (
  persona: string | null,
  lastPresented: string | null = null,
) => ({ persona, first: !lastPresented, lastPresented, recent: [] });
const brief = async (
  actor: number,
  persona: string | null,
  lastPresented: string | null = null,
) => {
  const data = await dailySources(
    await runtime(actor),
    profile(persona, lastPresented),
  );
  assert.doesNotMatch(
    JSON.stringify(data),
    /DADO-PROIBIDO|R\$|contract_number|document_number|amount|buyer/i,
  );
  return data;
};
const earlier = new Date(Date.now() - 86400000).toISOString();
const denied = { reason: "denied" };
try {
  if (
    !(
      await db`SELECT to_regprocedure('public.fenasoja_ai_daily_month(uuid)') installed`
    )[0].installed
  ) {
    await db
      .unsafe(readSql("scripts/fenasoja-ai/daily-sources-fixture.sql"))
      .simple();
    await db.unsafe(migration("20261215070000")).simple();
  }
  await seedModules(db);

  assert.deepEqual(previousMonth("2027-01-31"), {
    from: "2026-12-01",
    until: "2027-01-01",
  });
  assert.deepEqual(previousMonth("2028-03-01"), {
    from: "2028-02-01",
    until: "2028-03-01",
  });
  assert.deepEqual(previousMonth("2026-12-15"), {
    from: "2026-11-01",
    until: "2026-12-01",
  });
  const { from, until } = previousMonth(today);
  const rpc = (actor: number) => session(actor).rpc;
  const month = () => rpc(4)("fenasoja_ai_daily_month", { _org: org });
  assert.deepEqual(await month(), {
    from,
    until,
    total: 0,
    ranking: "principal",
    leaders: [],
  });
  await assert.rejects(
    rpc(4)("fenasoja_ai_daily_month", { _org: other }),
    denied,
  );
  await assert.rejects(
    rpc(8)("fenasoja_ai_daily_month", { _org: org }),
    denied,
  );
  // The production schema already prevents duplicate pairs and draft statuses.
  // Relax only these synthetic constraints to exercise the read-side checks.
  await db
    .unsafe(
      `ALTER TABLE public.cronograma_eventos DROP CONSTRAINT IF EXISTS cronograma_eventos_status_check;
     ALTER TABLE public.cronograma_evento_comissoes DROP CONSTRAINT qa_commission_event_identity;`,
    )
    .simple();
  await db`INSERT INTO cronograma_eventos(org_id,source_key,title,description,category,event_type,source_year,start_date,
      status,source_sheet,planning_restricted,has_exact_date)
    SELECT ${org},'m-'||n,'Encontro '||n,'DADO-PROIBIDO','Reunião','reuniao',2026,
      CASE WHEN n=72 THEN ${until}::date WHEN n=73 THEN ${from}::date-1 ELSE ${from}::date END,
      CASE n WHEN 68 THEN 'cancelado' WHEN 69 THEN 'planejado' WHEN 70 THEN 'adiado' WHEN 71 THEN 'rascunho' ELSE 'concluido' END,
      'QA',n=74,n<>75
    FROM generate_series(1,75) n`;
  await db`INSERT INTO cronograma_evento_comissoes(event_id,org_id,commission_id,commission_slug,relation_role)
    SELECT e.id,c.org_id,c.id,c.slug,'participante'
    FROM cronograma_eventos e CROSS JOIN commissions c
    WHERE e.source_key ~ '^m-[0-9]+$' AND split_part(e.source_key,'-',2)::int<=66
      AND c.id IN (${central},${logistics})`;
  await db`INSERT INTO cronograma_evento_comissoes(event_id,org_id,commission_id,commission_slug,relation_role)
    SELECT id,org_id,${central},'legado','participante' FROM cronograma_eventos WHERE source_key='m-1'`;
  const tied = await month();
  assert.deepEqual(tied, {
    from,
    until,
    total: 67,
    ranking: "participations",
    leaders: [
      { name: "Comissão Central", count: 66 },
      { name: "Logística, Hotelaria e Turismo", count: 66 },
    ],
  });
  const filtered = await rpc(7)("fenasoja_ai_daily_month", { _org: org });
  assert.equal(filtered.total, 0);
  await db`UPDATE cronograma_evento_comissoes SET relation_role='principal' WHERE commission_id=${central}`;
  assert.deepEqual(await month(), {
    from,
    until,
    total: 67,
    ranking: "principal",
    leaders: [{ name: "Comissão Central", count: 66 }],
  });

  const event = await qa.event("Reunião técnica", tomorrow, "16:00", "17:00");
  const eid = event.id;
  await db`INSERT INTO cronograma_evento_comissoes(event_id,org_id,commission_id,commission_slug,relation_role)
    VALUES(${eid},${org},${logistics},'logistica-hotelaria-e-turismo','participante')`;
  const first = (await brief(1, "fernanda"))[0];
  assert.equal(first.section.kind, "agenda");
  assert.equal(first.destination?.event, eid);
  assert.match(first.explanation, /Logística/);
  await db`INSERT INTO cronograma_evento_logs(event_id,entity_id,entity_type,action,previous_value,new_value,user_id)
    SELECT id,id,'event','update',to_jsonb(e)||'{"start_time":"14:00:00"}'::jsonb,to_jsonb(e),${id(1)}
    FROM cronograma_eventos e WHERE id=${eid}`;
  const changed = (await brief(1, "fernanda", earlier))[0];
  assert.equal(changed.section.kind, "change");
  assert.match(changed.section.detail, /14:00.*16:00/);
  assert.equal(changed.destination?.event, eid);
  const [{ now }] = await db`select statement_timestamp()::text as now`;
  assert.equal((await brief(1, "fernanda", now))[0].section.kind, "agenda");
  assert.equal((await brief(7, null))[0].section.kind, "invite");
  const logisticsCandidate = (await brief(8, "eduardo"))[0];
  assert.equal(logisticsCandidate.section.kind, "checklist");
  assert.equal(logisticsCandidate.section.pending, 1);
  assert.equal(logisticsCandidate.section.total, 2);
  assert.match(logisticsCandidate.explanation, /Preparar o transporte/);
  assert.deepEqual(logisticsCandidate.destination, {
    kind: "module",
    slug: "logistica",
    menu: "checklist",
    pending: true,
    year: 2028,
  });
  await db`UPDATE commission_responsibles SET active=false WHERE commission_id=${logistics} AND user_id=${id(8)}`;
  await assert.rejects(
    rpc(8)("fenasoja_ai_daily_tasks", { _org: org, _commission: logistics }),
    denied,
  );
  assert.ok(!(await brief(8, "eduardo")).some((c) => c.theme === "checklist"));
  const tina = (await brief(10, "tina"))[0];
  assert.equal(tina.section.kind, "invite");
  assert.equal(tina.destination?.slug, "soja-store");
  assert.doesNotMatch(JSON.stringify(tina), /mínimo|estoque baixo/i);
  assert.equal((await brief(3, "roque"))[0].destination?.kind, "venue");
  const summit = id(207);
  await db`INSERT INTO commissions(id,org_id,nome,slug) VALUES (${summit},${org},'Soy Summit','soy-summit')`;
  await db`INSERT INTO commission_responsibles(org_id,commission_id,person_id,user_id)
    VALUES (${org},${summit},${id(334)},${id(14)})`;
  await db`INSERT INTO cronograma_evento_comissoes(event_id,org_id,commission_id,commission_slug,relation_role)
    VALUES(${eid},${org},${summit},'soy-summit','principal')`;
  const cassio = (await brief(14, "cassio"))[0];
  assert.equal(cassio.theme, "summit");
  assert.equal(cassio.destination?.unit, "soy-summit");
  assert.equal(cassio.destination?.event, eid);
  assert.match(cassio.section.detail, /Falta 1 dia/);

  // One current five-lot order. A partial order and an unproven legacy
  // record remain in the snapshot only. Pending prices never imply revenue.
  for (let i = 7; i <= 9; i++) {
    await db`UPDATE commercial_lots SET status='SOLD' WHERE id=${id(700 + i)}`;
    await db`INSERT INTO lot_sales(id,lot_id,buyer_name,negotiated_value,sale_date,salesperson_user_id,salesperson_name,status)
      VALUES(${id(1000 + i)},${id(700 + i)},'DADO-PROIBIDO',100,current_date,${id(4)},'DADO-PROIBIDO','CONFIRMED')`;
    await db`INSERT INTO lot_sale_order_items(id,order_id,lot_id,public_identifier,official_area_snapshot,
          price_per_sqm_snapshot,pricing_stage,item_total,original_status,sale_id,contract_state,signed_at)
      VALUES(${id(1100 + i)},${id(901)},${id(700 + i)},'QA',10,10,'RENOVACAO',100,'AVAILABLE',${id(1000 + i)},'SIGNED',now())`;
  }
  await db`UPDATE commercial_signature_completions c SET item_ids=ARRAY(
      SELECT i.id FROM lot_sale_order_items i WHERE i.order_id=c.order_id)`;
  await db`INSERT INTO lot_negotiations(lot_id,status,created_at)
      VALUES (${id(701)},'WON',now()), (${id(702)},'CANCELLED',now()), (${id(711)},'ACTIVE',now()),
      (${id(710)},'ACTIVE',now()-interval '10 days')`;
  await db`INSERT INTO lot_contracts(id,scope,order_id) VALUES (${id(2030)},'ORDER_ITEMS',${id(901)})`;
  await db`INSERT INTO lot_contract_lots(contract_id,lot_id) SELECT ${id(2030)},lot_id FROM lot_sale_order_items WHERE order_id=${id(901)}`;
  await db`DELETE FROM commercial_lot_pricing_2028 WHERE lot_id=${id(710)}`;
  const [progress, closing] = await brief(4, "fabiano");
  assert.equal(progress.section.kind, "progress");
  assert.deepEqual(progress.section.week, {
    sales: 1,
    spaces: 5,
    opened: 1,
    previous: 0,
    contracts: 1,
  });
  assert.equal(progress.section.total, 15);
  assert.equal(progress.section.sold, 7);
  assert.equal(progress.section.open, 1);
  assert.equal(progress.section.available, 6);
  assert.equal(closing.section.kind, "month");
  assert.equal(closing.section.total, 67);
  assert.deepEqual(closing.destination, {
    kind: "agenda",
    month: from.slice(0, 7),
  });
  assert.match(closing.summary, /Comissão Central/);
  await assert.rejects(
    rpc(4)("fenasoja_ai_daily_sales", { _org: other }),
    denied,
  );
  for (const actor of [7, 9, 12, 15, 16])
    await assert.rejects(
      rpc(actor)("fenasoja_ai_daily_sales", { _org: org }),
      denied,
    );
  const president = (await brief(9, "fabiano"))[0];
  assert.equal(president.section.kind, "progress");
  assert.equal(president.section.total, 10);
  assert.equal(president.section.week, undefined);
  assert.equal(president.destination?.segment, "exporural");
  assert.equal((await brief(16, "fabiano"))[0].section.week, undefined);
  assert.equal((await brief(12, "fabiano")).length, 0);
  await db`INSERT INTO user_capabilities VALUES (${org},${id(16)},'map.manage_sales')`;
  const partial = (await brief(16, "fabiano"))[0];
  assert.equal(partial.section.week.sales, 1);
  assert.equal(partial.section.week.contracts, undefined);
  await db`UPDATE commercial_signature_completions SET completed_at=now()-interval '7 days',
      registered_at=now()-interval '8 days' WHERE order_id=${id(901)}`;
  await db`UPDATE lot_sale_orders SET created_at=(SELECT registered_at FROM commercial_signature_completions
      WHERE order_id=${id(901)}) WHERE id=${id(901)}`;
  const previous = await rpc(4)("fenasoja_ai_daily_sales", { _org: org });
  assert.equal(previous.previous, 1);
  assert.equal(previous.sales, 0);
  const missing =
    await db`DELETE FROM commercial_signature_completions WHERE order_id=${id(901)} RETURNING *`;
  assert.equal(await rpc(4)("fenasoja_ai_daily_sales", { _org: org }), null);
  assert.equal((await brief(4, "fabiano"))[0].section.week, undefined);
  await db`INSERT INTO commercial_signature_completions(order_id,project_id,registered_at,completed_at,evidence,item_ids)
     SELECT id,project_id,created_at,now(),'CONFIRMATION',${missing[0].item_ids}::uuid[]
     FROM lot_sale_orders WHERE id=${id(901)}`;
  await db`UPDATE lot_sale_orders SET status='REVERTED',reverted_at=now() WHERE id=${id(901)}`;
  const reversed = await rpc(4)("fenasoja_ai_daily_sales", { _org: org });
  assert.equal(reversed.sales, 0);
  assert.equal(reversed.spaces, 0);
  const rt = await runtime(4);
  const original = rt.auth.rpc;
  rt.auth.rpc = async (name, args) => {
    if (
      name === "fenasoja_ai_daily_month" ||
      name === "fenasoja_ai_daily_sales"
    )
      throw Error("synthetic timeout");
    return original(name, args);
  };
  const [snapshot] = await dailySources(rt, profile("fabiano"));
  assert.equal(snapshot.section.kind, "progress");
  assert.equal(snapshot.section.week, undefined);
  assert.equal(snapshot.section.title, "Situação atual");
  assert.ok(!qa.calls.includes("fenasoja_ai_finance"));
  console.log(
    "OK daily sources: authorized agenda and changes, omitted stock alert, pending checklist, venue, summit, 67 events, ties, 5 lots, contracts, reversal, scope and partial failures",
  );
} finally {
  await qa.cleanup();
}
