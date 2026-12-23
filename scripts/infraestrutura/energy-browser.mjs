// Energy browser journey. Every read and write below reaches the local
// PostgREST API. Set INFRA_NAV_INVENTORY to also test the shared map anchor.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  webkit,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { actor } from "./local-db.mjs";
import { address, meter, confirmed } from "./stock-setup.mjs";
import { intake, pointInput, entryInput, invite, items } from "./energy.mjs";
import { secret, hash } from "./service.mjs";

const inventory = process.env.INFRA_NAV_INVENTORY;
const engine =
  process.env.INFRA_LAYOUT_ENGINE === "webkit" ? "webkit" : "chrome";
const app = await start(inventory),
  a = app.admin;
const browser = await (engine === "webkit"
  ? webkit.launch()
  : chromium.launch({ channel: "chrome" }));
const desk = await browserSession(browser, app.db, 1, {
    width: 1440,
    height: 920,
  }),
  p = desk.page;
const mobile = await browserSession(browser, app.db, 1, {
    width: 390,
    height: 844,
  }),
  m = mobile.page;
const dialog = p.getByRole("dialog");
const input = (k, f = dialog) =>
  f.locator(':is(input,textarea,select)[name="' + k + '"]');
const button = (name, f = p) => f.getByRole("button", { name, exact: true });
const confirm = async (name, f = dialog) => {
  await input("confirmed", f).check();
  await button(name, f).click();
  await f.waitFor({ state: "hidden" });
};
const root = origin + "/comissoes/infraestrutura/energia";
const local = (d) => new Date(d - 10800000).toISOString().slice(0, 16);
const records = [];
const require = createRequire(import.meta.url);
async function check(session, name, { axe = false, save = true } = {}) {
  const page = session.page;
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => done())),
    );
  });
  await page.waitForFunction(
    () =>
      !document.querySelector(
        ".infra [aria-busy=true], [data-sonner-toast][data-visible=true]",
      ),
  );
  const result = await page.evaluate(() => {
    const area =
      document.querySelector(".infra.if-modal") ??
      document.querySelector(".infra");
    const controls = [
      ...area.querySelectorAll(
        "button,a,input:not([type=checkbox]),summary,select,textarea",
      ),
    ].filter((x) => x.offsetHeight);
    const desc = (x) => x.getAttribute("aria-label") || x.innerText;
    const outside = controls
      .filter((x) => {
        const box = x.getBoundingClientRect();
        return box.left < -1 || box.right > innerWidth + 1;
      })
      .map(desc);
    return {
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      outside,
      under44: controls.filter((x) => x.offsetHeight < 44).map(desc),
    };
  });
  if (axe && process.env.INFRA_ENERGY_AXE === "1") {
    if (!(await page.evaluate(() => typeof window.axe === "object")))
      await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    result.violations = await page.evaluate(async () => {
      const target =
        document.querySelector(".infra.if-modal") ??
        document.querySelector(".infra");
      const report = await window.axe.run(target, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
      return report.violations.map((v) => ({
        id: v.id,
        message: v.nodes[0].failureSummary,
        target: v.nodes[0].target.join(" "),
      }));
    });
  }
  if (save) await session.shot(name);
  records.push({ name, ...result });
  console.log(
    name,
    result.width,
    "overflow",
    result.overflow,
    "outside",
    result.outside,
    "small",
    result.under44,
    result.violations ?? "",
  );
  assert.equal(result.overflow, 0);
  assert.deepEqual(result.outside, []);
}
try {
  for (const list of ["energy", "food"]) {
    const codes = [];
    for (let offset = 0; offset < 55; offset += 13) {
      const { data } = await a.read(list, { limit: 13, offset });
      codes.push(...data.rows.map((x) => x.code));
      assert(!data.rows.some((x) => "sort_key" in x || "sort_rank" in x));
    }
    assert.deepEqual(
      codes,
      Array.from({ length: 55 }, (_, i) => "TESTE-" + (i + 1)),
      list,
    );
  }
  const dep = await a.cmd("depot", {
    ...address,
    label: "Contagem elétrica",
    code: "CAMPO",
  });
  const model = await a.cmd("item", meter);
  const makeMeter = (code, condition = "fit") =>
    a.cmd("asset", {
      item_id: model.id,
      depot_id: dep.id,
      code: "M-" + code,
      serial: "TESTE-" + code,
      meter_type: "Homologação",
      capacity: 1,
      capacity_unit: "un",
      condition,
      ...confirmed,
    });
  const device = await makeMeter("01");
  await makeMeter("02");
  await makeMeter("03", "damaged");
  const tmpl = await a.cmd("template", {
    kind: "load",
    title: "Termo de ensaio",
    body: "Homologação isolada para conferência.",
  });
  await a.cmd("approve_template", { ...tmpl, ...confirmed });
  await p.goto(root);
  await button("Preparar ponto").first().waitFor({ timeout: 20000 });
  assert.doesNotMatch(
    await p.locator(".infra").innerText(),
    /0\s*(?:de|\/)\s*0/,
  );
  await check(desk, "energia-inicio", { axe: true });
  await p.keyboard.press("/");
  const search = p.getByRole("searchbox", {
    name: "Buscar ponto, setor ou código",
  });
  await search.fill("sem ponto correspondente no ensaio");
  await p.getByText("Nenhum resultado neste filtro").waitFor();
  await button("Limpar filtros").click();
  assert.equal(await search.inputValue(), "");
  await button("Próxima").click();
  await p.locator(".if-pager").getByText(/25–48/).waitFor();
  assert.equal(
    await p.locator(".if-e-card h3 span").first().innerText(),
    "TESTE-25",
  );
  await p.waitForFunction(
    () => document.activeElement?.id === "if-energy-results",
  );
  await button("Detalhes").first().click();
  await p.locator(".if-e-occupant").waitFor();
  await button("Preparar ponto").first().focus();
  await p.keyboard.press("Enter");
  await input("sector").waitFor();
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await p.waitForFunction(
    () => document.activeElement?.textContent === "Preparar ponto",
  );
  assert(
    await button("Preparar ponto")
      .first()
      .evaluate((x) => document.activeElement === x),
  );
  await button("Anterior").click();
  await p.locator(".if-pager").getByText(/1–24/).waitFor();
  await search.fill("Pavilhões");
  await p
    .locator(".if-e-result-head b")
    .getByText("5", { exact: true })
    .waitFor();
  await p.getByRole("combobox", { name: "Situação" }).selectOption("plan");
  await button("Preparar ponto").first().click();
  await input("sector").fill("Pavilhões");
  await confirm("Vincular ponto");
  await button("Solicitar declaração").waitFor();
  assert(!p.url().includes("Pavilh"));
  await p.getByRole("link", { name: "Voltar aos pontos" }).click();
  await p.getByRole("link", { name: "Abrir ponto" }).waitFor();
  assert.equal(await search.inputValue(), "Pavilhões");
  assert.equal(new URL(p.url()).searchParams.get("estado"), "plan");
  await p.getByRole("link", { name: "Abrir ponto" }).click();
  await button("Solicitar declaração").click();
  await input("reviewed_contact").fill("contato@example.invalid");
  await input("confirmed").check();
  await button("Gerar convite", dialog).click();
  const link = await dialog.locator("input[readonly]").inputValue();
  const key = link.split("#")[1];
  assert.equal(key.length, 64);
  await button("Fechar", dialog).last().click();
  const guest = actor(app.db, null, app.c);
  const session = secret();
  await guest.public("exchange", key, { fingerprint: hash(session) });
  const form = await guest.public("load_form", session);
  const r = await guest.public("submit_load", session, {
    ...intake,
    version: form.version,
    term_id: form.term_id,
    accepted: true,
    items: [{ name: "Crepeira", quantity: 5, unit: "W", power: 1200 }],
  });
  await p.reload();
  await p.getByText("Abrir declaração").first().waitFor();
  await button("Nova entrada").click();
  for (const [k, value] of Object.entries({
    code: "A",
    meter_type: "Homologação",
    starts_at: local(Date.now() - 36e5),
    ends_at: local(Date.now() + 86400000),
    technician: "Equipe de ensaio",
    analysis: "Conferência do plano de ligação",
    specification: "Especificação de ensaio",
  }))
    await input(k).fill(value);
  await input("approved").selectOption("yes");
  await check(desk, "energia-planejamento");
  await confirm("Salvar planejamento");
  await button("Selecionar medidor").click();
  await input("asset_id").selectOption(device.id);
  await confirm("Confirmar reserva");
  await button("Instalar medidor").click();
  await confirm("Instalar medidor");
  await button("Retirar medidor").waitFor();
  await check(desk, "energia-entrada", { axe: true });
  const location = p.url();
  const point_id = new URL(location).searchParams.get("id");
  await p.getByText("Abrir declaração").click();
  await button("Registrar vistoria").click();
  await input("expected").fill("5");
  await input("observed").fill("10");
  await input("action_needed").fill("Conferir os modelos e a quantidade");
  await dialog.getByText(/Diferença · \+5/).waitFor();
  await button("Anexar à declaração", dialog).click();
  const attachment = p.getByRole("dialog", { name: "Anexar à declaração" });
  await input("caption", attachment).fill("Vistoria de teste");
  await attachment
    .locator("input[type=file]")
    .setInputFiles("docs/infraestrutura-2028/antes/pavilhoes.jpg");
  await button("Vincular arquivo", attachment).click();
  await attachment.waitFor({ state: "hidden" });
  await input("file_id").waitFor();
  await p.waitForFunction(
    () => !!document.querySelector("select[name=file_id]")?.value,
  );
  await check(desk, "energia-conferencia");
  await button("Registrar vistoria", dialog).click();
  await dialog.waitFor({ state: "hidden" });
  await p
    .locator(".if-e-check")
    .getByText(/Diferença · \+5/)
    .waitFor();
  const review = (await a.read("declaration", { id: r.id })).data;
  assert(review.checks[0].file_id);
  assert.equal(review.checks[0].observed - review.items[0].quantity, 5);
  await check(desk, "energia-vistoria", { axe: true });
  await m.goto(root + "/declaracoes/" + r.id);
  await m.getByText(/Diferença · \+5/).waitFor();
  await check(mobile, "energia-celular", { axe: true });
  await p.getByRole("link", { name: /Voltar · Energia/ }).click();
  await button("Retirar medidor").waitFor();
  assert.equal(new URL(p.url()).searchParams.get("id"), point_id);
  const second = await a.cmd("point", pointInput(2));
  const fresh = await invite(a, guest, second.id);
  const returned = await fresh.send(items);
  await a.cmd("review_load", {
    point_id: second.id,
    declaration_id: returned.id,
    state: "accepted",
    reason: "Homologação da revisão técnica",
    confirmed: true,
  });
  const plan = (id, code) =>
    a.cmd("entry", { ...entryInput(id, code), meter_type: "Homologação" });
  await plan(point_id, "B");
  await plan(second.id, "A");
  const third = await a.cmd("point", pointInput(3));
  const partial = await invite(a, guest, third.id);
  await partial.send([{ ...items[0], power: null }, items[1]]);
  await invite(a, guest, third.id);
  const filtered = { sector: "Pavilhões" };
  const summary = (await a.read("energy", filtered)).data;
  assert.deepEqual(
    [
      summary.eligible,
      summary.complete,
      summary.entries,
      summary.approved,
      summary.required,
      summary.installed,
    ],
    [5, 2, 3, 3, 3, 1],
  );
  for (const [state, count] of Object.entries({
    complete: 2,
    undeclared: 3,
    missing: 2,
    entries: 2,
    installed: 1,
    metered: 2,
    plan: 3,
    divergent: 1,
  })) {
    assert.equal(
      (await a.read("energy", { ...filtered, state })).data.total,
      count,
      state,
    );
  }
  await p.goto(root + "?setor=Pavilh%C3%B5es");
  await p
    .locator(".if-e-result-head b")
    .getByText("5", { exact: true })
    .waitFor();
  await check(desk, "energia-pontos", { axe: true });
  assert.deepEqual(await p.locator(".if-e-card h3 span").allTextContents(), [
    "TESTE-1",
    "TESTE-2",
    "TESTE-3",
    "TESTE-4",
    "TESTE-5",
  ]);
  await button("1 ponto divergente").click();
  await p
    .locator(".if-e-result-head b")
    .getByText("1", { exact: true })
    .waitFor();
  assert.match(await p.locator(".if-e-card").innerText(), /Divergência/);
  await button("1 ponto divergente").click();
  await p
    .locator(".if-e-result-head b")
    .getByText("5", { exact: true })
    .waitFor();
  await button("Lista compacta").click();
  await check(desk, "energia-lista", { axe: true });
  await button("Cartões").click();
  await p.locator(".if-e-metric").filter({ hasText: "Declarações" }).click();
  await p
    .locator(".if-e-result-head b")
    .getByText("3", { exact: true })
    .waitFor();
  await p.getByRole("combobox", { name: "Situação" }).selectOption("entries");
  await p
    .locator(".if-e-result-head b")
    .getByText("2", { exact: true })
    .waitFor();
  const card = p.locator(".if-e-card").filter({ hasText: "TESTE-1" });
  await button("Detalhes", card).click();
  await p.locator(".if-e-quick").waitFor();
  await check(desk, "energia-detalhes");
  await button("Detalhes", card).focus();
  await p.keyboard.press("Escape");
  await p.locator(".if-e-quick").waitFor({ state: "hidden" });
  await button("Detalhes", card).click();
  await card.getByRole("link", { name: "Abrir ponto" }).click();
  await p.locator(".if-e-entry").nth(1).waitFor();
  await check(desk, "energia-duas-entradas");
  await p.getByRole("link", { name: "Voltar aos pontos" }).click();
  await p.locator(".if-e-quick").waitFor();
  await p.waitForFunction(() =>
    document.activeElement?.classList.contains("if-e-link"),
  );
  assert.equal(new URL(p.url()).searchParams.get("estado"), "entries");
  await button("Medidores").click();
  await p.getByText("Falta 1 medidor", { exact: true }).waitFor();
  await p.locator(".if-e-peak summary").click();
  await check(desk, "energia-medidores", { axe: true });
  await button("Pontos").click();
  await p
    .locator(".if-e-result-head b")
    .getByText("2", { exact: true })
    .waitFor();
  await p.goto(root + "?estado=meters&tipo=ativo&id=" + device.id);
  await p.locator(".if-e-device").waitFor();
  assert.equal(await p.locator(".if-e-device").count(), 1);
  assert.match(await p.locator(".if-e-device").innerText(), /M-01/);
  await button("Ver todos").click();
  await p.locator(".if-e-device").nth(2).waitFor();
  await p.goto(root + "?estado=food");
  await p
    .getByText(/55 pontos/)
    .first()
    .waitFor();
  assert.equal(await p.locator(".if-e-food-point").count(), 55);
  if (inventory) {
    const { data } = await a.read("food", { limit: 100 });
    const links = await p
      .locator(".if-e-food-point .if-e-map")
      .evaluateAll((nodes) =>
        nodes.map((node) => new URL(node.href).searchParams.get("id")).sort(),
      );
    assert.deepEqual(
      links,
      data.rows
        .filter((x) => x.anchor_id)
        .map((x) => x.id)
        .sort(),
    );
    assert.equal(await p.locator(".if-e-food-point .if-e-map").count(), 54);
  }
  await check(desk, "energia-alimentacao", { axe: true });
  await p
    .getByRole("combobox", { name: "Localização" })
    .selectOption("unlocated");
  if (inventory)
    await p.locator(".if-e-provenance").getByText("1 ponto").waitFor();
  await check(desk, "energia-localizacao");
  await m.goto(root + "?setor=Pavilh%C3%B5es");
  await m.locator(".if-e-card").first().waitFor();
  for (const [width, height] of [
    [320, 712],
    [360, 800],
    [375, 812],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1366, 768],
    [1920, 1080],
  ]) {
    await m.setViewportSize({ width, height });
    await check(mobile, "energia-" + width, { axe: width === 390 });
  }
  await m.setViewportSize({ width: 740, height: 820 });
  await m.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await check(mobile, "energia-zoom");
  await m.evaluate(() => (document.documentElement.style.fontSize = ""));
  await m.setViewportSize({ width: 390, height: 844 });
  await m
    .getByRole("combobox", { name: "Área de energia" })
    .selectOption("meters");
  await m.locator(".if-e-device").first().waitFor();
  await check(mobile, "energia-m-medidores");
  await m
    .getByRole("combobox", { name: "Área de energia" })
    .selectOption("food");
  await m.locator(".if-e-food-point").first().waitFor();
  await check(mobile, "energia-m-alimentacao");
  await p.goto(location);
  await button("Retirar medidor").click();
  await input("depot_id").selectOption(dep.id);
  await input("condition").selectOption("inspection");
  await input("reason").fill("Inspeção de encerramento");
  await confirm("Retirar medidor");
  const [{ condition, custody }] =
    await app.db`select condition,custody from infra.assets where id=${device.id}`;
  assert.equal(condition, "inspection");
  assert.equal(custody, "depot");
  await app.snapshot();
  assert.deepEqual(
    [
      ...desk.errors,
      ...desk.unexpected,
      ...mobile.errors,
      ...mobile.unexpected,
    ],
    [],
  );
  await writeFile(
    folder + "/energia.json",
    JSON.stringify(
      {
        engine,
        condition,
        custody,
        observed: 10,
        submitted: 5,
        photo: true,
        layout: records,
        calls: desk.calls,
      },
      null,
      2,
    ),
  );
  assert.deepEqual(
    records.flatMap((x) => x.violations ?? []),
    [],
  );
  assert.deepEqual(
    records.flatMap((x) => x.under44),
    [],
  );
  console.log(
    "PASS E01 E03 E04 invitation, photo, 5 vs 10, reserve, install, remove, inventory, grouped sites, filters, focus, responsive layout",
  );
} catch (e) {
  console.log(
    desk.errors,
    desk.unexpected,
    (await p.locator("body").innerText()).slice(-1350),
  );
  await desk.shot("erro-energia");
  await mobile.shot("erro-energia-celular");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
