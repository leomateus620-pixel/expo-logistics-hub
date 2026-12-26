import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { fresh, actor, unchanged } from "./local-db.mjs";
import { setup } from "./service.mjs";
import { day, pdf, proof, image } from "./documents-safety.mjs";
const draft = {
  agency: "Entidade de ensaio",
  department: "Montagem",
  recipient: "Destinatário de teste",
  city: "Cidade de ensaio",
  date: day(-5),
  deadline: day(-1),
  subject: "Solicitação genérica de ensaio",
  request: "Registro de ensaio",
  place: "Pavilhão de ensaio",
  body: "Documento sintético sem valor oficial.",
  signatory: "Função de ensaio",
};
const template = {
  kind: "letter",
  title: "Minuta para ensaio",
  body: "À {{orgao}}\n{{assunto}}\n{{texto}}",
};
const scope = "Série de homologação";
const transition = (api, item, state, d = {}) =>
  api.cmd("letter_state", {
    id: item.id,
    version: item.version,
    confirmed: true,
    state,
    ...d,
  });
const numbering = async (api, item) =>
  transition(api, await transition(api, item, "review"), "numbering");
const numbered = async (api, item, number) =>
  api.cmd("letter_number", {
    id: item.id,
    version: item.version,
    confirmed: true,
    number,
  });
