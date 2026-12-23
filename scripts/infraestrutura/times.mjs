import assert from "node:assert/strict";
import { fresh, actor } from "./local-db.mjs";
import { setup, contact } from "./service.mjs";
const db = await fresh();
try {
  const { c, location, shift_id, admin } = await setup(db);
  await location(1);
  const field = actor(db, 2, c);
  const a = await admin.cmd("open", { ...contact, location_hint: "TESTE-1" });
  const arrive = async (x) =>
    field.cmd("arrive", await admin.cmd("claim", { ...x, shift_id }));
  const first = await field.cmd("finish", {
    ...(await arrive(await admin.cmd("queue", a))),
    outcome: "exhibitor",
    cause: "access",
    reply: "Retire o caminhão.",
    no_photo_reason: "Teste",
    confirmed: true,
  });
  await field.cmd("finish", {
    ...(await arrive(await admin.cmd("ready", first))),
    outcome: "done",
    reply: "Ligação feita.",
    no_photo_reason: "Ensaio",
    confirmed: true,
  });
  // Known times belong exclusively to the test fixture. Clients have no clock override.
  await db.unsafe(`
  create function public.tm(minutes int) returns timestamptz language sql immutable as $$
   select '2026-12-01 08:00-03'::timestamptz+make_interval(mins=>minutes)
  $$;
  update infra.requests set created_at=tm(0),closed_at=tm(80);
  update infra.request_events e set at=tm(case action when 'open' then 0 when 'queue' then 1 when 'claim' then case when previous_sequence=1 then 5 else 65 end
   when 'arrive' then case when previous_sequence=1 then 20 else 70 end when 'finish' then case when state='done' then 80 else 25 end when 'ready' then 60 end);
  update infra.queue_entries set entered_at=tm(case sequence when 1 then 1 else 60 end),left_at=tm(case sequence when 1 then 5 else 65 end);
  update infra.visits set dispatched_at=tm(case outcome when 'done' then 65 else 5 end),arrived_at=tm(case outcome when 'done' then 70 else 20 end),
   finished_at=tm(case outcome when 'done' then 80 else 25 end);
 `);
  const metrics = async (filter) =>
    (
      await db`select infra.service_metrics(${c},${db.json(filter)},array['central']) m`
    )[0].m;
  const m = await metrics({});
  assert.deepEqual(
    [
      m.received,
      m.completed,
      m.visits,
      m.first.mean / 60,
      m.exhibitor.median / 60,
      m.total.p90 / 60,
      m.first_closed,
      m.first_resolved,
      m.returns,
    ],
    [1, 1, 2, 20, 35, 80, 1, 0, 1],
  );
  console.log("F06 PASS", JSON.stringify(m));
  const later = await admin.cmd("open", {
    ...contact,
    location_hint: "TESTE-1",
  });
  await db`update infra.requests set created_at=tm(66) where id=${later.id}`;
  await db`update infra.request_events set at=tm(66) where request_id=${later.id}`;
  const split = await metrics({
    from: "2026-12-01T09:02:00-03:00",
    to: "2026-12-01T09:21:00-03:00",
  });
  assert.deepEqual(
    [
      split.initial_queue,
      split.completed,
      split.cohort_done,
      split.received,
      split.pending,
      split.first.n,
    ],
    [1, 1, 0, 1, 1, 0],
  );
  assert.equal(
    (await metrics({ to: "2026-12-01T09:20:00-03:00" })).completed,
    0,
  );
  console.log(
    "D04 PASS half-open interval, carried queue, one completion, zero in cohort",
  );
} finally {
  await db.end();
}
