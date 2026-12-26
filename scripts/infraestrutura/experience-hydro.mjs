// Private PG17 and PostgREST. The network, cartography, files and readings
// all go through their versioned RPCs. No writes to commercial tables.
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
import { registerSource, node } from "./networks.mjs";
import { day } from "./documents-safety.mjs";

const inventory =
  process.env.INFRA_NAV_INVENTORY ??
  (process.env.T ? process.env.T + "/inventory.json" : undefined);
const app = await start(inventory),
  a = app.admin;
const engine =
  process.env.INFRA_LAYOUT_ENGINE === "webkit" ? "webkit" : "chrome";
const browser = await (engine === "webkit"
  ? webkit.launch()
  : chromium.launch({ channel: "chrome" }));
const desk = await browserSession(browser, app.db, 1, {
  width: 1440,
  height: 920,
});
const mobile = await browserSession(browser, app.db, 1, {
  width: 375,
  height: 812,
});
const p = desk.page,
  m = mobile.page;
const root = origin + "/comissoes/infraestrutura/",
  water = root + "hidraulica",
  energy = root + "energia";
const cases = [];
const require = createRequire(import.meta.url);
const button = (name, where = p) =>
  where.getByRole("button", { name, exact: true });
const dialog = p.getByRole("dialog");
const input = (k) => dialog.locator('[name="' + k + '"]');
const state = () => new URL(p.url()).searchParams;
const results = (n, where = p) =>
  where
    .locator(".if-h-results h2 b")
    .getByText(String(n), { exact: true })
    .waitFor();
const first = p.locator(".if-h-card").first();
const back = () => p.locator(".if-h-crumbs a").first().click();
const layers = p.locator(".if-h-layers");
const choose = (label, value) =>
  p.getByRole("combobox", { name: label, exact: true }).selectOption(value);
