// Check the upgrade of an existing edition, not just the initial permissions
// of a new test account. No assignments or memberships are changed by the migration.
import assert from "node:assert/strict";
import {
  actor,
  asActor,
  fresh,
  migrate,
  unchanged,
  uuid,
} from "./local-db.mjs";

const denied = { code: "42501" };
const all = [
  "adjust",
  "audit",
  "central",
  "coord",
  "cost",
  "field",
  "grant",
  "issue",
  "office",
  "safety",
  "stock",
  "technical",
  "templates",
  "view",
];
const db = await fresh({ until: 73 });
try {
  const [{ id: c }] = await db`select id from infra.contexts`;
  const admin = actor(db, 1, c);
  const rights = async (id) => (await actor(db, id, c).read("revision")).data;
  const reviewers = async () =>
    (await db`select id from infra.reviewer_list(${c}) order by id`).map(
      (x) => x.id,
    );
  const context = async () =>
    (await admin.call("infra_context", [uuid(102)]))[0];
  const coord = ["central", "coord", "view"];
  assert.deepEqual(await rights(1), ["central", "coord", "grant", "view"]);
  await assert.rejects(admin.read("safety"), denied);
  await db`insert into public.user_capabilities (org_id,user_id,capability)
    values(fake(102),fake(11),'admin_access'),(fake(102),fake(12),'full_access')`;
  await admin.cmd("grant", {
    actor: uuid(4),
    task: "safety",
    active: true,
    reason: "Teste de atualização",
  });
  const intact = await unchanged(db);
  const grants = () => db`select * from infra.grants order by actor,task`;
  const original = await grants();
  assert.deepEqual(await reviewers(), [uuid(4)]);
  await migrate(db, "0074_infra_admin_rights.sql");
  assert.deepEqual(await grants(), original);
  assert.deepEqual(await rights(1), all);
  assert.deepEqual((await context()).rights, all);
  assert.deepEqual(await reviewers(), [uuid(1), uuid(4)]);
  assert.deepEqual(await rights(4), ["safety", "view"]);
  assert.deepEqual(await rights(2), ["field", "view"]);
  assert.deepEqual(await rights(6), coord);
  for (const id of [11, 12]) assert.deepEqual(await rights(id), ["view"]);
  for (const id of [null, 3, 5])
    await assert.rejects(actor(db, id, c).read("revision"), denied);
  await assert.rejects(
    asActor(db, 1, (tx) => tx`select public.infra_read(${c},'safety')`, true),
    denied,
  );
  await assert.rejects(
    asActor(db, 1, (tx) => tx`select infra.rights(${c},fake(1))`),
    denied,
  );
  await assert.rejects(
    asActor(db, 1, (tx) => tx`select * from infra.grants`),
    denied,
  );
  await admin.read("safety");
  const write = {
    name: "Instalação de ensaio",
    specialty: "Pintura",
    owner_id: uuid(302),
  };
  const key = "c06329f7-c36f-43ad-b97e-8b409cb39b91";
  await admin.cmd("supplier", write, key);
  await intact();
  // Simulate changes by the organization only inside the disposable fixture.
  await db`update public.org_members set role='gestor' where user_id=fake(1)`;
  assert.deepEqual(await rights(1), coord);
  assert.deepEqual(await reviewers(), [uuid(4)]);
  await assert.rejects(admin.read("safety"), denied);
  await assert.rejects(admin.cmd("supplier", write, key), denied);
  await db`update public.org_members set role='admin',is_active=false where user_id=fake(1)`;
  assert.equal(await context(), undefined);
  await assert.rejects(admin.read("revision"), denied);
  await db`update public.org_members set is_active=true where user_id=fake(1)`;
  assert.deepEqual(await rights(1), all);
  await db`update public.map_projects set is_archived=true where org_id=fake(102)`;
  await assert.rejects(admin.read("revision"), denied);
  assert.deepEqual(await reviewers(), []);
  console.log(
    "N04 PASS admin 4 → 14, delegated safety preserved, organization and session isolated, direct SQL denied, demotion and replay checked.",
  );
} finally {
  await db.end();
}
