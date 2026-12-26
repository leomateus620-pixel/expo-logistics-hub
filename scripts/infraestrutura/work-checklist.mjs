// The same real RPCs drive the park, the portfolio, and the evidence archive.
// Reject a release if any step, marker, scope, or private evidence diverges.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fresh, actor, uuid, unchanged, migrate } from "./local-db.mjs";
import { setup } from "./service.mjs";
import { day, image, pdf } from "./documents-safety.mjs";

const db = await fresh({ until: 75 });
try {
  await db`insert into commissions(id,org_id,slug,nome) values(fake(905),fake(102),'outra','Outra comissão')`;
  await db`insert into commission_responsibles(org_id,commission_id,person_id,active) values(fake(102),fake(905),fake(303),true)`;
  await db`update commercial_lots set block='V', lot_number='42' where entity_id=fake(401)`;
  const untouched = await unchanged(db);
  const { c, admin } = await setup(db);
  // Preserve an in-progress work recorded before the commission rule.
  const legacy = await admin.cmd("work", {
    mode: "temporary",
    title: "Frente já medida",
    discipline: "Montagem",
    place: "Pavilhão",
    sector: "Parque",
    owner_id: uuid(303),
    method: "weighted",
    steps: [
      { title: "Instalação", weight: 60 },
      { title: "Revisão", weight: 40 },
    ],
  });
  const history = async () =>
    (await admin.read("work", { id: legacy.id })).data;
  await admin.cmd("work_state", {
    id: legacy.id,
    version: legacy.version,
    state: "running",
    confirmed: true,
  });
  const prior = await history();
  await admin.cmd("progress", {
    id: legacy.id,
    version: prior.version,
    milestone_id: prior.steps.find((item) => item.title === "Instalação").id,
    percent: 50,
    date: day(-1),
  });
  const before = await history();
  await migrate(db, "0076_infra_work_checklist.sql");
  const after = await history();
  assert.equal(after.progress, 30);
  assert.equal(after.owner_id, before.owner_id);
  assert.equal(after.owner_name, before.owner_name);
  assert.deepEqual(
    after.steps.map((x) => x.id).sort(),
    before.steps.map((x) => x.id).sort(),
  );
  assert.deepEqual(after.measurements, before.measurements);
  const owner = actor(db, 2, c),
    other = actor(db, 10, c);
  const denied = { code: "42501" };
  const origin = (await admin.read("work_origin", { id: uuid(401) })).data;
  assert.equal(origin.label, "Quadra V · Lote 42");
  const steps = ["Preparar", "Isolar", "Montar", "Testar", "Entregar"].map(
    (title) => ({ title }),
  );
  const create = {
    mode: "temporary",
    title: "Revisão da entrada",
    discipline: "Montagem",
    sector: "Administração",
    entity_id: origin.id,
    place: origin.label,
    owner_id: uuid(302),
    method: "checklist",
    steps: steps.slice(0, 4),
  };
  await assert.rejects(
    admin.cmd("work", { ...create, owner_id: uuid(303) }),
    /comissão/i,
  );
  await assert.rejects(
    admin.cmd("work", { ...create, external_owner: "Outro nome" }),
  );
  await assert.rejects(admin.cmd("work", { ...create, steps: [] }));
  await assert.rejects(
    admin.cmd("work", { ...create, entity_id: uuid(99999) }),
  );
  await assert.rejects(
    admin.cmd("work", { ...create, place: "Outro local" }),
    /local mudou/,
  );
  const external = await admin.cmd("work", {
    ...create,
    mode: "recurring",
    periodicity: "month",
    occurrence: "2028",
    owner_id: undefined,
    external_owner: "  Apoio local  ",
  });
  assert.equal(
    (await admin.read("works", { q: "Apoio local" })).data.rows[0].owner_name,
    "Apoio local",
  );
  // A new cycle retains its location and plan, never the previous acceptance.
  const cycle = await admin.cmd("next_work", {
    id: external.id,
    version: external.version,
    destination: c,
    confirmed: true,
    occurrence: "2028-02",
    scope: "Revisão mensal",
    owner_id: uuid(302),
  });
  const recurring = async () =>
    (await owner.read("work", { id: cycle.id })).data;
  const initial = await recurring();
  assert.equal(initial.entity_id, origin.id);
  assert.equal(initial.owner_id, uuid(302));
  assert.equal(initial.steps.length, 4);
  assert.equal(initial.progress, 0);
  await owner.cmd("milestone", {
    id: cycle.id,
    version: initial.version,
    milestone_id: initial.steps[0].id,
    date: day(0),
    confirmed: true,
  });
  const running = await recurring();
  assert.equal(running.progress, 25);
  const extra = {
    id: cycle.id,
    version: running.version,
    title: steps[4].title,
  };
  await assert.rejects(
    owner.cmd("milestone", { ...extra, title: "  PREPARAR  " }),
  );
  await owner.cmd("milestone", extra);
  const revised = await recurring();
  assert.equal(revised.progress, 20);
  assert.equal(revised.steps[0].completed_by, uuid(2));
  assert.equal(revised.measurements.length, 2);
  const staged = await owner.cmd("file", {
    ...image,
    kind: "work",
    work_id: cycle.id,
  });
  await admin.cmd("work", {
    id: cycle.id,
    version: revised.version,
    owner_id: uuid(310),
    reason: "Troca na escala",
  });
  assert.equal((await recurring()).can_check, false);
  await assert.rejects(
    owner.cmd("file_commit", { id: staged.id, work_id: cycle.id }),
    denied,
  );
  await assert.rejects(
    owner.cmd("milestone", {
      ...extra,
      version: (await recurring()).version,
      title: "Revisar",
    }),
    denied,
  );
  assert.equal(
    (await other.read("work", { id: cycle.id })).data.can_check,
    true,
  );
  const ref = await admin.cmd("work", create);
  const { id } = ref;
  const read = async (user = owner) => (await user.read("work", { id })).data;
  const marker = async () =>
    (await admin.read("layers")).data.works.find((x) => x.id === id);
  assert.equal((await marker()).entity_id, origin.id);
  assert.equal((await marker()).mode, "temporary");
  assert.equal((await marker()).progress, 0);
  assert.equal((await read()).can_check, true);
  assert.equal((await read(other)).can_check, false);
  const add = { id, version: ref.version, title: steps[4].title };
  await assert.rejects(other.cmd("milestone", add), denied);
  await owner.cmd("milestone", add);
  await assert.rejects(owner.cmd("milestone", add), { code: "PT409" });
  const plan = (await read()).steps;
  assert.deepEqual(
    plan.map((s) => s.title),
    steps.map((s) => s.title),
  );
  const link = { work_id: id, milestone_id: plan[2].id };
  const file = await owner.cmd("file", { ...image, kind: "work", ...link });
  await assert.rejects(
    owner.cmd("file_commit", { id: file.id, ...link, work_id: external.id }),
    denied,
  );
  await assert.rejects(
    admin.cmd("file_commit", {
      id: (await admin.cmd("file", { ...image, kind: "work" })).id,
      ...link,
      work_id: external.id,
    }),
  );
  await owner.cmd("file_commit", { id: file.id, ...link });
  const doc = await admin.cmd("file", pdf("work"));
  await admin.cmd("file_commit", { id: doc.id, ...link });
  assert.equal((await owner.read("files", link)).data.total, 2);
  assert.equal(
    (await admin.read("files", { q: "Montar" })).data.rows[0].milestone_name,
    "Montar",
  );
  assert.equal(
    (await owner.read("files", { work_id: id, milestone_id: plan[1].id })).data
      .total,
    0,
  );
  await assert.rejects(other.read("file", { id: file.id }), denied);
  const next = await admin.cmd("file", { ...image, kind: "work" });
  await admin.cmd("file_commit", {
    id: next.id,
    previous_id: file.id,
    milestone_id: plan[0].id,
  });
  assert.equal(
    (await admin.read("files", { id: next.id })).data.rows[0].milestone_id,
    link.milestone_id,
  );
  for (const [index, step] of plan.entries()) {
    const key = randomUUID();
    const check = {
      id,
      version: (await read()).version,
      milestone_id: step.id,
      date: day(index - 4),
      confirmed: true,
    };
    if (!index) {
      await assert.rejects(
        owner.cmd("milestone", { ...check, date: day(1) }),
        /futura/,
      );
      await assert.rejects(
        owner.cmd("milestone", { ...check, confirmed: false }),
      );
      await assert.rejects(admin.cmd("progress", { ...check, percent: 100 }));
    }
    const receipt = await owner.cmd("milestone", check, key);
    assert.equal(
      (await owner.cmd("milestone", check, key)).version,
      receipt.version,
    );
    const w = await read();
    assert.equal(w.steps[index].completed_on, check.date);
    assert.equal(w.progress, (index + 1) * 20);
    assert.equal(w.state, index < 4 ? "running" : "done");
    assert.equal((await marker()).progress, w.progress);
    assert.equal((await marker()).state, w.state);
    assert.equal(
      (await admin.read("works", { id })).data.rows[0].progress,
      w.progress,
    );
  }
  assert.equal((await read()).measurements.length, 5);
  const active = { work_state: "active" };
  assert.equal(
    (await admin.read("layers", active)).data.works.some((m) => m.id === id),
    false,
  );
  const focused = (await admin.read("layers", { ...active, selected_work: id }))
    .data.works;
  assert.equal(
    focused.filter((m) => m.id === id && m.progress === 100).length,
    1,
  );
  assert.equal(
    (await admin.read("layers", { selected_work: id })).data.works.filter(
      (m) => m.id === id,
    ).length,
    1,
  );
  const center = await admin.cmd("cost_center", { label: "Obra", code: "P" });
  const permanent = await admin.cmd("work", {
    ...create,
    mode: "permanent",
    scope: "Instalação",
    executor: "Equipe",
    technician: "Técnico",
    center_id: center.id,
    planned_start: day(-1),
    due: day(1),
    steps: [steps[0]],
  });
  const inspect = async () =>
    (await owner.read("work", { id: permanent.id })).data;
  const finish = {
    id: permanent.id,
    version: permanent.version,
    milestone_id: (await inspect()).steps[0].id,
    date: day(0),
    confirmed: true,
  };
  await assert.rejects(owner.cmd("milestone", finish), /evidência final/);
  assert.equal((await inspect()).progress, 0);
  const photo = await owner.cmd("file", {
    ...image,
    kind: "work",
    work_id: permanent.id,
  });
  await owner.cmd("file_commit", {
    id: photo.id,
    work_id: permanent.id,
    milestone_id: finish.milestone_id,
  });
  assert.equal((await owner.cmd("milestone", finish)).state, "done");
  await untouched();
  console.log(
    "PASS works × 3, owner-only steps, 0→100%, markers, photo/PDF forks, atomic final acceptance",
  );
} finally {
  await db.end();
}