const reference = async (api, id, bytes = pdf("letter")) => {
  const file = await api.cmd("file", bytes);
  await api.cmd("file_commit", { id: file.id, letter_id: id });
  return file.id;
};
async function configure(api) {
  const { revision } = await api.read("revision");
  return api.cmd("settings", { version: revision, numbering_scope: scope });
}
export async function check(db) {
  const fixed = await unchanged(db);
  const { admin: a, c, grant, location } = await setup(db);
  const office = actor(db, 7, c),
    issuer = actor(db, 8, c),
    models = actor(db, 9, c);
  await grant(7, "office");
  await grant(8, "issue");
  await grant(9, "templates");
  const read = async (id) => (await office.read("letter", { id })).data;
  const file = await office.cmd("file", pdf("letter", "Provisório"));
  const place = await location(1);
  const first = await office.cmd("letter", {
    ...draft,
    location_id: place,
    attachments: [file.id],
  });
  assert.equal(first.state, "draft");
  const pending = await read(first.id);
  assert.equal(pending.template, null);
  assert.equal(pending.attachments[0].id, file.id);
  assert.equal(pending.attachments[0].mime, "application/pdf");
  await a.read("letter", { id: first.id });
  await assert.rejects(
    actor(db, 6, c).read("letter", { id: first.id }),
    /restrita/,
  );
  await assert.rejects(
    office.cmd("issue_letter", { ...first, confirmed: true }),
    { code: "42501" },
  );
  await assert.rejects(
    issuer.cmd("issue_letter", { ...first, confirmed: true }),
    /número/,
  );
  await assert.rejects(transition(office, first, "signed"), /fase/);
  await assert.rejects(office.cmd("letter", { ...draft, ...first }), /motivo/);
  const ready = await numbering(office, first);
  const number = "00017-A/2028";
  await assert.rejects(numbered(office, ready, number), /escopo/);
  await configure(a);
  const noModel = await numbered(office, ready, number);
  const old = await reference(office, first.id);
  await assert.rejects(
    transition(office, noModel, "signed", { file_id: old }),
    /modelo/,
  );
  assert.equal((await read(first.id)).number, number);
  await assert.rejects(
    models.cmd("template", { ...template, body: "{{variavel_invalida}}" }),
    /variáveis/,
  );
  await assert.rejects(office.cmd("template", template), { code: "42501" });
  const model = await models.cmd("template", template);
  assert.deepEqual((await office.read("templates")).data, []);
  assert.equal((await models.read("templates")).data.length, 1);
  await assert.rejects(
    models.cmd("approve_template", { ...model, confirmed: true }),
  );
  const approved = await models.cmd("approve_template", { ...model, ...proof });
  assert.ok(approved.approved_at);
  assert.equal((await office.read("templates")).data[0].id, model.id);
  await assert.rejects(
    models.cmd("approve_template", { ...model, ...proof }),
    /vigente/,
  );
  const revision = await office.cmd("letter", {
    ...draft,
    ...noModel,
    location_id: place,
    template_id: model.id,
    ...proof,
  });
  assert.equal(revision.number, number);
  assert.equal(revision.state, "draft");
  assert.equal(revision.revision, 2);
  const signature = await transition(
    office,
    await transition(office, revision, "review"),
    "signature",
  );
  await assert.rejects(
    issuer.cmd("issue_letter", { ...signature, ...proof }),
    /PDF/,
  );
  await assert.rejects(
    transition(office, signature, "signed", { file_id: old }),
    /PDF/,
  );
  const png = await reference(office, first.id, { ...image, kind: "letter" });
  await assert.rejects(
    transition(office, signature, "signed", { file_id: png }),
    /PDF/,
  );
  const bytes = pdf("letter", "Via de ensaio para conferir o vínculo");
  const signedFile = await reference(office, first.id, bytes);
  const signed = await transition(office, signature, "signed", {
    file_id: signedFile,
  });
  const signedView = await read(first.id);
  assert.equal(signedView.signed_file_id, signedFile);
  assert.equal(signedView.issued_at, null);
  assert.equal(signedView.template.body, template.body);
  assert.equal(signedView.attachments.length, 1);
  assert.equal(signedView.versions.length, 2);
  assert.equal(signedView.versions[0].signed_file_id, signedFile);
  await assert.rejects(
    transition(office, signed, "sent", { protocol: "TESTE" }),
    /fase/,
  );
  const key = randomUUID();
  const issued = await issuer.cmd("issue_letter", { ...signed, ...proof }, key);
  assert.equal(issued.state, "issued");
  assert.deepEqual(
    issued,
    await issuer.cmd("issue_letter", { ...signed, ...proof }, key),
  );
  await assert.rejects(issuer.cmd("issue_letter", { ...signed, ...proof }), {
    code: "PT409",
  });
  const signedDto = (await issuer.read("letter", { id: first.id })).data;
  assert.ok(signedDto.issued_at);
  assert.equal(
    signedDto.checksum,
    createHash("sha256")
      .update(Buffer.from(bytes.bytes, "base64"))
      .digest("hex"),
  );
  assert.equal(
    (
      await office.read("letters", {
        state: "issued",
        q: "00017",
        sector: "Pavilhões",
      })
    ).data.total,
    1,
  );
  assert.equal(
    (
      await office.read("letters", {
        state: "overdue",
        from: day(-5),
        to: day(-4),
      })
    ).data.total,
    1,
  );
  assert.equal((await office.read("letters", { to: day(-5) })).data.total, 0);
  console.log(
    "D02 PASS draft, absent numbering scope, absent model, missing/stale signed file, explicit issue and digest",
  );
  await assert.rejects(transition(office, issued, "sent"), /protocolo/);
  await assert.rejects(
    transition(office, issued, "sent", { manual: true }),
    /protocolo/,
  );
  const sent = await transition(office, issued, "sent", {
    manual: true,
    reason: "Simulação de registro manual controlado",
  });
  assert.equal((await office.read("letters")).data.counts.sent, 1);
  await assert.rejects(transition(office, sent, "answered"), /resposta/);
  const responseFile = await reference(
    office,
    first.id,
    pdf("letter", "Resposta de ensaio"),
  );
  const answered = await transition(office, sent, "answered", {
    file_id: responseFile,
    protocol: "RES-0009",
  });
  assert.equal((await office.read("letters")).data.counts.overdue, 0);
  const closed = await transition(office, answered, "closed");
  const before = await read(first.id);
  assert.equal(
    before.history.find((e) => e.state === "answered").protocol,
    "RES-0009",
  );
  assert.equal(before.history.find((e) => e.state === "sent").manual, true);
  assert.equal(
    before.history.find((e) => e.state === "signed").file_id,
    signedFile,
  );
  assert.equal(before.history.length, closed.version);
  const amendments = await office.cmd("letter", {
    ...draft,
    ...closed,
    ...proof,
    template_id: model.id,
    body: "Versão retificada",
    attachments: [],
  });
  const after = await read(first.id);
  assert.equal(after.number, number);
  assert.equal(after.signed_file_id, null);
  assert.equal(after.issued_at, null);
  assert.equal(after.attachments.length, 0);
  assert.deepEqual(after.versions.slice(1), before.versions);
  assert.deepEqual(after.history.slice(1), before.history);
  const revise = await numbering(office, amendments);
  await assert.rejects(numbered(office, revise, "00018-A/2028"), /preserva/);
  const verify = await numbered(office, revise, number);
  await assert.rejects(
    transition(office, verify, "signed", { file_id: signedFile }),
    /PDF/,
  );
  const newfile = await reference(office, first.id);
  const signedAgain = await transition(office, verify, "signed", {
    file_id: newfile,
  });
  const newer = await models.cmd("template", {
    ...template,
    title: "Modelo posterior de ensaio",
    body: "Novo\n{{texto}}",
  });
  await models.cmd("approve_template", { ...newer, ...proof });
  await assert.rejects(
    issuer.cmd("issue_letter", { ...signedAgain, ...proof }),
    /modelo/,
  );
  assert.equal((await read(first.id)).versions[1].checksum, before.checksum);
  console.log(
    "D02 PASS issue, dispatch, answer and closure are distinct; immutable revision after template replacement",
  );
  const base = { ...draft, template_id: newer.id };
  const competing = await Promise.all(
    [0, 1].map(async () => numbering(office, await office.cmd("letter", base))),
  );
  const next = "00018-B/2028";
  const race = await Promise.allSettled(
    competing.map((record, j) =>
      numbered(office, record, j === 0 ? next : "00018-b/2028"),
    ),
  );
  assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(
    race.filter((x) => x.status === "rejected" && x.reason.code === "PT409")
      .length,
    1,
  );
  const loser = competing[race.findIndex((x) => x.status === "rejected")];
  await assert.rejects(numbered(office, loser, "00017-a / 2028"), {
    code: "PT409",
  });
  const unused = await numbered(office, loser, "00019-B/2028");
  await assert.rejects(
    transition(office, unused, "signed", { file_id: signedFile }),
    /arquivo/,
  );
  await assert.rejects(transition(office, unused, "cancelled"), /fase/);
  const cancelled = await transition(office, unused, "cancelled", proof);
  assert.equal(cancelled.state, "cancelled");
  const future = (await a.cmd("edition", { edition: 2030 })).id;
  const futureOffice = actor(db, 7, future);
  const futureAdmin = actor(db, 1, future);
  await configure(futureAdmin);
  await futureAdmin.cmd("grant", {
    ...proof,
    actor: (await db`select fake(7) id`)[0].id,
    task: "office",
    active: true,
  });
  const n2 = await numbering(
    futureOffice,
    await futureOffice.cmd("letter", draft),
  );
  await assert.rejects(numbered(futureOffice, n2, number), { code: "PT409" });
  await assert.rejects(
    futureOffice.cmd("letter", { ...draft, template_id: model.id }),
    /homologado/,
  );
  await assert.rejects(
    futureOffice.cmd("letter", { ...draft, attachments: [file.id] }),
    /anexo/,
  );
  await assert.rejects(futureOffice.read("file", { id: signedFile }), {
    code: "42501",
  });
  await grant(8, "issue", false);
  await assert.rejects(
    issuer.cmd("issue_letter", { ...signed, ...proof }, key),
    { code: "42501" },
  );
  await assert.rejects(issuer.read("file", { id: signedFile }), {
    code: "42501",
  });
  assert.equal(
    (
      await db`select count(*)::int n from infra.letter_issues where context_id=${c}`
    )[0].n,
    1,
  );
  console.log(
    "D02 PASS one number under concurrent requests, organization-wide series, revoked permissions rechecked before replay",
  );
  await fixed();
}
if (import.meta.url === "file://" + process.argv[1]) {
  const db = await fresh();
  try {
    await check(db);
  } finally {
    await db.end();
  }
}
