import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { uuid, actor } from "./local-db.mjs";
import { base, sourceFile } from "./history.mjs";

const app = await start(),
  a = app.admin,
  browser = await chromium.launch({ channel: "chrome" });
const root = origin + "/comissoes/infraestrutura/relatorios?estado=history";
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
const history = async (filter = {}) => (await a.read("history", filter)).data;
const detail = async () =>
  history({ mode: "batch", id: new URL(p.url()).searchParams.get("id") });
const save = async (label, name) => {
  const got = p.waitForEvent("download");
  await click(label);
  const pdf = await got;
  await pdf.saveAs(folder + "/" + name + ".csv");
};
const upload = async (rows) =>
  field("file").setInputFiles({
    name: "ensaio.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(sourceFile(rows).bytes, "base64"),
  });
const form = async () => {
  await click("Importar CSV");
  for (const key of [
    "edition",
    "source",
    "source_key",
    "coverage",
    "start_on",
    "end_on",
  ])
    await fill(key, base[key]);
  await pick("metric", base.metric);
  await pick("granularity", base.granularity);
};
try {
  const discipline = await a.cmd("discipline", { label: "Pintura" });
  const company = await a.cmd("supplier", {
    name: "Pinturas de teste",
    owner_id: uuid(302),
    specialty: "Pintura",
  });
  await p.goto(root);
  await wait("Sem histórico importado");
  await p.getByText("Modelo CSV e dicionário", { exact: true }).click();
  await save("Baixar modelo", "historico-modelo");
  const raw = await readFile(folder + "/historico-modelo.csv", "utf8");
  assert.equal(
    raw.replace(/[\uFEFF"\r\n]/g, ""),
    "reference;date;label;value;discipline;supplier",
  );
  await form();
  await upload([{ reference: "x", label: "Teste", value: "10,444" }]);
  await click("Conferir prévia");
  await wait("Linha 2");
  assert.equal((await history()).total, 0);
  await upload(base.rows);
  await click("Conferir prévia");
  await wait("Prévia conferida");
  await confirm("Confirmar importação");
  await wait("Composição do total");
  const first = await detail();
  assert.equal(first.total, 1000);
  assert.equal(first.remaining, 1000);
  const original = await a.read("file", { id: first.file_id });
  assert.deepEqual(
    Buffer.from(original.data.bytes, "base64"),
    Buffer.from(sourceFile(base.rows).bytes, "base64"),
  );
  await assert.rejects(
    actor(app.db, 2, app.c).read("file", { id: first.file_id }),
    { code: "42501" },
  );
  await click("Voltar aos lotes");
  await form();
  await upload(base.rows);
  await click("Conferir prévia");
  await wait("Lote já registrado");
  await close("Abrir lote existente");
  await wait("Composição do total");
  assert.equal((await detail()).id, first.id);
  assert.equal((await history()).total, 1);
  console.log(
    "PASS CSV template, invalid value, source file ACL and duplicate coverage",
  );
  await click("Detalhar ou revisar");
  await fill("source_key", "LIN-26");
  await upload([
    {
      reference: "L-01",
      label: "Pintura de ensaio",
      date: "2026-02-08",
      value: "400,00",
      discipline: "Tintas",
      supplier: "Empresa",
    },
  ]);
  await field("reconcile").check();
  await fill("reason", "Detalhe sintético para ensaio");
  await click("Conferir prévia");
  await wait("Correspondências na edição");
  await d.getByLabel("Disciplina · Tintas").selectOption(discipline.id);
  await d.getByLabel("Fornecedor · Empresa").selectOption(company.id);
  await click("Conferir prévia");
  await wait("Prévia conferida");
  await field("confirmed").check();
  await only.shot("historico-previa");
  await close("Confirmar importação");
  await p.reload();
  await wait("v2 · Vigente");
  let next = await detail();
  assert.equal(next.total, 1000);
  assert.equal(next.remaining, 600);
  assert.equal(next.effective.length, 2);
  assert.equal(
    next.effective.reduce((s, x) => s + x.value, 0),
    1000,
  );
  assert.equal(next.history.length, 2);
  await shot("historico-lote");
  await save("Exportar consolidado", "historico-consolidado");
  const consolidated = await readFile(
    folder + "/historico-consolidado.csv",
    "utf8",
  );
  assert(
    consolidated.includes("Pinturas de teste") &&
      consolidated.includes("Pintura"),
  );
  await click("Voltar aos lotes");
  await wait("Parcial");
  await save("Exportar totais", "historico-totais");
  await p.setViewportSize({ width: 375, height: 812 });
  await p.getByRole("button", { name: "Abrir menu" }).waitFor();
  assert.equal(
    await p.locator(".infra [aria-label='Edição da feira']").count(),
    0,
  );
  await shot("historico-celular");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    0,
  );
  await click("Abrir lote");
  await click("Reverter lote");
  await fill("reason", "Reversão de homologação");
  await confirm("Confirmar reversão");
  await wait("v2 · Revertido");
  const restored = await history();
  assert.equal(restored.total, 1);
  assert.equal(restored.rows[0].id, first.id);
  assert.equal(restored.totals[0].remaining, 1000);
  assert.equal((await history({ state: "all" })).total, 2);
  for (const name of ["requests", "orders", "cost_entries", "stock_movements"])
    assert.equal(
      (await app.db.unsafe("select count(*)::int n from infra." + name))[0].n,
      0,
    );
  assert.deepEqual(only.errors, []);
  assert.deepEqual(only.unexpected, []);
  await app.snapshot();
  await writeFile(
    folder + "/history.json",
    JSON.stringify(
      {
        source: 1000,
        details: 400,
        remaining: next.remaining,
        total: next.total,
        versions: next.history.length,
        reversedRestoreTotal: restored.totals[0].total,
        forbiddenDownload: true,
      },
      null,
      2,
    ),
  );
  console.log(
    "O09 PASS reviewed mappings, 400 detailed + 600 aggregate, preserved total, reversal and external isolation",
  );
} catch (e) {
  console.log(
    "failure",
    new URL(p.url()).pathname,
    only.errors.slice(-3),
    only.calls.slice(-3),
  );
  await only.shot("falha-historico");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
