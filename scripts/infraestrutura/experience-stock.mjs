import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { uuid } from "./local-db.mjs";
import { reason, cable, meter } from "./stock-setup.mjs";
import { one, reconciled, stockAt } from "./stock-flow.mjs";

const app = await start(),
  a = app.admin,
  browser = await chromium.launch({ channel: "chrome" });
const root = origin + "/comissoes/infraestrutura";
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
const link = async (label) =>
  p.getByRole("link", { name: label, exact: true }).click();
const download = async (label, file, button = true) => {
  const pending = p.waitForEvent("download");
  if (button) await click(label);
  else await link(label);
  const download = await pending;
  await download.saveAs(folder + "/" + file);
};
async function material(item) {
  await click("Novo material");
  for (const name of ["label", "category", "unit", "code", "specification"])
    await fill(name, item[name]);
  await pick("kind", item.kind);
  if (item.serialized) await field("serialized").check();
  else await pick("digits", String(item.digits));
  await close("Salvar material");
  await wait("Saldos por endereço");
  return new URL(p.url()).searchParams.get("id");
}
async function move(mode, quantity, where) {
  await click(mode === "reserve" ? "Reservar" : "Movimentar");
  await pick("movement", mode);
  await pick("depot_id", depot.id);
  await fill("quantity", quantity);
  if (where) {
    await pick("reference", "place");
    await pick("location_id", where);
  }
  await fill("reason", reason);
  await confirm(mode === "reserve" ? "Reservar" : "Aplicar material");
}
let depot;
try {
  const supplier = await a.cmd("supplier", {
    name: "Empresa de homologação",
    owner_id: uuid(302),
    specialty: "Material elétrico",
  });
  await p.goto(root + "/materiais");
  await wait("Sem materiais cadastrados");
  await click("Depósitos");
  await click("Novo depósito");
  await fill("code", "H-A");
  await fill("label", "Endereço de homologação");
  await pick("owner_id", uuid(302));
  await fill("access_rule", "Acesso de homologação");
  await close("Salvar endereço");
  depot = await one(a, "depots", {});
  await p.getByText("Endereço de homologação", { exact: true }).click();
  await click("Novo endereço interno");
  await pick("kind", "shelf");
  await fill("code", "H-P");
  await fill("label", "Prateleira de ensaio");
  await pick("owner_id", uuid(302));
  await fill("access_rule", "Acesso de ensaio");
  await close("Salvar endereço");
  assert.equal((await a.read("depots")).data.total, 2);
  await click("Saldos");
  const cableId = await material(cable);
  assert(cableId);
  await click("Nova variante");
  await fill("code", "T-CAB-B");
  await fill("specification", "Variante de teste B");
  await close("Salvar material");
  await wait("T-CAB-B · Variante de teste B · Consumível");
  await click("Compras");
  await click("Nova requisição");
  await pick("item_id", cableId);
  await fill("quantity", 500);
  await fill("reason", reason);
  await close("Salvar necessidade");
  await click("Gerar pedido");
  await pick("supplier_id", supplier.id);
  await fill("document", "PED-H-01");
  await fill("due", "2030-10-01");
  await fill("line.0.unit_price", "2");
  await confirm("Registrar pedido");
  await click("Receber");
  await pick("depot_id", depot.id);
  await fill("document", "NF-H-01");
  await fill("lot_code", "LT-H-01");
  await fill("quantity", 300);
  await confirm("Confirmar recebimento");
  await wait("200 m");
  await shot("recebimento");
  await link("Ver saldo");
  await wait("Saldos por endereço");
  const place = (await a.read("locations")).data[0];
  await move("consume", 120, place.id);
  await move("reserve", 40);
  await p.reload();
  await wait("140 m");
  const current = await stockAt(a, cableId);
  assert.equal(current.outstanding, 200);
  assert.equal(current.physical, 180);
  assert.equal(current.free, 140);
  assert.equal(current.reserved, 40);
  assert.equal((await one(a, "stock", { q: "T-CAB-B" })).physical, 0);
  console.log(
    "O05 PASS variants, 500 ordered, 300 received, 120 applied, 40 held, 140 free",
  );
  await shot("material");
  await click("Etiqueta");
  await d.getByRole("img", { name: /^QR para / }).waitFor();
  await only.shot("imprimir-etiqueta");
  await download("PDF · 100 × 50 mm", "etiqueta.pdf");
  await download("Baixar QR", "etiqueta.png", false);
  await close("Fechar");
  await click("Saldos");
  await wait("140 m");
  await click("Ler etiqueta");
  await d.locator("[type=file]").setInputFiles(folder + "/etiqueta.png");
  await d.waitFor({ state: "hidden" });
  await wait("Saldos por endereço");
  assert.equal(new URL(p.url()).searchParams.get("id"), cableId);
  console.log("PASS authenticated label round-trip");
  await link("Simular compra");
  await p.locator(".if-stock-forecast").waitFor();
  const form = p.locator(".if-stock-forecast form");
  await pick("item_id", cableId, form);
  await fill("due", "2030-10-02", form);
  await fill("demand", 500, form);
  await fill("margin", 10, form);
  await fill("early_percent", 50, form);
  await fill("lead_days", 20, form);
  await click("Calcular necessidade");
  await wait("210 m");
  await shot("previsao");
  await click("Estoque");
  await wait("140 m");
  await shot("estoque");
  await p.setViewportSize({ width: 375, height: 812 });
  await p
    .getByLabel("Área de materiais", { exact: true })
    .filter({ visible: true })
    .waitFor();
  await p.evaluate(() => document.fonts.ready);
  await only.shot("estoque-celular");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    0,
  );
  const meterModel = await material(meter);
  await click("Patrimônio existente");
  await pick("depot_id", depot.id);
  await fill("code", "MED-H-01");
  await fill("serial", "SERIE-H-01");
  await field("is_meter").check();
  await fill("meter_type", "TIPO-H");
  await fill("capacity", "1");
  await fill("capacity_unit", "un");
  await pick("condition", "fit");
  await fill("reason", reason);
  await confirm("Confirmar entrada inicial");
  const asset = await one(a, "assets", { item_id: meterModel });
  assert.equal(asset.available, true);
  await link("Ver patrimônios");
  await p.getByText("MED-H-01 · Medidor", { exact: true }).click();
  await wait("Apto · Disponível");
  await shot("patrimonio-celular");
  await p.goto(root + "/dashboard?foco=recursos");
  await wait("Materiais a suprir");
  await wait("140 m");
  await p.setViewportSize({ width: 1440, height: 975 });
  await only.shot("recursos");
  await p.getByRole("link", { name: /Falta suprir/ }).click();
  await wait("140 m");
  assert.equal(new URL(p.url()).searchParams.get("estado"), "short");
  assert.equal(await p.getByText("Medidor", { exact: true }).count(), 0);
  await reconciled(app.db);
  assert.deepEqual(only.errors, []);
  assert.deepEqual(only.unexpected, []);
  await app.snapshot();
  assert.equal(
    (await readFile(folder + "/etiqueta.pdf")).subarray(0, 5).toString(),
    "%PDF-",
  );
  await writeFile(
    folder + "/stock.json",
    JSON.stringify(
      {
        ordered: current.ordered,
        received: current.received,
        outstanding: current.outstanding,
        physical: current.physical,
        reserved: current.reserved,
        free: current.free,
        forecast: 210,
        qrRoundTrip: true,
        meterAvailable: asset.available,
      },
      null,
      2,
    ),
  );
  console.log("PASS forecast, asset, stock summary drilldown");
} catch (e) {
  console.log(
    "failure",
    new URL(p.url()).pathname,
    only.errors.slice(-3),
    only.calls.slice(-3),
  );
  await only.shot("falha-estoque");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
