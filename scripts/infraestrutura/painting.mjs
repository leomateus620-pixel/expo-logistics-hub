import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { uuid, actor } from "./local-db.mjs";
import { work, budget } from "./works.mjs";
const app = await start();
const browser = await chromium.launch({ channel: "chrome" });
const root = origin + "/comissoes/infraestrutura";
const desk = await browserSession(browser, app.db, 1, {
    width: 1366,
    height: 850,
  }),
  p = desk.page;
const dialog = p.getByRole("dialog");
const input = (name, f = dialog) =>
  f.locator(':is(input,textarea,select)[name="' + name + '"]');
const button = (name, f = p) => f.getByRole("button", { name, exact: true });
const submit = async (name) => {
  await button(name, dialog).click();
  await dialog.waitFor({ state: "hidden" });
};
const confirmed = async (name) => {
  await input("confirmed").check();
  await submit(name);
};
const a = app.admin;
try {
  const next = (await a.cmd("edition", { edition: 2030 })).id;
  const vendor = (
    await a.cmd("supplier", {
      name: "Fornecedor de homologação",
      specialty: "Pintura",
      owner_id: uuid(302),
    })
  ).id;
  await p.goto(root + "/obras?edicao=2028");
  await button("Nova obra ou serviço").first().click();
  await dialog.getByRole("button", { name: /Recorrente/ }).click();
  await input("method").selectOption("quantity");
  await dialog.locator(".if-work-options summary").click();
  for (const [key, value] of Object.entries({
    title: work.title,
    discipline: work.discipline,
    sector: work.sector,
    place: work.place,
    scope: "Pintar a fachada externa do pavilhão de ensaio.",
    executor: "Execução de teste",
    due: "2028-09-10",
    "area.0.place": "Fachada lateral",
    "area.0.planned": "1000",
  }))
    await input(key).fill(value);
  await input("owner_id").selectOption(work.owner_id);
  await input("supplier_id").selectOption(vendor);
  await desk.shot("pintura-cadastro");
  await submit("Salvar obra ou serviço");
  await button("Iniciar execução").waitFor();
  const { id } = (await app.db`select id from infra.works`)[0];
  const read = async () => (await a.read("work", { id })).data;
  assert.equal((await read()).sections[0].planned, 1000);
  await a.cmd("quote", {
    work_id: id,
    supplier_id: vendor,
    valid_until: "2040-01-01",
    delivery_on: "2028-10-01",
    terms: "Condições internas",
    scope: "Fachada",
    lines: budget.lines,
    freight: 10,
  });
  await a.cmd("expense", {
    amount: 1055,
    source: "Documento interno",
    label: "Tinta em ensaio",
    work_id: id,
  });
  await button("Iniciar execução").click();
  await confirmed("Iniciar execução");
  await button("Medir trecho").click();
  await input("applied").fill("730");
  await input("deferred").fill("270");
  await input("reason").fill("Fachada lateral em manutenção");
  await submit("Salvar medição");
  await button("Adicionar foto").click();
  await input("caption").fill("Referência do pavilhão de ensaio");
  await dialog
    .locator("input[type=file]")
    .setInputFiles("docs/infraestrutura-2028/antes/pavilhoes.jpg");
  await submit("Vincular arquivo");
  await button("Concluir execução").click();
  await input("result").fill(
    "Aceite de homologação apenas para a área executada.",
  );
  await confirmed("Concluir execução");
  await p.reload();
  await button("Reabrir obra").waitFor();
  await desk.shot("pintura-obra");
  const previous = await read();
  assert.equal(previous.progress, 73);
  assert.equal(previous.sections[0].balance, 270);
  await button("Preparar cotação").click();
  await input("reply_on").fill("2028-11-10");
  await input("delivery").fill("2029-01-01");
  assert.equal(Number(await input("line.0.quantity").inputValue()), 270);
  await dialog.getByText("Revisar fotos para o pacote").click();
  await input("include").check();
  await confirmed("Salvar pacote para cotação");
  const download = p.waitForEvent("download");
  await button("Baixar pacote PDF").click();
  await (await download).saveAs(folder + "/cotacao.pdf");
  await button("Preparar próxima edição").click();
  await input("area.0.planned").fill("270");
  await input("scope").fill("Pintar somente o saldo da fachada lateral.");
  assert.equal(Number(await input("area.0.carry").inputValue()), 270);
  await desk.shot("pintura-revisao");
  await confirmed("Criar ocorrência");
  await p.getByRole("link", { name: "Abrir ocorrência anterior" }).waitFor();
  assert.equal(new URL(p.url()).searchParams.get("edicao"), "2030");
  const future = actor(app.db, 1, next);
  const nextId = (
    await app.db`select id from infra.works where context_id=${next}`
  )[0].id;
  const result = (await future.read("work", { id: nextId })).data;
  assert.deepEqual(
    [
      result.progress,
      result.sections[0].planned,
      result.sections[0].carry_over,
    ],
    [null, 270, 270],
  );
  assert.equal(
    (
      await app.db`select count(*)::int n from infra.cost_entries where context_id=${next}`
    )[0].n,
    0,
  );
  assert.deepEqual(await read(), previous);
  const other = await browserSession(browser, app.db, 1);
  await other.page.goto(root + "/obras/" + id + "?edicao=2028");
  await button("Reabrir obra", other.page).waitFor();
  await other.shot("pintura-celular");
  await app.snapshot();
  assert.deepEqual(
    [...desk.errors, ...other.errors, ...desk.unexpected, ...other.unexpected],
    [],
  );
  const summary = {
    planned: 1000,
    applied: 730,
    deferred: 270,
    progress: 73,
    carry_over: result.sections[0].carry_over,
    previous: "unchanged",
    calls: desk.calls,
  };
  await writeFile(folder + "/pintura.json", JSON.stringify(summary, null, 2));
  console.log(
    "O03 PASS two sessions, previous work unchanged, proposal, photo and documented transfer",
  );
} catch (e) {
  await desk.shot("erro-pintura");
  console.log(
    desk.errors,
    desk.unexpected,
    (await p.locator("body").innerText()).slice(-1100),
  );
  throw e;
} finally {
  await browser.close();
  await app.close();
}
