// Functional browser checks, no client fixture for a single Infrastructure read or write.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { actor, uuid } from "./local-db.mjs";
import { contact } from "./service.mjs";
const app = await start(),
  browser = await chromium.launch({ channel: "chrome" });
const root = origin + "/comissoes/infraestrutura";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const input = (p, key) => p.locator('[name="' + key + '"]');
const result = {};
const sessions = [];
try {
  const desk = await browserSession(browser, app.db, 1, {
    width: 1366,
    height: 800,
  });
  const worker = await browserSession(browser, app.db, 2);
  sessions.push(desk, worker);
  const p = desk.page,
    w = worker.page,
    dialog = p.getByRole("dialog");
  await p.goto(root);
  await button(p, "Nova demanda").click();
  await input(dialog, "service").selectOption("energy");
  await input(dialog, "location_id").selectOption({
    label: "TESTE-1 · Ponto 1",
  });
  await input(dialog, "ready").check();
  await input(dialog, "contact").fill("Contato de homologação");
  await input(dialog, "description").fill("Receber equipe pelo acesso leste");
  await input(dialog, "phone").fill("55999999999");
  await button(dialog, "Salvar rascunho").click();
  await dialog.getByText("Rascunho salvo no servidor.").waitFor();
  await p.keyboard.press("Escape");
  await p.reload();
  await button(p, "Nova demanda").click();
  await button(dialog, "Retomar rascunho").click();
  assert.equal(await input(dialog, "service").inputValue(), "energy");
  assert.equal(
    await input(dialog, "contact").inputValue(),
    "Contato de homologação",
  );
  assert.equal(await input(dialog, "ready").isChecked(), false);
  assert.equal(
    (await actor(app.db, 4, app.c).read("draft", { key: "request.new" })).data,
    null,
  );
  assert(
    !(
      await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
    ).includes("Contato de homologação"),
  );
  await desk.shot("rascunho");
  await input(dialog, "company").fill(contact.company);
  await input(dialog, "email").fill(contact.email);
  await input(dialog, "ready").check();
  await input(dialog, "clear").check();
  await button(dialog, "Registrar e conferir duplicidade").click();
  await button(p, "Colocar na fila").waitFor();
  const first = (await app.admin.read("requests")).data.rows[0];
  assert.deepEqual(
    (await app.admin.read("draft", { key: "request.new" })).data,
    {},
  );
  result.draft =
    "saved, resumed after reload, other actor denied, confirmations excluded, cleared after submission";
  console.log("PASS protected draft");
  await p.getByText("Revisão do atendimento", { exact: true }).click();
  await button(p, "Alterar prioridade").click();
  await input(dialog, "priority").selectOption("1");
  await input(dialog, "reason").fill("Texto preservado no conflito");
  const updated = await app.admin.cmd("priority", {
    id: first.id,
    version: first.version,
    priority: 2,
    reason: "Solicitação prioritária de ensaio",
  });
  await dialog.getByText(/O registro mudou/).waitFor();
  assert.equal(
    await input(dialog, "reason").inputValue(),
    "Texto preservado no conflito",
  );
  assert(await button(dialog, "Alterar prioridade").isDisabled());
  await desk.shot("conflito");
  await p.keyboard.press("Escape");
  result.staleForm = "preserved and blocked";
  console.log("PASS version conflict");
  const ready = await app.admin.cmd("queue", updated);
  const assigned = await app.admin.cmd("claim", {
    ...ready,
    shift_id: app.shift_id,
  });
  await w.goto(root + "/demandas/" + assigned.id);
  await button(w, "Registrar chegada").click();
  await button(w, "Registrar visita").click();
  const visit = w.getByRole("dialog");
  await input(visit, "no_photo_reason").fill(
    "Conexão interrompida durante o ensaio",
  );
  await input(visit, "confirmed").check();
  await worker.ctx.setOffline(true);
  await w.waitForFunction(() => !navigator.onLine);
  await button(visit, "Confirmar visita").click();
  await button(visit, "Retomar envio").waitFor();
  assert.equal(
    (await app.admin.read("request", { id: first.id })).data.state,
    "working",
  );
  await worker.shot("visita-sem-rede");
  await worker.ctx.setOffline(false);
  await w.waitForFunction(() => navigator.onLine);
  await button(visit, "Retomar envio").click();
  await w.getByRole("heading", { name: "Meu próximo atendimento" }).waitFor();
  const done = (await app.admin.read("request", { id: first.id })).data;
  assert.equal(done.state, "done");
  assert.equal(done.events.filter((x) => x.action === "finish").length, 1);
  result.offline = "single committed visit after retry";
  console.log("PASS offline resume");
  await p.goto(root + "/equipes");
  await button(p, "Nova equipe").click();
  await input(dialog, "name").fill("Turno de apoio");
  await input(dialog, "specialty").selectOption("energy");
  await input(dialog, "responsible").selectOption({ label: "Voluntário 10" });
  const localDate = (n) =>
    new Date(Date.now() + (n - 3) * 3600 * 1000).toISOString().slice(0, 16);
  await input(dialog, "starts_at").fill(localDate(-1));
  await input(dialog, "ends_at").fill(localDate(4));
  await button(dialog, "Nova equipe").click();
  await p.getByRole("heading", { name: "Turno de apoio" }).waitFor();
  await desk.shot("equipes");
  const second = (await app.admin.read("teams")).data.find(
    (t) => t.name === "Turno de apoio",
  );
  assert(second.shifts[0].people.includes("Voluntário 10"));
  assert.equal(
    (await actor(app.db, 10, app.c).read("teams")).data[0].name,
    second.name,
  );
  result.N03 = "assigned existing volunteer, new shift visible to its member";
  console.log("PASS N03 scheduling");
  const b = await app.admin.cmd("open", {
    ...contact,
    location_hint: "TESTE-2",
  });
  const attempts = await app.admin.cmd("claim", {
    ...(await app.admin.cmd("queue", b)),
    shift_id: app.shift_id,
  });
  await w.goto(root + "/demandas/" + attempts.id);
  await button(w, "Registrar chegada").waitFor();
  await worker.ctx.setOffline(true);
  await w.waitForFunction(() => !navigator.onLine);
  await button(w, "Registrar chegada").click();
  await w
    .getByText(/Aguardando envio/)
    .first()
    .waitFor();
  const unassigned = await app.admin.cmd("unassign", {
    ...attempts,
    reason: "Troca de turno em ensaio",
  });
  const reassigned = await app.admin.cmd("claim", {
    ...unassigned,
    shift_id: second.shifts[0].id,
  });
  await worker.ctx.setOffline(false);
  await w.waitForFunction(() => navigator.onLine);
  await w.getByText("Atendimento indisponível").waitFor();
  assert.equal(await button(w, "Registrar chegada").count(), 0);
  await assert.rejects(actor(app.db, 2, app.c).cmd("arrive", attempts), {
    code: "PT409",
  });
  assert.equal(
    (await app.admin.read("request", { id: reassigned.id })).data.team,
    second.name,
  );
  await worker.shot("reatribuido");
  result.F09 = "reassigned while offline, obsolete arrival rejected with PT409";
  console.log("PASS F09 reallocation");
  await p.goto(root + "/demandas");
  await p.getByText(b.protocol, { exact: false }).first().waitFor();
  await desk.shot("demandas");
  await p.getByRole("button", { name: "Filtros de período e setor" }).click();
  await input(dialog, "setor").fill("Pavilhões");
  await button(dialog, "Aplicar filtros").click();
  await p.locator("button.if-ticket").first().waitFor();
  await p
    .getByRole("combobox", { name: "Situação", exact: true })
    .selectOption("assigned");
  await p.getByRole("link", { name: "Abrir ficha completa" }).click();
  await p.getByRole("link", { name: "Voltar · Demandas" }).click();
  await p.getByRole("combobox", { name: "Situação", exact: true }).waitFor();
  assert.equal(new URL(p.url()).searchParams.get("setor"), "Pavilhões");
  assert.equal(new URL(p.url()).searchParams.get("estado"), "assigned");
  await p
    .getByRole("searchbox", { name: "Buscar demanda" })
    .fill("local-nao-cadastrado");
  await p.getByText("Nenhum resultado neste filtro").waitFor();
  await p.getByRole("button", { name: "Limpar filtros" }).click();
  await p.getByText(b.protocol, { exact: false }).first().waitFor();
  result.navigation = "shared period, state and sector, no results and reset";
  await p.goto(root + "/inexistente");
  await p.getByText("Destino não encontrado").waitFor();
  await p.getByRole("link", { name: "Abrir painel" }).click();
  await p.getByRole("heading", { name: "Central de operação" }).waitFor();
  await p.goto(root + "/dashboard?edicao=2050");
  await p.getByText("Edição indisponível").waitFor();
  await p.getByRole("link", { name: "Abrir edição atual" }).click();
  await p.getByRole("heading", { name: "Central de operação" }).waitFor();
  console.log(
    "PASS filtered return, invalid path and inaccessible edition recovery",
  );
  for (const s of sessions) {
    assert.deepEqual(
      s.errors.filter((e) => !/Atendimento não encontrado/.test(e.message)),
      [],
    );
    assert.deepEqual(s.unexpected, []);
  }
  await app.snapshot();
  await writeFile(folder + "/flows.json", JSON.stringify(result, null, 2));
} catch (e) {
  for (const [i, s] of sessions.entries()) {
    console.log(
      "failure",
      i,
      new URL(s.page.url()).pathname,
      s.errors.slice(-3),
      s.calls.slice(-2),
    );
    await s.shot("falha-fluxos-" + i);
  }
  throw e;
} finally {
  await browser.close();
  await app.close();
}
