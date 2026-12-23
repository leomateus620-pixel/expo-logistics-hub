// Local-only production preview. See docs/infraestrutura-2028/DESEMPENHO.md.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { cpus, release, platform, loadavg } from "node:os";
import { createHash } from "node:crypto";
import { folder, start, origin } from "./browser-db.mjs";
import { launch, profiles, routes, session } from "./performance-browser.mjs";
import { contact } from "./service.mjs";
import { park } from "./local-db.mjs";
import { install, ready, motion } from "./performance-map.mjs";
import { continuity } from "./performance-continuity.mjs";

const runs = Number(process.env.INFRA_PERF_RUNS ?? 5);
assert(Number.isInteger(runs) && runs > 0);
const selected = (list, defaults) =>
  list ? list.split(",") : Object.keys(defaults);
const tests = selected(process.env.INFRA_PERF_TESTS, routes);
const devices = (
  process.env.INFRA_PERF_DEVICES ?? "desktop,iphone,android"
).split(",");
for (const name of tests)
  assert(Object.hasOwn(routes, name) || name === "continuidade");
for (const name of devices) assert(Object.hasOwn(profiles, name));
const source = await fetch(origin + routes.fila).then((r) => r.text());
assert(
  source.includes("/assets/") && !source.includes("/@vite/client"),
  "Start a local production preview with npm run preview",
);
const path =
  process.env.INFRA_NAV_INVENTORY ?? process.env.T + "/inventory.json";
