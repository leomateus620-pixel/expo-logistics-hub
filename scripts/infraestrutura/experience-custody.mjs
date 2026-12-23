import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { jsPDF } from "jspdf";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { actor, uuid } from "./local-db.mjs";
import { reason, address, confirmed, portable } from "./stock-setup.mjs";
import { one, reconciled, stockAt } from "./stock-flow.mjs";
import { terms } from "./stock-loan.mjs";
import { running } from "./works.mjs";

const app = await start(),
  a = app.admin,
  browser = await chromium.launch({ channel: "chrome" });
const root = origin + "/comissoes/infraestrutura/materiais";
const only = await browserSession(browser, app.db, 1, {
  width: 1440,
  height: 975,
});
const p = only.page,
  d = p.getByRole("dialog");
const by = (node, name) => node.getByRole("button", { name, exact: true });
const click = (name) => by(p, name).click();
const field = (name, node = d) => node.locator('[name="' + name + '"]');
const fill = (name, value, node) => field(name, node).fill(String(value));
const pick = (name, value, node) => field(name, node).selectOption(value);
const wait = (label) =>
  p
    .getByText(label, { exact: true })
    .filter({ visible: true })
    .first()
    .waitFor();
const close = async (name) => {
  await by(d, name).click();
  await d.waitFor({ state: "hidden" });
};
const confirm = async (name) => {
  await field("confirmed").check();
  await close(name);
};
const shot = async (name) => {
  await p.locator("[data-sonner-toast]").first().waitFor({ state: "hidden" });
  await only.shot(name);
};
const save = async (label, name) => {
  const got = p.waitForEvent("download");
  await click(label);
  const pdf = await got;
  await pdf.saveAs(folder + "/" + name + ".pdf");
  assert.equal(
    (await readFile(folder + "/" + name + ".pdf")).subarray(0, 5).toString(),
    "%PDF-",
  );
};
try {
  const depot = await a.cmd("depot", {
    ...address,
    code: "H-1",
    label: "Depósito de ensaio",
  });
  const second = await a.cmd("depot", {
    ...address,
    code: "H-2",
    label: "Prateleira de teste",
  });
  const item = await a.cmd("item", portable);
  const current = () => stockAt(a, item.id);
  await p.goto(root + "?estado=counts");
  await click("Registrar contagem");
  await pick("item_id", item.id);
  await pick("depot_id", depot.id);
  await fill("counted", 30);
  await fill("reason", reason);
  await close("Enviar para revisão");
  await wait("Em revisão");
  await click("Aprovar contagem");
  await fill("reason", reason);
  await confirm("Confirmar ajuste");
  await wait("Aprovada");
  assert.equal((await current()).free, 30);
  const material = root + "?tipo=material&id=" + item.id;
  await p.goto(material);
  await click("Movimentar");
  await pick("movement", "transfer");
  await pick("depot_id", depot.id);
  await pick("destination_id", second.id);
  await fill("quantity", 30);
  await fill("reason", reason);
  await confirm("Transferir");
  await wait("H-2 · Contagem pendente");
  assert.equal((await current()).physical, 30);
  console.log("PASS counted, reviewed, transferred 30 with total unchanged");
  await click("Empréstimos");
  await click("Novo empréstimo");
  for (const [name, value] of Object.entries(terms)) await fill(name, value);
  await fill("due_at", "2030-01-01T12:00");
  await pick("line.0.item_id", item.id);
  await pick("line.0.depot_id", second.id);
  await fill("line.0.quantity", 10);
  await fill("line.0.notes", "Apto no ensaio");
  await close("Reservar e preparar termo");
  await wait("Sem modelo homologado. A entrega aguarda a aprovação do termo.");
  await save("Prévia do termo", "emprestimo-minuta");
  assert.equal((await current()).free, 20);
  const loanId = new URL(p.url()).pathname.split("/").pop();
  const loan = async () => (await a.read("loan", { id: loanId })).data;
  assert.equal((await loan()).state, "draft");
  const template = await a.cmd("template", {
    kind: "loan",
    title: "Termo de ensaio",
    body: "Somente para homologação local. Sem validade ou assinatura.",
  });
  await a.cmd("approve_template", { ...template, ...confirmed });
  await by(p, "Confirmar entrega").waitFor();
  await save("Prévia do termo", "emprestimo-termo");
  const pdf = new jsPDF();
  pdf.text("EXCLUSIVO DE ENSAIO - SEM ASSINATURA E SEM VALOR OFICIAL", 14, 18);
  await click("Confirmar entrega");
  await d.locator("input[type=file]").setInputFiles({
    name: "teste.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(pdf.output("arraybuffer")),
  });
  await confirm("Efetivar saída");
  await wait("Com o tomador · 10 un");
  const issued = await loan();
  assert.equal(issued.state, "issued");
  assert.equal(issued.template.id, template.id);
  await assert.rejects(
    actor(app.db, 2, app.c).read("file", { id: issued.file_id }),
  );
  await click("Registrar cobrança");
  await fill("reason", "Conferência de teste, sem contato externo");
  await close("Registrar cobrança");
  await click("Registrar devolução");
  await fill("line.0.quantity", 6);
  await pick("line.0.condition", "fit");
  await pick("line.0.depot_id", second.id);
  await by(d, "Adicionar item ou condição").click();
  await pick("line.1.loan_item_id", issued.lines[0].id);
  await fill("line.1.quantity", 2);
  await pick("line.1.condition", "damaged");
  await pick("line.1.depot_id", depot.id);
  await fill("line.1.notes", "Etiquetas danificadas no ensaio");
  await confirm("Confirmar recebimento");
  await p.reload();
  await wait("Com o tomador · 2 un");
  const partial = await loan(),
    result = await current();
  assert.equal(partial.state, "issued");
  assert.equal(partial.lines[0].remaining, 2);
  assert.equal(partial.returns.length, 2);
  assert.equal(result.damaged, 2);
  assert.equal(result.loaned, 2);
  assert.equal(result.free, 26);
  await shot("emprestimo-parcial");
  await save("Comprovante de devolução", "emprestimo-devolucao");
  await p.setViewportSize({ width: 375, height: 812 });
  await p.getByRole("button", { name: "Abrir menu" }).waitFor();
  assert.equal(
    await p.locator(".infra [aria-label='Edição da feira']").count(),
    0,
  );
  await shot("emprestimo-celular");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    0,
  );
  console.log(
    "O07 PASS draft preserved, scoped accepted fixture, 6 fit, 2 damaged and 2 held after reload",
  );
  await click("Registrar devolução");
  await fill("line.0.quantity", 2);
  await pick("line.0.condition", "inspection");
  await pick("line.0.depot_id", second.id);
  await confirm("Confirmar recebimento");
  await wait("Encerrado");
  assert.equal((await loan()).state, "closed");
  assert.equal((await current()).inspection, 2);
  const temp = {
    title: "Estrutura de homologação",
    mode: "temporary",
    owner_id: uuid(302),
    place: "Acesso de ensaio",
    sector: "Entrada",
    discipline: "Instalação",
    method: "direct",
    criterion: "Conferência física",
  };
  const active = await running(a, await a.cmd("work", temp));
  await p.goto(material);
  await click("Movimentar");
  await pick("movement", "field");
  await pick("depot_id", second.id);
  await pick("reference", "work");
  await pick("work_id", active.id);
  await fill("quantity", 5);
  await fill("custodian", "Responsável de teste");
  await fill("reason", reason);
  await confirm("Levar a campo");
  assert.equal((await current()).field, 5);
  await a.cmd("work_state", {
    id: active.id,
    version: active.version,
    state: "done",
    result: "Montagem conferida",
    confirmed: true,
  });
  const readTemp = async () => (await a.read("work", { id: active.id })).data;
  assert.equal((await readTemp()).collection, "pending");
  await p.goto(root + "?estado=collection&tipo=obra&id=" + active.id);
  await wait("Acesso de ensaio");
  assert.equal(
    await p.getByRole("button", { name: "Encerrar desmontagem" }).count(),
    0,
  );
  await shot("recolhimento-celular");
  await click("Recolher");
  await pick("condition", "fit");
  await pick("depot_id", second.id);
  await fill("reason", reason);
  await confirm("Confirmar destino");
  await wait("Sem saldo em campo para esta obra");
  await click("Encerrar desmontagem");
  await fill("reason", reason);
  await confirm("Encerrar desmontagem");
  await p.reload();
  assert.equal((await readTemp()).collection, "done");
  assert.equal((await current()).field, 0);
  assert.equal((await current()).free, 26);
  await reconciled(app.db);
  assert.deepEqual(only.errors, []);
  assert.deepEqual(only.unexpected, []);
  await app.snapshot();
  await writeFile(
    folder + "/custody.json",
    JSON.stringify(
      {
        transferred: 30,
        issued: 10,
        returnedFit: 6,
        returnedDamaged: 2,
        remaining: 2,
        closedAfterInspectionReturn: 2,
        physical: 26,
        temporary: 5,
        collection: "done",
        realSignature: false,
      },
      null,
      2,
    ),
  );
  console.log(
    "O01 PASS provisional work, collection at destination and completed disassembly",
  );
} catch (e) {
  console.log(
    "failure",
    new URL(p.url()).pathname,
    only.errors.slice(-3),
    only.calls.slice(-3),
  );
  await only.shot("falha-custodia");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
