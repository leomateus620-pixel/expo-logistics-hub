// M03. Real app, real isolated PostgreSQL/PostgREST for every infra_* call.
// Other domains answer from synthetic fixtures on the same browser origin.
// Run with browser-db.mjs settings and INFRA_NAV_INVENTORY=.../registered.json.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  browserSession,
  chromium,
  folder,
  origin,
  start,
} from "./browser-db.mjs";
import { inspect } from "./map-inspect.mjs";
import { actor, park, uuid } from "./local-db.mjs";

const inventory =
  process.env.INFRA_NAV_INVENTORY || process.env.T + "/registered.json";
const viewport = { width: 1366, height: 768 };
const parkedSelector = '[data-infra-park="suspended"][inert]';
const liveSelector = '[data-infra-park="active"]:not([inert])';
const readyCanvas = 'canvas[data-commercial-map-ready="true"]';
const marker = "M03 · Vistoria interna de ensaio";
const gastronomy = "M03 · Alimentação de ensaio";
const routes = {
  infra: "/comissoes/infraestrutura/mapa-da-infraestrutura",
  gestao: "/mapa-comercial",
  gastronomia: "/comissoes/gastronomia/dashboard?dia=2028-05-01",
  publico: "/parque-completo",
};

async function publicFixture() {
  const dir = await mkdtemp(join(tmpdir(), "infra-m03-"));
  try {
    const file = join(dir, "park.json");
    await promisify(execFile)(process.execPath, [
      "--import",
      "tsx",
      "scripts/public-park/fixtures.ts",
      file,
    ]);
    return JSON.parse(await readFile(file, "utf8"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function otherDomains() {
  const data = JSON.parse(await readFile(inventory, "utf8"));
  // local-db.mjs normalizes the imported inventory to this test project.
  // Use identical IDs in Management and Infrastructure to exercise isolation.
  data.map_projects.id = park;
  for (const row of [...data.map_layers, ...data.map_entities])
    row.project_id = park;
  for (const lot of data.commercial_lots) {
    if (lot.status !== "BLOCKED") lot.status = "AVAILABLE";
  }
  const { lots, shapes, inventories, context } = await publicFixture();
  const scopes = Object.keys(inventories);
  const parkLots = lots.filter((l) => !l.scope.startsWith("pavilhao-"));
  const time = new Date().toISOString();
  const point = {
    id: uuid(501),
    name: gastronomy,
    status: "AVAILABLE",
    structure_id: uuid(401),
    structure_name: "Pavilhões de ensaio",
    structure_type: "FOOD_POINT",
    marker: [10, 0, -1],
    rings: null,
  };
  const tables = {
    ...data,
    user_roles: [{ role: "admin" }],
    gastro_context: {
      project_id: data.map_projects.id,
      org_id: data.map_projects.org_id,
      edition: 2028,
      starts_on: "2028-05-04",
      ends_on: "2028-05-10",
      version: 1,
    },
    gastro_map_revisions: [{ revision: 1 }],
    gastro_map_scene: { entities: context.entities },
    gastro_map_page: { points: [point], calibration: null, consulted_at: time },
    gastro_catalog: {
      points: [],
      suppliers: [],
      changes: [],
      consulted_at: time,
    },
    gastro_finance_page: {
      events: [],
      header: { commissions: [], points: [], tariffs: [], versions: [] },
      cut: 1,
      next: 0,
      more: false,
    },
    gastro_beverage_rollup: { rows: [], as_of: time },
    public_park_is_published: true,
    public_park_manifest: {
      scopes,
      allowed: true,
      access: "m03",
      geometry: "ensaio",
      revision: "1",
    },
    public_park_inventory: parkLots,
    public_park_geometry: shapes,
    public_park_track: null,
  };
  return { tables, parkLots };
}

const button = (p, name) => p.getByRole("button", { name, exact: true });
const capture = (p, name) =>
  p.screenshot({ path: join(folder, name + ".png"), animations: "disabled" });
const open = (p, name) =>
  p.goto(origin + routes[name], { waitUntil: "domcontentloaded" });

const evidence = {
  id: "M03",
  viewport,
  routes,
  started: new Date().toISOString(),
  source: {
    infra: "PostgreSQL local, PostgREST e migrações do checkout",
    gestao: "Inventário de ensaio da revisão do parque",
    gastronomia: "Cenário de ensaio no dashboard 3D da Gastronomia",
    publico: "scripts/public-park/fixtures.ts",
  },
  tabs: {},
  focus: [],
  history: [],
  checks: [],
  violations: [],
};
const { tables, parkLots } = await otherDomains();
const app = await start(inventory);
let browser;

async function configure(session) {
  const { ctx } = session;
  // browserSession blocks all external HTTP and uses local services. Supabase
  // realtime uses WebSocket, which needs an independent loopback boundary.
  await ctx.routeWebSocket(
    (url) => url.hostname !== "127.0.0.1",
    (ws) => ws.close(),
  );
  // Shared portal and management may preload the institutional assistant.
  // Keep it offline and fail if Infrastructure or the public park ever asks.
  await ctx.route("**/functions/v1/fenasoja-ai", async (route) => {
    const path = new URL(route.request().frame().page().url()).pathname;
    if (path === routes.infra || path === routes.publico)
      evidence.violations.push([path, "Assistente solicitado no mapa"]);
    await route.fulfill({ status: 204 });
  });
  await ctx.route("**/rpc/public_park_lot", async (route) => {
    const { _lot, _view } = route.request().postDataJSON();
    const item = parkLots.find((l) => l.id === _lot && l.scope === _view);
    await route.fulfill(
      item
        ? { json: item }
        : { status: 403, json: { message: "Lote fora da amostra" } },
    );
  });
}

async function observe(p, tab) {
  p.setDefaultTimeout(18000);
  const info = (evidence.tabs[tab] = { pages: {}, calls: 0 });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: false });
  p.on("pageerror", (e) =>
    evidence.violations.push([tab, e.message.slice(0, 200)]),
  );
  p.on("response", (res) => {
    const path = new URL(res.url());
    if (
      path.origin === origin &&
      res.request().resourceType() === "script" &&
      res.status() >= 400
    )
      evidence.violations.push([tab, path.pathname, res.status()]);
  });
  p.on("request", (req) => {
    const url = new URL(req.url());
    if (!url.pathname.includes("/rest/v1/")) return;
    const path = new URL(p.url()).pathname;
    const name = url.pathname.split("/").at(-1);
    info.calls++;
    const counters = (info.pages[path] ??= {});
    counters[name] = (counters[name] || 0) + 1;
    const publicTab = path === routes.publico;
    const view = name === "infra_read" ? req.postDataJSON()?.p_view : undefined;
    const protectedWarmPath = [
      "/portal",
      routes.gestao,
      routes.gastronomia.split("?")[0],
    ].includes(path);
    if (name.startsWith("infra_") && path !== routes.infra) {
      const preloadRead =
        protectedWarmPath &&
        (name === "infra_context" ||
          [
            "park",
            "atlas",
            "base_revision",
            "revision",
            "network_sheet",
          ].includes(view));
      if (!preloadRead) evidence.violations.push([tab, path, name, view]);
    }
    if (publicTab && (req.headers().authorization || req.headers().referer)) {
      evidence.violations.push([
        tab,
        "Sessão ou referência interna na consulta pública",
        name,
      ]);
    }
    if (publicTab && !name.startsWith("public_park_")) {
      evidence.violations.push([tab, "Consulta privada no mapa público", name]);
    }
    if (
      path === routes.infra &&
      (/^commercial_|^map_(entities|projects|entity_geometries|calibrations|layers)|^gastro_map_/.test(
        name,
      ) ||
        name === "expire_commercial_reservations")
    )
      evidence.violations.push([tab, "Consulta de outro mapa", name]);
    if (path !== routes.infra && req.postData()?.includes(marker)) {
      evidence.violations.push([tab, name, "Conteúdo de rascunho"]);
    }
  });
}

async function focus(p, tab) {
  await p.bringToFront();
  await p.waitForFunction(() => document.hasFocus());
  evidence.focus.push(tab);
  console.log("M03 foco", tab);
}

async function surface(p, name) {
  const state = await p.evaluate(
    ({ marker, gastronomy }) => ({
      containsMarker: document.body.textContent.includes(marker),
      privateStorage: [localStorage, sessionStorage].some((storage) =>
        Object.values(storage).some((value) => value.includes(marker)),
      ),
      privateForm: [...document.querySelectorAll("input,textarea")].some((el) =>
        el.value.includes(marker),
      ),
      containsFood: document.body.textContent.includes(gastronomy),
      infra: !!document.querySelector(".if-park:not([inert] *)"),
      public: !!document.querySelector(".park-scene"),
      gastro: !!document.querySelector(".gastro-aerial-card"),
      activeCommercial: !!document.querySelector(
        ".commercial-map-stage:not([inert] *)",
      ),
      technicalLayer:
        typeof window.root === "function" &&
        !window.root()?.gl.domElement.closest("[inert]") &&
        ["water", "hydrants", "wires", "secondary"].some((kind) =>
          window.root()?.scene.getObjectByName("infra-trace-" + kind),
        ),
    }),
    { marker, gastronomy },
  );
  assert.equal(state.privateStorage, false, name);
  assert.equal(state.infra, name === "infra", name);
  assert.equal(state.public, name === "publico", name);
  assert.equal(state.gastro, name === "gastronomia", name);
  if (name !== "infra") {
    assert.equal(state.containsMarker, false, name);
    assert.equal(state.privateForm, false, name);
    assert.equal(state.technicalLayer, false, name);
  }
  if (name !== "gastronomia") assert.equal(state.containsFood, false, name);
  assert.equal(state.activeCommercial, name === "gestao", name);
  return state;
}

async function draft(p) {
  const ready = await inspect(p);
  await open(p, "infra");
  await ready();
  await button(p, "Camadas").click();
  await button(p, "Hidráulica").click();
  const irrigation = p.getByRole("button", { name: /^Irrigação/ });
  assert.equal(await irrigation.getAttribute("aria-pressed"), "true");
  await irrigation.click();
  assert.equal(await irrigation.getAttribute("aria-pressed"), "false");
  await button(p, "Fechar ficha").click();
  await button(p, "Marcar no mapa").click();
  await button(p, "Área").click();
  for (const [x, y] of [
    [642, 335],
    [734, 330],
    [710, 407],
  ]) {
    await p.mouse.click(x, y);
  }
  await button(p, "Conferir").click();
  const dialog = p.getByRole("dialog");
  await dialog.locator("input[name=label]").fill(marker);
  await dialog.locator("input[name=sector]").fill("Pavilhões");
  await dialog.getByRole("checkbox").check();
  assert.equal((await app.admin.read("layers")).data.features.length, 0);
  await capture(p, "01-infra-rascunho");
  return p.evaluate(() => window.sceneMetrics());
}

async function profile(p) {
  assert.equal(
    await p.locator(".if-park").getAttribute("data-profile"),
    "Hidráulica",
  );
  const keys = await p.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith("infra:") && k.endsWith(":Hidráulica"))
      .map((k) => ({ key: k, layers: JSON.parse(localStorage.getItem(k)) })),
  );
  assert.equal(keys.length, 1);
  assert.equal(
    keys[0].key,
    [
      "infra",
      uuid(1),
      uuid(102),
      tables.gastro_context.project_id,
      app.c,
      "Hidráulica",
    ].join(":"),
  );
  assert(!keys[0].layers.includes("irrigation"));
  assert(keys[0].layers.includes("water"));
  return keys[0].layers;
}

