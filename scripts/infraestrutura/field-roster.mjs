// Exercises the deployed public RPC signatures on a private PostgreSQL fixture.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { actor, fresh, migrate, unchanged, uuid } from "./local-db.mjs";
import { contact, setup } from "./service.mjs";

export async function rosterFixture(db) {
  await db`update commission_responsibles set relationship_role='principal' where person_id=fake(302)`;
  await db`insert into commissions(id,org_id,slug,nome) values
    (fake(905),fake(102),'seguranca','Segurança'),(fake(906),fake(202),'infraestrutura','Infraestrutura')`;
  await db`insert into commission_people(id,org_id,user_id,display_name) values
    (fake(907),fake(102),null,'Voluntária sem conta'),(fake(908),fake(202),null,'Outra organização')`;
  await db`insert into commission_responsibles(org_id,commission_id,person_id,active) values
    (fake(102),fake(905),fake(303),true),(fake(102),fake(103),fake(304),false),
    (fake(102),fake(103),fake(907),true),(fake(102),fake(104),fake(907),true),
    (fake(202),fake(906),fake(908),true)`;
}

async function check(db) {
  await rosterFixture(db);
  const { c, admin, plan, location } = await setup(db);
  const legacy = await admin.cmd("team", {
    ...plan,
    name: "Escala anterior",
    responsible: uuid(303),
  });
  const originIntact = await unchanged(db);
  await migrate(db, "0071_verify_infra_2028.sql");
  await migrate(db, "0072_infra_field_roster.sql");
  const eligible = () => admin.read("crew_people").then((r) => r.data);
  const rows = await eligible();
  assert.equal(rows[0].id, uuid(302));
  assert.equal(rows[0].leadership, true);
  assert.deepEqual(
    new Set(rows.map((p) => p.id)),
    new Set([302, 310, 907].map(uuid)),
  );
  assert.equal(rows.length, 3);
  assert((await admin.read("people")).data.some((p) => p.id === uuid(303)));
  assert(
    (await admin.read("teams")).data.some(
      (t) => t.id === legacy.id && t.responsible === "Voluntário 3",
    ),
  );
  await assert.rejects(actor(db, 4, c).read("crew_people"), { code: "42501" });
  for (const person of [303, 304, 908]) {
    await assert.rejects(
      admin.cmd("team", {
        ...plan,
        name: "Fora da comissão",
        responsible: uuid(person),
      }),
      /vínculo ativo na Infraestrutura/,
    );
    await assert.rejects(
      admin.cmd("team", {
        ...plan,
        name: "Outro integrante",
        responsible: uuid(310),
        people: [uuid(person)],
      }),
      /vínculo ativo na Infraestrutura/,
    );
  }

  const signature = randomUUID();
  const manual = {
    name: "Apoio de montagem",
    specialty: "all",
    external_lead: "Nome externo",
    external_people: [
      "Apoio da montagem",
      " Gestão de palco ",
      "Gestão de palco",
    ],
    starts_at: plan.starts_at,
    ends_at: plan.ends_at,
  };
  const outside = await admin.cmd("team", manual, signature);
  assert.deepEqual(await admin.cmd("team", manual, signature), outside);
  const crew = (await admin.read("teams")).data.find(
    (t) => t.id === outside.id,
  );
  assert.equal(crew.responsible, manual.external_lead);
  assert.equal(crew.external_lead, true);
  assert.deepEqual(crew.shifts[0].people, []);
  assert.deepEqual(crew.shifts[0].external_people, [
    "Apoio da montagem",
    "Gestão de palco",
  ]);
  assert.equal(crew.shifts[0].mine, false);
  const limited = (await actor(db, 7, c).read("teams")).data.find(
    (t) => t.id === outside.id,
  );
  assert.equal(limited.responsible, null);
  assert.deepEqual(limited.shifts[0].external_people, []);
  assert.deepEqual(limited.shifts[0].people, []);
  await assert.rejects(
    admin.cmd("team", { ...manual, name: "Inválida", responsible: uuid(303) }),
    /um responsável/,
  );
  await assert.rejects(
    admin.cmd("team", {
      ...manual,
      name: "Nome inválido",
      external_people: ["\n"],
    }),
    /40 nomes/,
  );
  await assert.rejects(
    admin.cmd("shift", {
      team_id: legacy.id,
      starts_at: plan.ends_at,
      ends_at: new Date(+plan.ends_at + 3600000),
    }),
    /vínculo ativo na Infraestrutura/,
  );
  const volunteer = await admin.cmd("team", {
    ...plan,
    name: "Apoio sem conta",
    responsible: uuid(907),
    people: [uuid(310)],
    external_people: ["Apoio A"],
  });
  assert.deepEqual(
    (await admin.read("teams")).data.find((t) => t.id === volunteer.id)
      .shifts[0].people,
    ["Voluntária sem conta", "Voluntário 10"],
  );
  const nextShift = {
    team_id: outside.id,
    starts_at: plan.ends_at,
    ends_at: new Date(+plan.ends_at + 3600000),
  };
  const competing = await Promise.allSettled([
    admin.cmd("shift", nextShift),
    admin.cmd("shift", nextShift),
  ]);
  assert.equal(competing.filter((r) => r.status === "fulfilled").length, 1);
  assert.match(
    competing.find((r) => r.status === "rejected").reason.message,
    /turno desta equipe/,
  );
  await location(1);
  const ticket = await admin.cmd("open", {
    ...contact,
    location_hint: "TESTE-1",
  });
  const queued = await admin.cmd("queue", ticket);
  await assert.rejects(
    admin.cmd("claim", { ...queued, shift_id: legacy.shift_id }),
    /não é elegível/,
  );
  const dispatch = await admin.cmd("claim", {
    ...queued,
    shift_id: outside.shift_id,
  });
  await assert.rejects(
    actor(db, 10, c).cmd("arrive", dispatch),
    /fora da sua escala/,
  );
  assert.equal((await admin.cmd("arrive", dispatch)).state, "working");
  await originIntact();

  // Changes in the institutional team take effect on the very next read.
  await db`update commission_responsibles set active=false where commission_id in (fake(103),fake(104))`;
  assert.deepEqual(await eligible(), []);
  const empty = await admin.cmd("team", {
    ...manual,
    name: "Sem integrantes institucionais",
  });
  assert(empty.shift_id);
  await db`update commission_responsibles set active=true where person_id=fake(907) and commission_id=fake(103)`;
  assert.deepEqual(
    (await eligible()).map((p) => p.id),
    [uuid(907)],
  );
  console.log(
    "PASS official aliases, leadership, active volunteer without an account, isolation by organization and commission, current eligibility on read and write, prior schedules, external-only crew and central dispatch, idempotency, zero participants, role and shift privacy",
  );
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh({ until: 70 });
  try {
    await check(db);
  } finally {
    await db.end();
  }
}
