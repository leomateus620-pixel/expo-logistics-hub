import assert from "node:assert/strict";
import { launch, profiles, routes, session } from "./performance-browser.mjs";
import { install, ready } from "./performance-map.mjs";
import { contact } from "./service.mjs";

async function memory({ page, cdp }) {
  await page.waitForTimeout(850);
  if (!cdp) return { park: await page.evaluate(() => window.parkState()) };
  // Only during the dedicated retention test. Never during startup or FPS.
  await cdp.send("HeapProfiler.collectGarbage");
  const metrics = await cdp.send("Memory.getDOMCounters");
  const { usedSize, backingStorageSize } = await cdp.send(
    "Runtime.getHeapUsage",
  );
  const heapMB = Number((usedSize / 1048576).toFixed(1));
  const backingBytes = backingStorageSize;
  const sampledAt = Date.now();
  const { park, renderers, resources } = await page.evaluate(() => ({
    park: window.parkState(),
    renderers: window.retainedRenderers(),
    resources: window.parkResources?.(),
  }));
  return {
    ...metrics,
    sampledAt,
    heapMB,
    heapBytes: usedSize,
    backingBytes,
    renderers,
    park,
    resources,
  };
}
// Aggregate by V8 node kind in memory. Never persist strings or snapshot data.
async function memoryKinds(cdp) {
  const chunks = [];
  const collect = ({ chunk }) => chunks.push(chunk);
  cdp.on("HeapProfiler.addHeapSnapshotChunk", collect);
  try {
    await cdp.send("HeapProfiler.takeHeapSnapshot", {
      reportProgress: false,
      captureNumericValue: false,
    });
  } finally {
    cdp.off("HeapProfiler.addHeapSnapshotChunk", collect);
  }
  const {
    nodes,
    snapshot: { meta },
  } = JSON.parse(chunks.join(""));
  const size = meta.node_fields.indexOf("self_size");
  const detached = meta.node_fields.indexOf("detachedness");
  const totals = {};
  let detachedNative = 0;
  for (let i = 0; i < nodes.length; i += meta.node_fields.length) {
    const kind = meta.node_types[0][nodes[i]];
    if (detached >= 0 && kind === "native" && nodes[i + detached] === 2)
      detachedNative++;
    const item = (totals[kind] ??= { bytes: 0, count: 0 });
    item.bytes += nodes[i + size];
    item.count++;
  }
  return { totals, detachedNative: detached >= 0 ? detachedNative : null };
}
async function tab({ page, ctx, cdp }) {
  if (cdp)
    await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: false });
  const other = await ctx.newPage();
  try {
    await other.bringToFront();
    const state = await page.evaluate(() => {
      const nativeHidden = document.hidden;
      const focused = document.hasFocus();
      if (!nativeHidden) {
        // Headless browsers may keep both targets visible despite changing focus.
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: "hidden",
        });
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }
      return { nativeHidden, focused };
    });
    await other.waitForTimeout(1800);
    await page.bringToFront();
    if (!state.nativeHidden)
      await page.evaluate(() => {
        delete document.visibilityState;
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
      });
    await page.waitForFunction(
      () => !document.hidden && window.parkState()?.ready,
    );
    return { ...state, park: await page.evaluate(() => window.parkState()) };
  } finally {
    await other.close();
  }
}
async function lose(page) {
  const supported = await page.evaluate(() => {
    const ext = window
      .parkRoot()
      .gl.getContext()
      .getExtension("WEBGL_lose_context");
    if (!ext) return false;
    window.qaExtension = ext;
    ext.loseContext();
    return true;
  });
  assert(supported, "WEBGL_lose_context is unavailable");
  await page.locator(".if-park-limited").first().waitFor();
}
async function search(page, query) {
  await page.locator(".if-find").click();
  await page.locator(".if-park-sheet input[type=search]").fill(query);
  await page.locator(".if-park-sheet .if-row").first().waitFor();
}
// A separate process and profile keep the stationary panel focused while the
// test process closes and reopens the map. Both collect at the same barriers.
async function stationaryPanel(app, device) {
  const profile = profiles[device];
  const browser = await launch(profile);
  let control;
  try {
    control = await session(browser, profile, app, "painel");
    await install(control, app, false);
    await control.page.goto(control.base + routes.painel, {
      waitUntil: "domcontentloaded",
    });
    await control.page.locator(".if-open-park").waitFor();
    const first = await control.page.evaluate(() => performance.timeOrigin);
    return {
      user: control,
      async verify() {
        assert.equal(
          await control.page.evaluate(() => performance.timeOrigin),
          first,
        );
        assert.deepEqual(control.counts.scene, []);
        assert.deepEqual(control.errors, []);
        assert.deepEqual(control.unexpected, []);
        assert.equal(control.counts.failures, 0);
        assert.equal(
          await control.page.locator(".if-open-park").isVisible(),
          true,
        );
      },
      async close() {
        try {
          await control.close();
        } finally {
          await browser.close();
        }
      },
    };
  } catch (error) {
    try {
      await control?.close();
    } finally {
      await browser.close();
    }
    throw error;
  }
}