async function confirm(p, pose) {
  const dialog = p.getByRole("dialog");
  assert.equal(await dialog.locator("input[name=label]").inputValue(), marker);
  assert.equal(
    await dialog.locator("input[name=sector]").inputValue(),
    "Pavilhões",
  );
  assert(await dialog.getByRole("checkbox").isChecked());
  const restored = await p.evaluate(() => window.sceneMetrics());
  assert(pose.camera.every((v, i) => Math.abs(v - restored.camera[i]) < 0.001));
  await profile(p);
  assert.equal((await app.admin.read("layers")).data.features.length, 0);
  await button(p, "Salvar no parque").click();
  await button(p, "Mover").waitFor();
  const { features } = (await app.admin.read("layers")).data;
  assert.equal(features.length, 1);
  assert.equal(features[0].label, marker);
  assert.equal(features[0].shape, "area");
  const [{ n }] =
    await app.db`select count(*)::int n from infra.geometry_versions`;
  assert.equal(n, 1);
  const layers = await profile(p);
  assert(layers.includes("works"));
  const checked = await surface(p, "infra");
  assert(checked.containsMarker);
  assert(
    checked.technicalLayer,
    "A sobreposição hidráulica deve estar visível na Infraestrutura",
  );
  await capture(p, "05-infra-confirmada");
  evidence.checks.push({
    draft: "camadas, posição, aceite e campos preservados",
    geometries: n,
    layers,
  });
}