const inventory = JSON.parse(await readFile(path, "utf8"));
const app = await start(path);
const report = {
  date: new Date().toISOString(),
  platform: [platform(), release(), cpus()[0].model],
  logicalProcessors: cpus().length,
  pg: (await app.db`show server_version`)[0].server_version,
  entry: source.match(/\/assets\/[^"' ]+\.js/)?.[0],
  profiles,
  tests,
  devices,
  runs,
  rows: [],
  snapshot: false,
};
// Compare the actual buffers, camera, effects and active rendering path.
// Never force an adaptive mode just to make the two rows match.
function compareMaps(rows) {
  const signature = ({ startPose, endPose, viewport, version }) => [
    version,
    viewport,
    ...[startPose, endPose].map((pose) => [
      pose.size,
      pose.dpr,
      pose.quality?.sceneTier,
      pose.quality?.effectTier,
      pose.health?.path,
      pose.camera.map((value) => Number(value.toFixed(4))),
    ]),
  ];
  const pairs = [];
  for (const infra of rows.filter((row) => row.key.includes("/infra/"))) {
    const key = infra.key.replace("/infra/", "/gestao/");
    const management = rows.find((row) => row.key === key && row.n === infra.n);
    if (!management) continue;
    const matched =
      JSON.stringify(signature(infra)) ===
      JSON.stringify(signature(management));
    pairs.push({
      key: infra.key,
      n: infra.n,
      matched,
      readyDelta: infra.ready - management.ready,
      fpsDelta: Number((infra.fps - management.fps).toFixed(1)),
    });
  }
  return pairs;
}
const summarize = () => {
  const rows = report.rows.filter((row) => !row.error);
  const groups = [...new Set(report.rows.map((r) => r.key))];
  report.pairs = compareMaps(rows);
  report.failures = report.rows
    .filter((r) => r.error)
    .map((r) => [r.key, r.n, r.error]);
  report.deviations = rows.flatMap((r) => {
    const limits = {
      ready: r.key.includes("/formulario/")
        ? null
        : r.key.match(/\/(infra|gestao)\//)
          ? 5000
          : 2500,
      touch: 200,
      layersTouch: 200,
      queue: 3000,
    };
    return Object.entries(limits)
      .filter(([field, limit]) => limit && r[field] > limit)
      .map(([field, limit]) => [r.key, r.n, field, r[field], limit]);
  });
  report.summary = Object.fromEntries(
    groups.map((key) => {
      const samples = rows.filter((row) => row.key === key);
      const result = { n: samples.length };
      for (const field of [
        "ready",
        "firstPaint",
        "ttfb",
        "floor",
        "touch",
        "layersTouch",
        "queue",
        "write",
        "apiMax",
        "apiTotal",
        "jsBytes",
        "js",
        "fps",
        "p95",
        "calls",
        "triangles",
        "geometries",
        "textures",
        "heapMB",
        "dpr",
      ]) {
        const values = samples
          .map((r) => r[field])
          .filter(Number.isFinite)
          .sort((a, b) => a - b);
        if (!values.length) continue;
        const center = Math.floor(values.length / 2);
        const median =
          values.length % 2
            ? values[center]
            : (values[center - 1] + values[center]) / 2;
        result[field] = [median, field === "fps" ? values[0] : values.at(-1)];
      }
      return [key, result];
    }),
  );
};
async function save() {
  summarize();
  await writeFile(
    folder + "/desempenho.json",
    JSON.stringify(report, null, 2) + "\n",
  );
}
async function prepare() {
  inventory.map_projects.id = park;
  for (const row of [...inventory.map_layers, ...inventory.map_entities])
    row.project_id = park;
  inventory.map_entities.push(
    ...(await app.db`select * from map_entities where classification='FOOD_POINT'`),
  );
  inventory.commercial_lots.push(
    ...(await app.db`select * from commercial_lots where commercial_unit='FOOD_POINT'`),
  );
  for (const k of ["map_entities", "commercial_lots"])
    inventory[k].sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const lot of inventory.commercial_lots) lot.status = "AVAILABLE";
  report.inventory = {
    project: park,
    reference: inventory.map_projects.reference_revision,
    entities: inventory.map_entities.length,
    lots: inventory.commercial_lots.length,
    sha256: createHash("sha256")
      .update(await readFile(path))
      .digest("hex"),
  };
  for (let i = 1; i <= 5; i++) {
    const req = await app.admin.cmd("open", {
      ...contact,
      location_hint: "TESTE-" + i,
    });
    await app.admin.cmd("queue", req);
  }
}
// Wait for a real populated state, then a frame boundary for painting.
// Navigation time includes the document, chunk graph, session, data and React.
async function ordinary(user, scenario, row) {
  const { page } = user;
  const selectors = {
    painel: [".if-flow a b", ".if-next-line"],
    fila: [".if-dispatch button.if-ticket"],
    formulario: [".if-public-request .if-choices button"],
  };
  const state = await page.waitForFunction(
    (list) => {
      if (
        !list.every((k) => document.querySelector(k)?.getClientRects().length)
      )
        return false;
      return new Promise((done) =>
        requestAnimationFrame(() => done(performance.now())),
      );
    },
    selectors[scenario],
    { timeout: 20000 },
  );
  row.ready = Math.round(await state.jsonValue());
}
async function activate({ page }, p, scenario, row) {
  const isForm = scenario === "formulario";
  const action = isForm
    ? page.locator(".if-public-request .if-choices button").first()
    : page.getByRole("button", { name: "Nova demanda", exact: true }).first();
  const target = isForm
    ? ".if-choices button[aria-pressed=true]"
    : "[role=dialog] form";
  await page.evaluate((target) => {
    window.nextFeedback = new Promise((done) => {
      window.addEventListener(
        "pointerdown",
        (e) => {
          const started = e.timeStamp;
          const check = () => {
            if (document.querySelector(target)?.getClientRects().length)
              requestAnimationFrame(() =>
                done(Math.round(performance.now() - started)),
              );
            else requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        },
        { once: true, capture: true },
      );
    });
  }, target);
  if (p.device) await action.tap();
  else await action.click();
  await page.locator(target).first().waitFor({ timeout: 4000 });
  row.touch = await page.evaluate(() =>
    Promise.race([
      window.nextFeedback,
      new Promise((r) => setTimeout(() => r(null), 2000)),
    ]),
  );
  assert(
    Number.isFinite(row.touch) && row.touch > 0,
    "No trusted pointer feedback",
  );
  if (!isForm) {
    await page.keyboard.press("Escape");
    await page.locator(target).first().waitFor({ state: "hidden" });
  }
}
async function queue({ page }, row) {
  // Independent SQL transaction in the same isolated database. No React
  // invalidation or foreground event can notify this browser about the write.
  const d = await app.admin.cmd("open", {
    ...contact,
    location_hint: "TESTE-1",
    entry_code: "P" + report.rows.length,
  });
  const before = performance.now();
  const ticket = await app.admin.cmd("queue", d);
  const committed = performance.now();
  row.write = Math.round(committed - before);
  assert.equal(d.duplicate, false);
  try {
    const shown = await page.waitForFunction(
      (protocol) => {
        if (
          ![...document.querySelectorAll(".if-dispatch button.if-ticket")].some(
            (el) =>
              el.getClientRects().length &&
              el.textContent.includes(protocol) &&
              el
                .querySelector(".if-ticket-state")
                ?.textContent.includes("Na fila"),
          )
        )
          return false;
        return new Promise((done) => requestAnimationFrame(() => done(true)));
      },
      d.protocol,
      { timeout: 8500 },
    );
    row.queue = Math.round(performance.now() - committed);
    await shown.dispose();
  } finally {
    await app.admin.cmd("cancel", {
      ...ticket,
      reason: "Fim do ensaio local",
      reply: "Encerrado em homologação",
    });
  }
}
async function sample(user, p, scenario, row) {
  const { page, counts, calls, unexpected, errors, base } = user;
  const before = {
    js: counts.js,
    bytes: counts.jsBytes,
    calls: calls.length,
    errors: errors.length,
  };
  await page.goto(base + routes[scenario], {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  const map = ["infra", "gestao"].includes(scenario);
  if (map) await ready(user, row);
  else await ordinary(user, scenario, row);
  const api = calls.slice(before.calls);
  if (scenario === "gestao")
    assert.equal(api.length, 0, "Management made Infrastructure calls");
  else
    assert(
      api.some(
        (call) =>
          call.action ===
            (map ? "park" : scenario === "formulario" ? "info" : "requests") &&
          call.status === 200,
      ),
      "Missing successful scoped read",
    );
  row.apiMax = api.length ? Math.max(...api.map((r) => r.duration)) : null;
  row.apiTotal = api.length
    ? api.reduce((sum, r) => sum + r.duration, 0)
    : null;
  row.api = api.map((r) => [r.action || r.name, r.duration, r.bytes]);
  row.js = counts.js - before.js;
  row.jsBytes = counts.jsBytes - before.bytes;
  Object.assign(
    row,
    await page.evaluate(() => ({
      firstPaint:
        Math.round(
          performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
        ) || null,
      ttfb:
        Math.round(
          performance.getEntriesByType("navigation")[0]?.responseStart,
        ) || null,
      overflow: Math.max(
        0,
        document.documentElement.scrollWidth - window.innerWidth,
      ),
      viewport: [
        window.innerWidth,
        window.innerHeight,
        window.devicePixelRatio,
      ],
      canvas: document.querySelectorAll("canvas[data-commercial-map-ready]")
        .length,
    })),
  );
  assert.deepEqual(row.viewport, [p.width, p.height, p.dpr]);
  if (map) await motion(user, p, scenario, row);
  else {
    await activate(user, p, scenario, row);
    if (scenario === "fila") await queue(user, row);
    row.sceneFiles = counts.scene;
    assert.deepEqual(counts.scene, [], "Unexpected 3D payload");
    assert.equal(row.canvas, 0);
  }
  assert.equal(counts.failures, 0);
  // Keep the performance sample and report this WebKit layout diagnostic
  // separately so a completed frame is never silently removed from the series.
  const observer =
    "ResizeObserver loop completed with undelivered notifications.";
  row.resizeWarnings = errors
    .slice(before.errors)
    .filter((e) => e.message === observer).length;
  assert.deepEqual(
    errors.filter((e) => e.message !== observer),
    [],
  );
  assert.deepEqual(unexpected, []);
}
async function pair(device, scenario, n) {
  const p = profiles[device];
  const browser = await launch(p);
  let user;
  try {
    user = await session(browser, p, app, scenario, inventory);
    if (scenario === "continuidade") {
      await continuity(user, app, device, report);
      return;
    }
    if (["infra", "gestao"].includes(scenario)) await install(user, app);
    for (const mode of ["fria", "quente"]) {
      const row = {
        key: [device, scenario, mode].join("/"),
        n,
        version: browser.version(),
        hostLoad1m: Number(loadavg()[0].toFixed(2)),
      };
      report.rows.push(row);
      try {
        if (mode === "quente") await user.page.goto("about:blank");
        await sample(user, p, scenario, row);
        console.log(
          row.key,
          n,
          row.ready,
          "ms",
          row.touch ?? "-",
          "toque",
          row.queue ?? "-",
          "fila",
          row.js,
          "js",
          row.fps ?? "-",
          "fps",
        );
      } catch (error) {
        row.error = error.message.slice(0, 190);
        console.error(row.key, n, row.error);
        if (process.env.INFRA_PERF_DEBUG)
          console.error(
            (
              await user.page
                .locator("body")
                .innerText()
                .catch(() => "")
            ).slice(-300),
            user.errors,
            user.calls.slice(-3),
          );
        process.exitCode = 1;
        break;
      }
    }
  } finally {
    await user?.close();
    await browser.close();
    await save();
  }
}
try {
  await prepare();
  for (const device of devices) {
    for (let n = 1; n <= runs; n++) {
      for (const scenario of n % 2 ? tests : [...tests].reverse()) {
        if (scenario !== "continuidade" || n === 1)
          await pair(device, scenario, n);
      }
    }
  }
  if (report.pairs.some((pair) => !pair.matched)) {
    console.error(
      "Different render conditions",
      report.pairs.filter((pair) => !pair.matched),
    );
    process.exitCode = 1;
  }
  await app.snapshot();
  report.snapshot = true;
} finally {
  await app.close();
  await save();
}
