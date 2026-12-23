// Alternate two local builds to isolate code loading during the park read.
// For scene parity, interaction and draw calls use the complete performance.mjs.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { loadavg } from "node:os";
import { folder, start } from "./browser-db.mjs";
import { launch, profiles, routes, session } from "./performance-browser.mjs";
import { install, ready } from "./performance-map.mjs";
import { contact } from "./service.mjs";

const diagnostic = process.env.INFRA_PERF_DIAGNOSTICS === "1";
const sampleCPU = process.env.INFRA_PERF_CPU_PROFILE === "1";
if (sampleCPU) assert(diagnostic, "CPU profile needs diagnostic mode");
const ports = diagnostic
  ? { diagnostics: Number(process.env.INFRA_TEST_PORT) }
  : {
      before: Number(process.env.INFRA_CONTROL_PORT),
      after: Number(process.env.INFRA_TEST_PORT),
    };
const devices = (
  process.env.INFRA_PERF_DEVICES ?? "desktop,iphone,android"
).split(",");
const runs = Number(process.env.INFRA_PERF_RUNS ?? 5);
assert(Number.isInteger(runs) && runs > 0);
if (!diagnostic) assert.notEqual(ports.before, ports.after);
const report = {
  date: new Date().toISOString(),
  builds: {},
  runs,
  devices,
  profiles,
  layout: "normal",
  rows: [],
  snapshot: false,
};
for (const [key, port] of Object.entries(ports)) {
  assert(Number.isInteger(port) && port > 0 && port < 65536);
  const html = await fetch("http://127.0.0.1:" + port + routes.infra).then(
    (r) => r.text(),
  );
  assert(!html.includes("/@vite/client"));
  const entry = html.match(/\/assets\/[^"' ]+\.js/)?.[0];
  assert(entry);
  report.builds[key] = entry;
}
for (const d of devices) assert(Object.hasOwn(profiles, d));
const app = await start(
  process.env.INFRA_NAV_INVENTORY ?? process.env.T + "/inventory.json",
);
// Capture initial marks before later layer work can replace them. The
// diagnostic pass uses the production build, without the optional QA overlay.
function observeStages() {
  const records = (window.parkTimings = []);
  const names = ["mark", "measure", "longtask"].filter((name) =>
    window.PerformanceObserver?.supportedEntryTypes?.includes(name),
  );
  if (!names.length) return;
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (
        entry.entryType === "longtask" ||
        entry.name.startsWith("commercial-map:")
      ) {
        records.push({
          name: entry.name,
          kind: entry.entryType,
          at: entry.startTime,
          elapsed: entry.duration,
        });
      }
    }
  });
  observer.observe({ entryTypes: names });
}
function readStages(readyAt) {
  const prefix = "commercial-map:";
  const marks = {},
    measures = {},
    totals = {},
    longTasks = [];
  const records = window.parkTimings.length
    ? window.parkTimings
    : performance
        .getEntries()
        .filter((e) => e.name.startsWith(prefix))
        .map((e) => ({
          name: e.name,
          kind: e.entryType,
          at: e.startTime,
          elapsed: e.duration,
        }));
  for (const entry of records.sort((a, b) => a.at - b.at)) {
    if (Math.round(entry.at + entry.elapsed) > readyAt) continue;
    if (entry.kind === "longtask") {
      longTasks.push([Math.round(entry.at), Math.round(entry.elapsed)]);
      continue;
    }
    const name = entry.name.slice(prefix.length);
    if (entry.kind === "mark") marks[name] ??= Math.round(entry.at);
    if (entry.kind === "measure") {
      measures[name] ??= Math.round(entry.elapsed);
      totals[name] = (totals[name] ?? 0) + entry.elapsed;
    }
  }
  return { marks, measures, totals, longTasks };
}
// Optional isolated Chromium run. Store only aggregated leaf sample counts,
// local bundle names and source locations, never full profiles or request URLs.
async function endCPU(cdp, marks) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  const nav = metrics.find((m) => m.name === "NavigationStart").value * 1000;
  const { profile } = await cdp.send("Profiler.stop");
  await cdp.send("Profiler.disable");
  await cdp.send("Performance.disable");
  const start = marks["critical-scene:start"];
  const end = marks["critical-scene:end"];
  assert(
    Number.isFinite(nav) && Number.isFinite(start) && end > start,
    "Missing navigation or scene interval for CPU profile",
  );
  const nodes = new Map(profile.nodes.map((x) => [x.id, x.callFrame]));
  const counts = new Map(),
    files = new Map();
  let time = profile.startTime / 1000 - nav,
    samples = 0;
  for (let i = 0; i < profile.samples.length; i++) {
    time += profile.timeDeltas[i] / 1000;
    if (time < start || time > end) continue;
    const frame = nodes.get(profile.samples[i]);
    const file =
      frame.url.match(/\/assets\/([\w.-]+\.js)$/)?.[1] ?? "(runtime)";
    const name = frame.functionName.replace(/[^\w$(). -]/g, "").slice(0, 48);
    const key = [file, frame.lineNumber + 1, frame.columnNumber + 1, name].join(
      ":",
    );
    counts.set(key, (counts.get(key) ?? 0) + 1);
    files.set(file, (files.get(file) ?? 0) + 1);
    samples++;
  }
  assert(samples > 0, "No CPU samples inside scene preparation");
  const descending = ([, a], [, b]) => b - a;
  return {
    samples,
    files: [...files].sort(descending),
    hotspots: [...counts].sort(descending).slice(0, 25),
  };
}
async function pair(device, variant, n) {
  const profile = profiles[device];
  const browser = await launch(profile);
  let user;
  try {
    user = await session(browser, profile, app, "infra", {}, ports[variant]);
    // Compare the real route with its own controls, dimensions and initial layers.
    await install(user, app, false);
    const { page, base } = user;
    if (diagnostic) await page.addInitScript(observeStages);
    for (const mode of ["fria", "quente"]) {
      const row = {
        variant,
        device,
        mode,
        n,
        hostLoad1m: Number(loadavg()[0].toFixed(2)),
        version: browser.version(),
      };
      const errors = user.errors.length,
        calls = user.calls.length;
      report.rows.push(row);
      try {
        if (mode === "quente") await page.goto("about:blank");
        if (sampleCPU) {
          assert(user.cdp, "CPU profile requires Chromium");
          await user.cdp.send("Performance.enable");
          await user.cdp.send("Profiler.enable");
          await user.cdp.send("Profiler.start");
        }
        await page.goto(base + routes.infra, { waitUntil: "domcontentloaded" });
        const initial = await ready(user, row);
        row.rendering = [
          initial.size,
          initial.dpr,
          initial.quality.sceneTier,
          initial.quality.effectTier,
          initial.health.path,
        ];
        await page.waitForTimeout(150);
        const api = user.calls
          .slice(calls)
          .find((x) => x.action === "park" && x.status === 200);
        assert(api);
        row.parkMs = api.duration;
        row.resource = await page.evaluate(() => {
          const entries = performance.getEntriesByType("resource");
          const park = entries.find(
            (x) =>
              x.name.endsWith("/rpc/infra_read") && x.decodedBodySize > 1000000,
          );
          const renderer = entries.find((x) =>
            x.name.includes("/CommercialMapCanvas-"),
          );
          const times = (x) =>
            x ? [Math.round(x.startTime), Math.round(x.responseEnd)] : null;
          return { park: times(park), renderer: times(renderer) };
        });
        if (diagnostic) {
          row.diagnostics = await page.evaluate(readStages, row.ready);
          if (sampleCPU)
            row.cpu = await endCPU(user.cdp, row.diagnostics.marks);
          assert(
            Object.keys(row.diagnostics.marks).length > 0,
            "Missing renderer timing marks",
          );
        }
        const { park, renderer } = row.resource;
        row.rendererBeforeParkEnd =
          park && renderer ? renderer[0] < park[1] : null;
        row.overlap =
          park && renderer
            ? Math.max(
                0,
                Math.min(park[1], renderer[1]) - Math.max(park[0], renderer[0]),
              )
            : null;
        const warning =
          "ResizeObserver loop completed with undelivered notifications.";
        row.resizeWarnings = user.errors
          .slice(errors)
          .filter((e) => e.message === warning).length;
        assert.deepEqual(
          user.errors.filter((e) => e.message !== warning),
          [],
        );
        assert.deepEqual(user.unexpected, []);
        assert.equal(user.counts.failures, 0);
        const other = report.rows.find(
          (x) =>
            x.device === device &&
            x.mode === mode &&
            x.n === n &&
            x.variant !== variant,
        );
        if (other) assert.deepEqual(row.rendering, other.rendering);
        console.log(
          device,
          n,
          variant,
          mode,
          row.ready,
          "ms",
          row.overlap,
          "ms overlap",
          row.resizeWarnings,
          "warnings",
        );
      } catch (e) {
        row.error = e.message.slice(0, 180);
        console.error(device, n, variant, mode, row.error);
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
async function save() {
  const summary = {};
  for (const device of devices)
    for (const variant of Object.keys(ports))
      for (const mode of ["fria", "quente"]) {
        const samples = report.rows.filter(
          (x) =>
            x.device === device &&
            x.variant === variant &&
            x.mode === mode &&
            !x.error,
        );
        if (!samples.length) continue;
        const times = samples.map((x) => x.ready).sort((a, b) => a - b);
        const middle = Math.floor(times.length / 2);
        summary[[device, variant, mode].join("/")] = {
          n: times.length,
          median:
            times.length % 2
              ? times[middle]
              : (times[middle - 1] + times[middle]) / 2,
          worst: times.at(-1),
        };
      }
  await writeFile(
    folder + "/abertura.json",
    JSON.stringify({ ...report, summary }, null, 2) + "\n",
  );
}
try {
  for (let i = 1; i <= 5; i++) {
    const item = await app.admin.cmd("open", {
      ...contact,
      location_hint: "TESTE-" + i,
    });
    await app.admin.cmd("queue", item);
  }
  for (const d of devices)
    for (let n = 1; n <= runs; n++) {
      const variants = Object.keys(ports);
      for (const v of n % 2 ? variants : variants.reverse())
        await pair(d, v, n);
    }
  await app.snapshot();
  report.snapshot = true;
} finally {
  await app.close();
  await save();
}