async function commercial(p) {
  const ready = await inspect(p);
  await open(p, "gestao");
  await ready();
  const search = p.getByRole("searchbox", {
    name: "Buscar no mapa comercial",
    exact: true,
  });
  if (!(await search.isVisible()))
    await button(p, "Buscar no mapa comercial").click();
  await search.fill("B10");
  await search.press("Enter");
  await p.getByRole("option", { name: /B10\./ }).click();
  await p
    .locator(".commercial-map-details-panel")
    .filter({ hasText: "B10" })
    .waitFor();
  await surface(p, "gestao");
  await capture(p, "02-gestao-selecao");
}

async function food(p) {
  await open(p, "gastronomia");
  const stage = p.locator('[data-gastro-scene="3d"][data-state="ready"]');
  await stage
    .locator("canvas")
    .or(p.getByText("Esta página não carregou", { exact: true }))
    .first()
    .waitFor({ timeout: 75000 });
  assert(
    await stage.locator("canvas").isVisible(),
    "O dashboard da Gastronomia não iniciou o mapa",
  );
  await stage.scrollIntoViewIfNeeded();
  await stage.getByRole("button", { pressed: false }).first().click();
  await p
    .locator(".gastro-aerial-list")
    .getByText(gastronomy, { exact: true })
    .waitFor();
  await surface(p, "gastronomia");
  await capture(p, "03-gastronomia-selecao");
}

