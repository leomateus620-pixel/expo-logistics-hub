// Independent volume test. Bulk loading is only for the disposable fixture.
// The central operator reads through the application RPC and its role checks.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { actor, asActor, fresh, unchanged, uuid } from "./local-db.mjs";
import { setup } from "./service.mjs";

const folder = process.env.INFRA_EVIDENCE;
assert(folder, "INFRA_EVIDENCE required");
await mkdir(folder, { recursive: true });
const sql = await fresh();
try {
  const check = await unchanged(sql);
  const { c, shift_id, team_id } = await setup(sql);
  const central = actor(sql, 4, c);
  const total = 2500,
    queued = 500,
    limit = 20;
  await sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claim.sub',${uuid(1)},true),set_config('infra.operation_key',gen_random_uuid()::text,true)`;
    await tx`
      with rows as (
        select n,clock_timestamp()-(${total}::int+1-n)*interval '2 minutes' opened,
          case when n%41=0 then 2 when n%7=0 then 1 else 0 end prio,
          n<=${total - queued}::int finished
        from generate_series(1,${total}::int) n
      )
      insert into infra.requests(context_id,protocol,service,location_hint,sector,ready,priority,priority_reason,state,created_at,updated_at,closed_at)
      select ${c},'CARGA-'||n,'energy','Entrada '||n,'Área '||(n%15),true,prio,
        case when prio>0 then 'Prioridade do ensaio' end,
        case when finished then 'done' else 'queued' end,opened,opened+interval '90 seconds',
        case when finished then opened+interval '90 seconds' end
      from rows`;
    await tx`
      insert into infra.contacts(context_id,request_id,origin_request_id,origin,company,contact,phone,email,description,main)
      select context_id,id,id,'phone','Montagem','Teste','55000000000','teste@example.invalid','Ligação de ensaio',true
      from infra.requests where context_id=${c}`;
    await tx`
      insert into infra.queue_entries(context_id,request_id,sequence,priority,entered_at,left_at)
      select context_id,id,split_part(protocol,'-',2)::bigint,priority,created_at+interval '5 seconds',
        case when state='done' then created_at+interval '15 seconds' end
      from infra.requests where context_id=${c}`;
    await tx`
      insert into infra.visits(context_id,request_id,queue_id,shift_id,team_id,dispatched_at,arrived_at,started_at,finished_at,outcome)
      select context_id,request_id,id,${shift_id},${team_id},left_at,left_at+interval '20 seconds',left_at+interval '25 seconds',left_at+interval '75 seconds','done'
      from infra.queue_entries where context_id=${c} and left_at is not null`;
  });
  for (const name of ["requests", "contacts", "queue_entries", "visits"]) {
    await sql`analyze infra.${sql(name)}`;
  }
  const board = { board: true, state: "active", offset: 0, limit };
  // The primitive ordering probe is separate from the RPC plan. EXPLAIN
  // does not expand the inner statements of a PL/pgSQL security definer.
  const [order] = await sql`
    explain (analyze,buffers,format json)
    select request_id from infra.queue_entries where context_id=${c} and left_at is null
    order by priority desc,sequence limit 20`;
  const [rpc] = await asActor(
    sql,
    4,
    (tx) => tx`
    explain (analyze,buffers,format json)
    select public.infra_read(${c},'requests',${tx.json(board)})`,
  );
  const report = {
    total,
    queued,
    limit,
    order: order["QUERY PLAN"][0],
    rpc: rpc["QUERY PLAN"][0],
    samples: [],
  };
  const expected = await sql`
    select request_id from infra.queue_entries where context_id=${c} and left_at is null
    order by priority desc,sequence`;
  assert.equal(expected.length, queued);
  for (let i = 0; i < 5; i++) {
    const offset = i * limit;
    const start = performance.now();
    const { data } = await central.read("requests", { ...board, offset });
    const pageMs = performance.now() - start;
    assert.equal(data.total, queued);
    assert.equal(data.counts.all, total);
    assert.equal(data.counts.queued, queued);
    assert.deepEqual(
      data.rows.map((x) => x.id),
      expected.slice(offset, offset + limit).map((x) => x.request_id),
    );
    const rev = performance.now();
    const pulse = await central.read("revision");
    const revisionMs = performance.now() - rev;
    assert(Number.isFinite(pulse.revision));
    const search = performance.now();
    const match = await central.read("requests", {
      ...board,
      q: data.rows[0].protocol,
    });
    const searchMs = performance.now() - search;
    assert.equal(match.data.total, 1);
    assert.equal(match.data.rows[0].id, data.rows[0].id);
    report.samples.push({ offset, pageMs, revisionMs, searchMs });
  }
  await check();
  await writeFile(
    folder + "/fila-volume.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log("PASS queue volume", total, queued, report.samples);
} finally {
  await sql.end();
}