async function verify(session, name, axe = false) {
  const page = session.page;
  await page.waitForFunction(
    () =>
      document.querySelector(".infra h1") &&
      !document.querySelector(
        ".infra [aria-busy=true],[data-sonner-toast][data-visible=true]",
      ),
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((ok) =>
      requestAnimationFrame(() => requestAnimationFrame(ok)),
    );
  });
  const result = await page.evaluate(() => {
    const area =
      document.querySelector(".infra.if-modal") ??
      document.querySelector(".infra");
    const elements = Array.from(
      area.querySelectorAll(
        "button,a,summary,select,input:not([type=checkbox]):not([type=hidden]),textarea",
      ),
    ).filter((el) => el.offsetHeight);
    const title = (el) =>
      el.getAttribute("aria-label") || el.innerText || el.name;
    const bounds = elements.filter((el) => {
      const box = el.getBoundingClientRect(),
        parent = el.closest(".if-h-atlas")?.getBoundingClientRect();
      return (
        box.left < -1 ||
        box.right > innerWidth + 1 ||
        !!(
          parent &&
          (box.left < parent.left - 1 || box.right > parent.right + 1)
        )
      );
    });
    return {
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      off: bounds.map(title),
      small: elements.filter((el) => el.offsetHeight < 44).map(title),
    };
  });
  if (axe && process.env.INFRA_HYDRO_AXE !== "0") {
    if (!(await page.evaluate(() => !!window.axe)))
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
        message: v.nodes[0]?.failureSummary,
        target: v.nodes[0]?.target,
      }));
    });
  }
  cases.push({ name, ...result });
  await session.shot(name);
  console.log(name, JSON.stringify(result));
  assert.equal(result.overflow, 0, name);
  assert.deepEqual(result.off, [], name);
}
try {
  const field = actor(app.db, 2, app.c);
  const { data: base } = await a.read("atlas", { drawing: "A0" });
  const { data: extra } = await a.read("atlas", { drawing: "A2" });
  assert.deepEqual([base.routes.length, extra.routes.length], [35, 246]);
  assert.deepEqual(
    ["pole", "transformer", "hydrant", "well", "reservoir", "irrigation"].map(
      (kind) => base.points.filter((x) => x.kind === kind).length,
    ),
    [406, 20, 16, 4, 9, 21],
  );
  await p.goto(water);
  await p.getByText("Sem equipamentos cadastrados").waitFor({ timeout: 25000 });
  await verify(desk, "rede-inicial");
  async function station(source_id) {
    const {
      data: {
        rows: [source],
      },
    } = await a.read("water", { source: "plan", source_id });
    return a.cmd("node", {
      ...node(source.kind, source_id, source.network),
      label: source.label,
      source_id,
      source_version: source.source_version,
      sector: source.lot_ref
        ? "Quadra " + source.lot_ref.split("-")[1]
        : "Pavilhões",
    });
  }
  const hydro = await station("well-02");
  const hydrant = await station("hydrant-03");
  const doc = await a.cmd("file", {
    bytes: Buffer.from("%PDF-1.7\nHOMOLOGACAO\n%%EOF").toString("base64"),
    mime: "application/pdf",
    kind: "hydraulic",
    caption: "Ensaio de vazão",
  });
  await a.cmd("file_commit", { id: doc.id, node_id: hydro.id });
  await a.cmd("test", {
    node_id: hydro.id,
    version: 1,
    file_id: doc.id,
    tested_on: day(-7),
    technician: "Equipe de teste",
    description: "Ensaio de homologação",
    flow: 12,
    flow_unit: "m³/h",
    pressure: 4,
    pressure_unit: "bar",
  });
  const license = (version, document, starts, ends) =>
    a.cmd("license", {
      node_id: hydro.id,
      version,
      document,
      kind: "Outorga",
      starts_on: day(starts),
      ends_on: day(ends),
    });
  await license(2, "OUT-01", -90, -15);
  await license(3, "OUT-01", -14, 200);
  await license(4, "OUT-02", -60, 5);
  const initial = (await a.read("water")).data.summary;
  assert.deepEqual(
    [initial.all, initial.tested, initial.due, initial.overdue],
    [2, 1, 1, 0],
  );
  assert.equal(
    (await a.read("water", { state: "due", limit: 1 })).data.rows[0].id,
    hydro.id,
  );
  assert.equal(
    (await a.read("water", { from: "2025-01-01", to: "2025-02-01" })).data
      .total,
    0,
  );
  assert.equal(
    (await a.read("water", { source: "plan", q: "poco 02" })).data.total,
    1,
  );
  const restricted = (await field.read("networks", { id: hydro.id })).data;
  assert.equal(restricted.limited, true);
  assert(
    !(
      "licenses" in restricted ||
      "responsible" in restricted ||
      "tests" in restricted
    ),
  );
  await assert.rejects(field.read("load_history"), /indisponível/);
  await p.reload();
  await results(2);
  await verify(desk, "rede-agua", true);
  await m.setViewportSize({ width: 390, height: 844 });
  await m.goto(water);
  await results(2, m);
  await verify(mobile, "rede-agua-celular", true);
  const rendered = await p
    .locator(".if-h-plot g[data-code] polyline:last-child")
    .evaluateAll((nodes) =>
      Object.fromEntries(
        nodes.map((el) => [
          el.parentElement.getAttribute("data-code"),
          el.getAttribute("points"),
        ]),
      ),
    );
  assert.deepEqual(
    rendered,
    Object.fromEntries(
      base.routes.map((r) => [
        r.code,
        r.path.map((x) => x.join(",")).join(" "),
      ]),
    ),
  );
  await p.keyboard.press("/");
  await p.waitForFunction(() => document.activeElement.type === "search");
  await p.keyboard.type("sem-correspondencia");
  await p.getByText("Nenhum resultado neste filtro").waitFor();
  await p.keyboard.press("Escape");
  await results(2);
  await p
    .locator(".if-h-stats button")
    .filter({ hasText: "Vencimentos" })
    .click();
  await results(1);
  await button("Detalhes", first).click();
  await first.getByText("Último ensaio").waitFor();
  await first.getByRole("link", { name: "Abrir ficha" }).click();
  await button("Editar").waitFor();
  assert.equal(state().get("id"), hydro.id);
  await verify(desk, "rede-ficha", true);
  await button("Editar").click();
  await input("flow").fill("7.5");
  await input("flow_unit").fill("m³/h");
  await input("reason").fill("Revisão isolada de vazão");
  await button("Salvar equipamento", dialog).click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal((await a.read("networks", { id: hydro.id })).data.flow, 7.5);
  await back();
  await p.waitForFunction(
    () => document.activeElement?.textContent === "Abrir ficha",
  );
  assert.equal(
    await first.locator("button").first().getAttribute("aria-expanded"),
    "true",
  );
  await p.keyboard.press("Escape");
  await button("Limpar filtros").click();
  await results(2);
  await button("A2").click();
  const junctions = extra.points.filter((x) => x.kind === "connection");
  assert(junctions.length > 0);
  await layers.getByText("Conexões").click();
  await results(junctions.length);
  await first
    .getByRole("heading", { name: /Conexão hidráulica · hydro-junction-/ })
    .waitFor();
  assert.equal(
    await p.locator(".if-h-plot g[data-code^='hydro-junction-']").count(),
    junctions.length,
  );
  await layers.getByText("Trechos").click();
  await results(246);
  await button("Próxima").click();
  await p.locator(".if-pager").getByText("13–24 de 246").waitFor();
  await first.getByRole("link", { name: "Ver origem" }).click();
  await p.locator(".if-h-reference").waitFor();
  assert.match(state().get("fonte"), /^hydro-/);
  assert.equal(await button("Cadastrar na rede").count(), 0);
  await back();
  await p.locator(".if-pager").getByText("13–24 de 246").waitFor();
  await verify(desk, "rede-a2", true);
  await button("A0").click();
  await layers.getByText("Hidrantes", { exact: true }).click();
  await results(16);
  await choose("Situação", "pending");
  await results(15);
  await p.getByRole("searchbox").fill("hydrant-01");
  await results(1);
  await first.getByRole("link", { name: "Ver origem" }).click();
  await button("Cadastrar na rede").waitFor();
  assert.equal(state().get("fonte"), "hydrant-01");
  const mapUrl = new URL(
    await p.locator(".if-h-crumbs a").last().getAttribute("href"),
    root,
  );
  assert.deepEqual(
    ["tipo", "origem", "fonte", "camada"].map((k) =>
      mapUrl.searchParams.get(k),
    ),
    ["planta", "hidraulica", "hydrant-01", "hydrants"],
  );
  await verify(desk, "rede-origem", true);
  await button("Cadastrar na rede").click();
  await input("sector").fill("Portão 4");
  await input("condition").fill("Em conferência");
  await input("responsible").fill("Equipe de ensaio");
  await input("maintenance_on").fill(day(-1));
  await verify(desk, "rede-cadastro", true);
  await button("Salvar equipamento", dialog).click();
  await button("Editar").waitFor();
  const created = state().get("id");
  assert(created && created !== hydrant.id);
  assert.equal(
    (await a.read("water", { id: created })).data.source_id,
    "hydrant-01",
  );
  await p.goto(water);
  await results(3);
  const preview = p.locator(".if-h-plot button");
  await preview.focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Enter");
  await p.locator(".if-h-crumbs").waitFor();
  assert.equal(state().get("tipo"), "planta");
  await back();
  await results(3);
  await p.locator('.if-h-plot [data-code="well-01"]').click();
  await p.locator(".if-h-crumbs").waitFor();
  assert.equal(state().get("fonte"), "well-01");
  await p.goto(water + "?estado=notices");
  await button("Conferir lote").waitFor();
  await verify(desk, "rede-interferencias", true);
  const transformer = await registerSource(a, "transformer-ref-002");
  await registerSource(a, "pole-ref-129");
  const main = await a.cmd("node", node("main", "Entrada"));
  const circuit = await a.cmd("node", node("circuit", "Setor B"));
  const at = (h) => day(-3) + "T" + String(h).padStart(2, "0") + ":00:00-03:00";
  const read = (n, version, h, kwh, device = "M-01") =>
    a.cmd("reading", { node_id: n.id, version, device, at: at(h), kwh });
  await read(main, 1, 10, 1200);
  await read(main, 2, 11, 1550);
  await read(circuit, 1, 10, 170);
  await read(circuit, 2, 11, 200);
  await p.goto(energy + "?estado=net");
  await results(4);
  await verify(desk, "rede-eletrica", true);
  await button("Conferir transformadores").click();
  await results(13);
  await p.getByRole("searchbox").fill("transformer-ref-002");
  await results(1);
  await first.getByRole("link", { name: "Abrir ficha" }).click();
  await button("Revisar montagem").waitFor();
  assert.equal(state().get("id"), transformer.id);
  await verify(desk, "rede-montagem", true);
  assert.equal(
    (await a.read("networks", { id: transformer.id })).data.mounts.length,
    0,
  );
  await back();
  await results(1);
  await button("Leituras do parque").click();
  await button("Nova leitura").click();
  await input("node_id").selectOption(main.id);
  await input("device").fill("M-02");
  await input("at").fill(day(-3) + "T12:00");
  await input("kwh").fill("15");
  await input("confirmed").check();
  await button("Salvar leitura").click();
  await dialog.waitFor({ state: "hidden" });
  await p.getByText("Troca de aparelho", { exact: true }).waitFor();
  const logs = (await a.read("load_history", { id: main.id })).data;
  assert.deepEqual(
    logs.rows.map((x) => x.delta),
    [null, 350, null],
  );
  assert.deepEqual(
    [
      logs.summary.all,
      logs.summary.valid,
      logs.summary.first,
      logs.summary.break,
    ],
    [3, 1, 1, 1],
  );
  assert.equal(
    (
      await a.read("load_history", {
        id: main.id,
        from: at(11),
        limit: 1,
        offset: 1,
      })
    ).data.rows[0].delta,
    350,
  );
  await verify(desk, "rede-leituras", true);
  await choose("Origem da leitura", "main");
  await p
    .locator(".if-h-read-metrics button")
    .filter({ hasText: "Intervalos válidos" })
    .click();
  await p.locator(".if-h-interval").filter({ hasText: "350 kWh" }).click();
  await p.getByText("Leituras cumulativas", { exact: true }).waitFor();
  assert.equal(state().get("id"), main.id);
  await back();
  await p.waitForFunction(() =>
    document.activeElement?.classList.contains("if-h-interval"),
  );
  await m.goto(water);
  await results(3, m);
  for (const [width, height] of [
    [320, 740],
    [360, 800],
    [375, 812],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1366, 768],
    [1920, 1080],
  ]) {
    await m.setViewportSize({ width, height });
    await verify(mobile, "rede-" + width, width === 375);
  }
  await m.setViewportSize({ width: 740, height: 850 });
  await m.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await verify(mobile, "rede-zoom", true);
  await m.evaluate(() => (document.documentElement.style.fontSize = ""));
  await m.setViewportSize({ width: 375, height: 812 });
  await button("Novo equipamento", m).click();
  await m.getByRole("dialog").waitFor();
  await verify(mobile, "rede-novo-celular", true);
  await m.keyboard.press("Escape");
  await m.goto(energy + "?estado=net");
  await results(4, m);
  await verify(mobile, "rede-eletrica-celular", true);
  await m
    .getByRole("combobox", { name: "Área de energia" })
    .selectOption("readings");
  await m.locator(".if-h-interval").first().waitFor();
  await verify(mobile, "rede-leituras-celular", true);
  const tap = await station("tap-001");
  const [point] = (await a.read("water", { kind: "tap" })).data.rows;
  assert.equal(point.drawing, "A2");
  const fieldTap = (await field.read("water", { id: tap.id })).data;
  assert.equal(fieldTap.limited, true);
  assert.equal(fieldTap.drawing, "A2");
  await p.goto(water);
  await results(4);
  const row = p.locator(".if-h-card").filter({ hasText: "Torneira 01" });
  const target = new URL(
    await row.getByRole("link", { name: /Mapa/ }).getAttribute("href"),
    root,
  );
  assert.deepEqual(
    ["tipo", "origem", "id", "camada"].map((k) => target.searchParams.get(k)),
    ["rede", "hidraulica", tap.id, "secondary"],
  );
  await row.getByRole("link", { name: "Abrir ficha" }).click();
  await button("Editar").waitFor();
  const locate = p.locator(".if-h-crumbs a").last();
  assert.equal(
    new URL(await locate.getAttribute("href"), root).href,
    target.href,
  );
  if (inventory) {
    if (engine === "chrome" && process.env.INFRA_HYDRO_WEBGL !== "0") {
      await locate.click();
      const equipment = p.getByRole("link", { name: "Abrir equipamento" });
      await equipment.waitFor({ timeout: 45000 });
      await equipment.click();
      await button("Editar").waitFor();
      assert.equal(state().get("id"), tap.id);
      assert.equal(state().get("origem"), "mapa");
    }
    const { data } = await a.read("lot_search", { q: "Q-R-02" });
    const lot = data.rows.find((t) => t.code === "Q-R-02");
    assert(lot);
    const fromMap =
      water + "?estado=notices&tipo=lote&id=" + lot.id + "&origem=mapa";
    if (engine === "chrome" && process.env.INFRA_HYDRO_WEBGL !== "0") {
      await p.goto(
        root +
          "mapa-da-infraestrutura?tipo=ponto&id=" +
          lot.entity_id +
          "&origem=hidraulica",
        { waitUntil: "domcontentloaded" },
      );
      const route = p.getByRole("link", { name: "Ver interferências" });
      await route.waitFor({ timeout: 60000 });
      await p.waitForFunction(
        () =>
          document.querySelector(".if-park-limited") ||
          (document.querySelector("canvas[data-commercial-map-ready=true]") &&
            !document.querySelector("[data-map-boot]")),
        null,
        { timeout: 95000 },
      );
      await desk.shot("rede-mapa-lote");
      await route.click();
    } else await p.goto(fromMap);
    await button("Conferir lote").waitFor();
    assert.deepEqual(
      ["estado", "tipo", "id", "origem"].map((k) => state().get(k)),
      ["notices", "lote", lot.id, "mapa"],
    );
    await verify(desk, "rede-lote", true);
    await button("Conferir lote").click();
    assert.equal(await input("lot_id").count(), 0);
    await dialog.getByText(lot.code, { exact: true }).waitFor();
    assert.equal((await a.read("notices", { lot_id: lot.id })).data.total, 0);
    await button("Abrir revisão", dialog).click();
    await button("Reavaliar lote").waitFor();
    assert.equal(
      (await a.read("notices", { lot_id: lot.id })).data.rows[0].id,
      state().get("id"),
    );
    await verify(desk, "rede-revisao-lote", true);
    const hit = p
      .getByRole("link", { name: /Poço artesiano · well-02/ })
      .first();
    const reference = new URL(await hit.getAttribute("href"), root);
    assert.equal(reference.searchParams.get("fonte"), "well-02");
    assert.equal(reference.searchParams.get("tipo"), "planta");
    const reviewId = state().get("id");
    await hit.click();
    await p.getByRole("link", { name: "Revisão do lote" }).click();
    await button("Reavaliar lote").waitFor();
    assert.equal(state().get("id"), reviewId);
    await back();
    await p.getByRole("link", { name: "Voltar ao mapa" }).waitFor();
    const backToMap = new URL(
      await p
        .getByRole("link", { name: "Voltar ao mapa" })
        .getAttribute("href"),
      origin,
    );
    assert.equal(backToMap.searchParams.get("id"), lot.entity_id);
    assert.equal(backToMap.searchParams.get("tipo"), "ponto");
    await p.reload();
    await p.getByRole("heading", { name: "Revisões deste lote" }).waitFor();
    await p.locator(".if-h-risk .if-row").first().waitFor();
  }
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
    folder + "/hydro.json",
    JSON.stringify(
      { engine, cases, calls: desk.calls, initial, intervals: logs.summary },
      null,
      2,
    ),
  );
  assert.deepEqual(
    cases.flatMap((x) => x.violations ?? []),
    [],
  );
  assert.deepEqual(
    cases.flatMap((x) => x.small),
    [],
  );
  console.log(
    "PASS A0, A2, A3, PG17, E06, permission checks, maintenance, test and license due, map targets, keyboard, focus and viewport checks",
  );
} catch (e) {
  console.log(
    desk.errors,
    mobile.errors,
    (await p.locator("body").innerText()).slice(-1100),
  );
  await desk.shot("erro-hydro");
  await mobile.shot("erro-hydro-celular");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