async function publicMap(p) {
  await inspect(p);
  await open(p, "publico");
  await p
    .locator('.park-scene[data-ready="true"] canvas')
    .waitFor({ timeout: 75000 });
  await surface(p, "publico");
  await button(p, "Lista").click();
  const list = p.locator(".public-map-list li button").first();
  await list.click();
  const selected = p.locator(".public-map-details");
  await selected.waitFor();
  await capture(p, "04-publico-selecao");
  return selected.innerText();
}

async function simultaneous(session) {
  const { page: p, ctx } = session;
  await observe(p, "infra");
  const pose = await draft(p);
  const [management, gastronomyTab, visitor] = await Promise.all([
    ctx.newPage(),
    ctx.newPage(),
    ctx.newPage(),
  ]);
  for (const [page, name] of [
    [management, "gestao"],
    [gastronomyTab, "gastronomia"],
    [visitor, "publico"],
  ]) {
    await observe(page, name);
  }
  await focus(management, "gestao");
  await commercial(management);
  await focus(gastronomyTab, "gastronomia");
  await food(gastronomyTab);
  await focus(visitor, "publico");
  const originalLot = await publicMap(visitor);
  assert.equal(ctx.pages().length, 4);
  for (const tab of ctx.pages()) {
    // The public app shares this browser profile yet may never send the token.
    assert.equal(
      await tab.evaluate(() => localStorage.getItem("fenasoja-last-user-id")),
      uuid(1),
    );
  }
  await focus(p, "infra");
  await confirm(p, pose);
  await focus(management, "gestao");
  await management
    .locator(".commercial-map-details-panel")
    .filter({ hasText: "B10" })
    .waitFor();
  await surface(management, "gestao");
  await focus(gastronomyTab, "gastronomia");
  await gastronomyTab
    .locator(".gastro-aerial-list")
    .getByText(gastronomy, { exact: true })
    .waitFor();
  await surface(gastronomyTab, "gastronomia");
  await focus(visitor, "publico");
  assert.equal(
    await visitor.locator(".public-map-details").innerText(),
    originalLot,
  );
  await surface(visitor, "publico");
  await button(visitor, "Fechar ficha do lote").click();
  await button(visitor, "Mapa").click();
  await visitor.waitForURL((url) => !url.searchParams.has("vista"));
  await visitor.reload({ waitUntil: "domcontentloaded" });
  await visitor
    .locator('.park-scene[data-ready="true"] canvas')
    .waitFor({ timeout: 75000 });
  await surface(visitor, "publico");
  await capture(visitor, "06-publico-apos-gravacao");
  await focus(p, "infra");
  await button(p, "Mover").waitFor();
  assert((await surface(p, "infra")).containsMarker);
  const { gestao, gastronomia, publico } = evidence.tabs;
  const foodRequests = gastronomia.pages[routes.gastronomia.split("?")[0]];
  const publicRequests = publico.pages[routes.publico];
  assert(gestao.pages[routes.gestao].commercial_lots > 0);
  assert(foodRequests.gastro_map_scene > 0);
  assert(foodRequests.gastro_map_page > 0);
  assert(publicRequests.public_park_lot > 0);
  assert(publicRequests.public_park_inventory >= 2);
  evidence.checks.push(
    "4 abas simultâneas, seleções preservadas e recarga pública sem a marcação interna",
  );
  await Promise.all([management, gastronomyTab, visitor].map((t) => t.close()));
}

