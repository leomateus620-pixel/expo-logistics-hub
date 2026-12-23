// Homologação local de fila acumulada e de turnos em horários distintos.
// Aplicar após a preparação de menus.mjs, antes de abrir a primeira tela.
import assert from "node:assert/strict";
import { uuid } from "./local-db.mjs";
import { contact } from "./service.mjs";

export async function rush({ db, admin, location }) {
  assert.match(
    (await db`select current_database() as name`)[0].name,
    /^infra_test_[a-f0-9]{32}$/,
  );
  const hour = (n) => new Date(Date.now() + n * 3600000).toISOString();
  for (const [name, specialty, lead, from, to] of [
    ["Hidráulica", "water", 310, -3, 2],
    ["Manutenção civil", "maintenance", 310, 3, 10],
    ["Montagem", "all", 302, -10, -2],
  ])
    await admin.cmd("team", {
      name,
      specialty,
      responsible: uuid(lead),
      starts_at: hour(from),
      ends_at: hour(to),
    });
  for (const [i, service] of [
    "energy",
    "maintenance",
    "energy",
    "water",
    "other",
    "maintenance",
    "energy",
  ].entries()) {
    await location(6 + i);
    const ticket = await admin.cmd("open", {
      ...contact,
      service,
      location_hint: "TESTE-" + (6 + i),
    });
    await admin.cmd("queue", ticket);
  }
  // Simulate a known pre-existing wait only for still-open passages. Shift
  // the whole request and history together, never the server's actual clock.
  await db.begin(async (tx) => {
    await tx`create temporary table room_delay on commit drop as
    select request_id,make_interval(mins=>greatest(2,60-4*sequence::int)) delay
    from infra.queue_entries where left_at is null`;
    await tx`update infra.requests set created_at=created_at-d.delay,updated_at=updated_at-d.delay from room_delay d where d.request_id=id`;
    await tx`update infra.queue_entries q set entered_at=entered_at-d.delay from room_delay d where d.request_id=q.request_id`;
    await tx`update infra.request_events r set at=at-d.delay from room_delay d where d.request_id=r.request_id`;
    await tx`update infra.contacts c set created_at=created_at-d.delay from room_delay d where d.request_id=c.request_id`;
  });
}