async function measurePair(user, panel, snapshot) {
  const [sample, control] = await Promise.all([
    memory(user),
    panel && memory(panel.user),
  ]);
  if (control) {
    assert.equal(control.park, null);
    assert.equal(control.renderers, 0);
    sample.control = control;
  }
  if (snapshot) {
    // Serialize snapshots to bound peak heap usage of the test runner.
    for (const [target, probe] of [
      [sample, user],
      [control, panel?.user],
    ]) {
      if (!target || !probe?.cdp) continue;
      const { totals, detachedNative } = await memoryKinds(probe.cdp);
      target.memoryKinds = totals;
      target.detachedNative = detachedNative;
    }
  }
  return sample;
}

export async function continuity(user, app, device, report) {
  const { page, base, ctx, counts, portal, calls } = user;
  const cycles = Number(process.env.INFRA_PERF_CYCLES ?? 10);
  assert(
    Number.isInteger(cycles) && cycles >= 1 && cycles <= 120,
    "INFRA_PERF_CYCLES must be an integer in 1..120",
  );
  const withPanel = process.env.INFRA_PERF_CONTROL === "1";
  assert(!withPanel || user.cdp, "The retention control requires Chromium");
  let panel;
  const result = {
    device,
    cycles: [],
    requested: cycles,
    withPanel,
    browser: ctx.browser()?.version(),
  };
  (report.continuity ??= []).push(result);
  const parkCalls = () => counts.api.filter((x) => x.name === "park");
  const close = () =>
    page.getByRole("button", { name: "Fechar ficha", exact: true }).click();
  await install(user, app, false);
  try {
    await page.goto(base + routes.painel, { waitUntil: "domcontentloaded" });
    await page.locator(".if-open-park").waitFor();
    const documentTime = await page.evaluate(() => performance.timeOrigin);
    portal.failPark = true;
    const open = () => page.locator(".if-open-park").click();
    await open();
    const retry = page.locator(".infra .if-feedback button");
    await retry.waitFor();
    assert.deepEqual(
      parkCalls().map((x) => x.status),
      [503],
    );
    await retry.click();
    await ready(user);
    result.retry = parkCalls().map((x) => x.status);
    assert.deepEqual(result.retry, [503, 200]);
    await page.waitForTimeout(1400);
    result.before = await page.evaluate(() => window.parkState());
    result.tab = await tab(user);
    assert.deepEqual(result.before.ids, result.tab.park.ids);
    result.tab.cameraShift = Math.max(
      ...result.before.camera.map((v, i) =>
        Math.abs(v - result.tab.park.camera[i]),
      ),
    );
    assert(result.tab.cameraShift < 0.001, "Camera changed in the background");
    const oldLayers = calls.filter((x) => x.action === "layers").length;
    await ctx.setOffline(true);
    await page
      .locator(".if-map-alert")
      .filter({ hasText: "Sem sincronização" })
      .waitFor();
    const newTicket = await app.admin.cmd("open", {
      ...contact,
      location_hint: "TESTE-4",
      entry_code: "REDE-" + device,
    });
    await page.waitForTimeout(700);
    await ctx.setOffline(false);
    await page
      .locator(".if-map-alert")
      .filter({ hasText: "Sem sincronização" })
      .waitFor({ state: "hidden" });
    await search(page, newTicket.protocol);
    await page
      .locator(".if-park-sheet .if-row")
      .filter({ hasText: newTicket.protocol })
      .first()
      .waitFor();
    await close();
    result.reconnect = {
      parkCalls: parkCalls().length,
      layers: calls.filter((x) => x.action === "layers").length - oldLayers,
      park: await page.evaluate(() => window.parkState()),
    };
    assert.equal(result.reconnect.parkCalls, 2);
    assert(result.reconnect.layers > 0);
    assert.deepEqual(result.reconnect.park.ids, result.before.ids);
    await lose(page);
    await page.waitForTimeout(450);
    const start = performance.now();
    await page.evaluate(() => {
      window.qaExtension.restoreContext();
      delete window.qaExtension;
    });
    await page.waitForFunction(() => window.restored > 0);
    result.restore = await ready(user);
    result.restoreMs = Math.round(performance.now() - start);
    assert.equal(result.restore.health.status, "ready");
    await lose(page);
    const fallback = page.getByRole("button", {
      name: "Usar a planta de apoio",
    });
    result.supportClickable = await fallback.evaluate((button) => {
      const box = button.getBoundingClientRect();
      return button.contains(
        document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        ),
      );
    });
    if (result.supportClickable) await fallback.click();
    await page.locator(".if-support").waitFor({ timeout: 13000 });
    await page.evaluate(() => {
      delete window.qaExtension;
    });
    await search(page, "B1");
    await page.locator(".if-park-sheet .if-row").first().click();
    await page.getByRole("heading", { name: "Local no parque" }).waitFor();
    await close();
    result.limited = {
      paths: await page.locator(".if-support path").count(),
      search: true,
    };
    assert(result.limited.paths > 0);
    await page.getByRole("button", { name: "Reabrir o 3D" }).click();
    result.reopened = await ready(user);
    if (withPanel) panel = await stationaryPanel(app, device);
    for (let cycle = 1; cycle <= cycles; cycle++) {
      await page.goBack();
      await page.locator(".if-open-park").waitFor();
      const snapshot =
        user.cdp &&
        process.env.INFRA_PERF_HEAP === "1" &&
        [2, 10, 30, 60, cycles].includes(cycle);
      const closed = await measurePair(user, panel, snapshot);
      assert.equal(closed.park, null);
      if (panel) {
        assert.equal(closed.resources.connected, 0);
        assert.equal(closed.resources.scenes, 0);
      }
      assert.equal(
        await page.evaluate(() => performance.timeOrigin),
        documentTime,
        "Unexpected document reload",
      );
      const began = performance.now();
      await open();
      await ready(user);
      const ms = Math.round(performance.now() - began);
      const visible = await measurePair(user, panel, snapshot && !!panel);
      if (panel) {
        assert.equal(visible.resources.connected, 1);
        assert.equal(visible.resources.scenes, 1);
        assert.equal(visible.resources.available, 1);
      }
      result.cycles.push({ closed, visible, ms });
      assert.equal(visible.park.active, 1);
      console.log(
        device,
        "reopen",
        cycle,
        ms,
        "ms",
        visible.heapMB,
        "MB",
        visible.jsEventListeners,
        "listeners",
        visible.renderers,
        "renderers",
      );
    }
    if (panel) {
      await page.goBack();
      await page.locator(".if-open-park").waitFor();
      await page.waitForTimeout(5000);
      result.settled = await measurePair(
        user,
        panel,
        process.env.INFRA_PERF_HEAP === "1",
      );
      assert.equal(result.settled.park, null);
      assert.equal(result.settled.resources.connected, 0);
      assert.equal(result.settled.resources.scenes, 0);
      await panel.verify();
      result.panelVerified = true;
    }
    if (user.cdp) {
      // After garbage collection the one current renderer should not accumulate
      // older generations, even after losing its context or switching tabs.
      const retained = result.cycles.map(({ visible }) => visible.renderers);
      assert(
        retained.every((n) => n === 1),
        "Renderer retention " + retained.join(","),
      );
    }
    result.errors = user.errors;
    result.unexpected = user.unexpected;
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.unexpected, []);
    assert(
      result.supportClickable,
      "The support button is obscured during WebGL loss",
    );
    console.log(device, "continuity measured");
  } catch (e) {
    result.error = e.message.slice(0, 220);
    console.error("continuity", device, result.error);
    if (process.env.INFRA_PERF_DEBUG)
      console.error(
        e.stack?.slice(0, 460),
        (
          await page
            .locator("body")
            .innerText()
            .catch(() => "")
        ).slice(-320),
      );
    process.exitCode = 1;
  } finally {
    await panel?.close();
  }
}