function planRequests(session) {
  const counts = { park: 0, atlas: 0, base_revision: 0, network_sheet: 0 };
  for (const call of session.calls) {
    if (call.name === "infra_read" && Object.hasOwn(counts, call.action)) {
      assert.equal(call.status, 200, call.action);
      counts[call.action]++;
    }
  }
  return counts;
}

async function assertParked(p, canvas) {
  const parked = p.locator(parkedSelector);
  await parked.waitFor({ state: "attached" });
  assert(
    await canvas.evaluate(
      (el, selector) => !!el.closest(selector) && el.isConnected,
      parkedSelector,
    ),
  );
  assert.equal(
    await parked.locator(".if-park, .if-park-actions, .if-park-sheet").count(),
    0,
  );
  assert.equal(await parked.getByRole("button").count(), 0);
  assert.equal(await button(p, "Buscar no parque").count(), 0);
}

async function assertResumed(p, canvas) {
  const current = p.locator(liveSelector).locator(readyCanvas);
  await current.waitFor({ timeout: 95000 });
  assert(await current.evaluate((el, initial) => el === initial, canvas));
}

async function renderState(scene) {
  return scene.evaluate((object) => {
    const state = object.__r3f.root.getState();
    return {
      uuid: object.uuid,
      frame: state.gl.info.render.frame,
      frameloop: state.frameloop,
      events: state.events.enabled,
      controls: state.controls.enabled,
    };
  });
}

async function warmFirstEntry() {
  const session = await browserSession(browser, app.db, 1, viewport, tables);
  const { page: p } = session;
  try {
    await configure(session);
    await inspect(p);
    await p.goto(origin + "/comissoes/infraestrutura/dashboard", {
      waitUntil: "domcontentloaded",
    });
    await p.getByRole("heading", { name: "Central de operação" }).waitFor();
    const hiddenCanvas = p.locator(parkedSelector).locator(readyCanvas);
    await hiddenCanvas.waitFor({ state: "attached", timeout: 95000 });
    const canvas = await hiddenCanvas.elementHandle();
    await assertParked(p, canvas);
    const preload = planRequests(session);
    assert.equal(
      preload.park,
      1,
      "A primeira entrada deve preparar o parque sem abrir o mapa",
    );

    await p
      .locator('.commission-sidebar:visible a[href*="/mapa-da-infraestrutura"]')
      .click();
    await assertResumed(p, canvas);
    await button(p, "Buscar no parque").waitFor();
    const scene = await p.evaluateHandle((element) => {
      const active = window.root();
      if (active.gl.domElement !== element)
        throw Error("O observador selecionou outro canvas");
      return active.scene;
    }, canvas);
    const frame = await canvas.boundingBox();
    const before = await p.evaluate(() => window.sceneMetrics().camera);
    await p.mouse.move(
      frame.x + frame.width * 0.55,
      frame.y + frame.height * 0.6,
    );
    await p.mouse.wheel(0, -420);
    await p.waitForFunction(
      (pose) =>
        window
          .sceneMetrics()
          .camera.some((v, i) => Math.abs(v - pose[i]) > 0.02),
      before,
    );
    await p.evaluate(async () => {
      for (let i = 0; i < 40; i++) await new Promise(requestAnimationFrame);
    });
    const camera = await p.evaluate(() => window.sceneMetrics().camera);
    const firstOpen = planRequests(session);
    await p
      .locator(
        '.commission-sidebar:visible a[href*="/infraestrutura/demandas"]',
      )
      .click();
    await p.getByRole("heading", { name: "Demandas", exact: true }).waitFor();
    await assertParked(p, canvas);
    await p.waitForFunction(
      (object) => {
        const state = object.__r3f.root.getState();
        return (
          state.frameloop === "never" &&
          !state.events.enabled &&
          !state.controls.enabled
        );
      },
      scene,
      { timeout: 12000 },
    );
    const paused = await renderState(scene);
    assert(Number.isInteger(paused.frame), "Contador de frames indisponível");
    await p.waitForTimeout(700);
    assert.deepEqual(await renderState(scene), paused);
    await p.goBack();
    await assertResumed(p, canvas);
    const resumed = await renderState(scene);
    assert.equal(resumed.uuid, paused.uuid);
    assert.equal(resumed.frameloop, "demand");
    assert(
      resumed.controls && resumed.events,
      "Os controles e eventos devem retornar",
    );
    const restored = await p.evaluate(() => window.sceneMetrics().camera);
    assert(
      restored.every((v, i) => Math.abs(v - camera[i]) < 0.001),
      JSON.stringify({ camera, restored }),
    );
    const returned = planRequests(session);
    for (const heavy of ["park", "atlas", "network_sheet"])
      assert.equal(returned[heavy], firstOpen[heavy], heavy);
    await p
      .locator(".commission-sidebar:visible")
      .getByRole("button", { name: "Sair", exact: true })
      .click();
    await p.waitForFunction(() => !document.querySelector("[data-infra-park]"));
    assert.equal(await p.locator(".if-park-stage canvas").count(), 0);
    assert.deepEqual(session.errors, []);
    evidence.checks.push({
      firstRoute: "dashboard",
      retainedThrough: "demandas",
      releasedOnSignOut: true,
      sameCanvas: true,
      paused,
      resumed,
      camera,
      restored,
      preload,
      firstOpen,
      returned,
    });
  } finally {
    await session.ctx.close();
  }
}

// Cross the portal through its actual links. Reopening with page.goto here would
// destroy both stores and could hide a leak from the retained management scene.
async function portalTrip(p) {
  const epoch = await p.evaluate(() => performance.timeOrigin);
  async function at(path) {
    await p.waitForURL((url) => url.pathname === path);
    assert.equal(await p.evaluate(() => performance.timeOrigin), epoch);
    evidence.history.push(path);
    console.log("M03 navegação", path);
  }
  await button(p, "Fechar ficha").click();
  await at(routes.infra);
  const infraCanvas = await p
    .locator(liveSelector)
    .locator(readyCanvas)
    .elementHandle();
  await p.locator('.commission-sidebar:visible a[href="/portal"]').click();
  await at("/portal");
  await assertParked(p, infraCanvas);
  await p
    .getByRole("link", { name: "Abrir mapa: Mapa Comercial", exact: true })
    .click();
  await at(routes.gestao);
  await p
    .locator(".commercial-map-stage canvas[data-commercial-map-ready=true]")
    .waitFor({ timeout: 95000 });
  await p.locator("[data-map-boot]").waitFor({ state: "hidden" });
  await surface(p, "gestao");
  await assertParked(p, infraCanvas);
  const searchTitle = "Buscar no mapa comercial";
  const input = p.getByRole("searchbox", { name: searchTitle, exact: true });
  if (!(await input.isVisible())) await button(p, searchTitle).click();
  await input.press("Enter");
  const filters = p.getByRole("group", {
    name: "Filtrar por situação comercial",
  });
  const blocked = filters.getByRole("button", { name: /Bloqueado/ });
  await blocked.click();
  assert.equal(await blocked.getAttribute("aria-pressed"), "true");
  await capture(p, "07-gestao-filtro");
  const managementCanvas = await p
    .locator(".commercial-map-stage canvas[data-commercial-map-ready=true]")
    .elementHandle();
  await p.goBack();
  await at("/portal");
  await p.goBack();
  await at(routes.infra);
  await assertResumed(p, infraCanvas);
  await p
    .locator(".if-park-stage canvas[data-commercial-map-ready=true]")
    .waitFor({ timeout: 95000 });
  await p
    .locator(".if-park-stage [data-map-boot]")
    .waitFor({ state: "hidden" });
  await surface(p, "infra");
  await button(p, "Camadas").click();
  await button(p, "Hidráulica").click();
  assert.equal(
    await p
      .getByRole("button", { name: /^Irrigação/ })
      .getAttribute("aria-pressed"),
    "false",
  );
  await profile(p);
  await button(p, "Fechar ficha").click();
  const sheet = p.locator(".if-park-sheet");
  const opener = button(p, "Buscar no parque");
  await opener.click();
  await sheet.getByRole("searchbox").fill(marker);
  await sheet.locator(".if-row").filter({ hasText: marker }).first().click();
  await button(p, "Mover").waitFor();
  assert((await surface(p, "infra")).containsMarker);
  await capture(p, "08-infra-com-gestao-retida");
  await button(p, "Voltar à busca").click();
  assert.equal(await sheet.getByRole("searchbox").inputValue(), marker);
  assert.equal(await sheet.locator(".if-row:focus").count(), 1);
  await button(p, "Fechar ficha").click();
  assert(await opener.evaluate((el) => el === document.activeElement));
  const suspended = await managementCanvas.evaluate((el) => ({
    connected: el.isConnected,
    inert: !!el.closest("[inert][aria-hidden=true]"),
    hidden: getComputedStyle(el).visibility === "hidden",
  }));
  assert.deepEqual(suspended, { connected: true, inert: true, hidden: true });
  // A second pass exercises actual drawing callbacks in the presence of the
  // suspended canvas. Cancel explicitly and verify the original row survives.
  await button(p, "Marcar no mapa").click();
  await button(p, "Ponto").click();
  await p.mouse.click(655, 370);
  await button(p, "Conferir").click();
  await p.getByRole("dialog").waitFor();
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  await button(p, "Cancelar marcação").click();
  assert.equal((await app.admin.read("layers")).data.features.length, 1);
  await p.goForward();
  await at("/portal");
  await p.goForward();
  await at(routes.gestao);
  await p
    .locator(".commercial-map-stage canvas[data-commercial-map-ready=true]")
    .waitFor();
  await surface(p, "gestao");
  assert(
    await managementCanvas.evaluate(
      (el) => el.isConnected && !el.closest("[inert]"),
    ),
  );
  if (!(await filters.isVisible())) {
    if (!(await input.isVisible())) await button(p, searchTitle).click();
    await input.press("Enter");
  }
  assert.equal(await blocked.getAttribute("aria-pressed"), "true");
  await capture(p, "09-gestao-retomada");
  evidence.checks.push({
    sameDocument: true,
    suspended,
    preservedFilter: "Bloqueado",
    restoredFocus: true,
  });
}

async function otherRoles() {
  const denied = [];
  for (const [name, person] of [
    ["Comercial", 3],
    ["Outro escopo", 5],
    ["Visitante", null],
  ]) {
    for (const view of ["park", "layers"]) {
      await assert.rejects(actor(app.db, person, app.c).read(view), {
        code: "42501",
      });
      denied.push({ name, view, code: "42501" });
    }
  }
  const onlyCommercial = await browserSession(browser, app.db, 3, viewport);
  try {
    await configure(onlyCommercial);
    await observe(onlyCommercial.page, "soComercial");
    await open(onlyCommercial.page, "infra");
    await onlyCommercial.page
      .getByRole("heading", { name: "Acesso restrito" })
      .waitFor();
    assert.equal(
      await onlyCommercial.page
        .locator(".if-park, canvas[data-commercial-map-ready]")
        .count(),
      0,
    );
    assert.equal(
      onlyCommercial.calls.filter(
        (c) => c.name === "infra_read" && c.status === 200,
      ).length,
      0,
    );
    assert.deepEqual(onlyCommercial.errors, []);
    await capture(onlyCommercial.page, "10-acesso-comercial-negado");
    evidence.checks.push({
      denied,
      browser: "Acesso restrito para usuário apenas com map.view",
    });
  } finally {
    await onlyCommercial.ctx.close();
  }
}

try {
  browser = await chromium.launch({ channel: "chrome" });
  evidence.browser = browser.version();
  evidence.database = (
    await app.db`select current_database() as name, current_setting('server_version') as version`
  )[0];
  const session = await browserSession(browser, app.db, 1, viewport, tables);
  await configure(session);
  await warmFirstEntry();
  await simultaneous(session);
  console.log("M03 abas simultâneas OK");
  await portalTrip(session.page);
  console.log("M03 troca no mesmo documento OK");
  await otherRoles();
  await app.snapshot();
  const [{ n }] =
    await app.db`select count(*)::int n from pg_tables where schemaname in ('auth','public','gastro_private')`;
  evidence.checks.push({ unchangedExternalTables: n });
  assert.deepEqual(session.unexpected, []);
  assert.deepEqual(session.errors, []);
  assert.deepEqual(evidence.violations, []);
  assert.equal(
    session.calls.filter(
      (c) => c.name === "infra_command" && c.action === "feature",
    ).length,
    1,
  );
  evidence.infraCalls = session.calls;
  evidence.result = "aprovado";
  console.log("M03 PASS", evidence.history, evidence.focus);
} catch (error) {
  evidence.result = "falhou";
  evidence.failure = String(error).slice(0, 700);
  const pages = browser?.contexts().flatMap((c) => c.pages()) ?? [];
  for (const [i, page] of pages.entries()) {
    console.log(
      new URL(page.url()).pathname,
      (
        await page
          .locator("body")
          .innerText({ timeout: 2500 })
          .catch(() => "")
      ).slice(-540),
    );
    await capture(page, "falha-" + i).catch(() => {});
  }
  console.log(evidence.violations);
  throw error;
} finally {
  await browser?.close();
  await app.close();
  evidence.finished = new Date().toISOString();
  await writeFile(
    join(folder, "M03.json"),
    JSON.stringify(evidence, null, 2) + "\n",
  );
}
