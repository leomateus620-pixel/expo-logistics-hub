// Exercise the production TanStack routes with synthetic data and a local Nitro preview.
// See docs/validation/architectural-reconstruction-2028/performance.md for the protocol.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { launch, context } = require("../public-park/browser-common.cjs");
const { install } = require("../internal-ground/fixture.cjs");
const { enter } = require("./ultra-views.cjs");
const [dir, output, ...cases] = process.argv.slice(2);
const port = process.env.PARK_PREVIEW_PORT;
const openingOnly = process.env.ARCHITECTURE_OPENING_ONLY === "1";
const scopedLinks = process.env.ARCHITECTURE_LINKS === "1";
for (const p of [port, process.env.PARK_CANDIDATE_PORT])
  assert(/^\d+$/.test(p), "Local preview and fixture ports required");
const base = "http://127.0.0.1:" + port;
const synthetic = (name) =>
  JSON.parse(fs.readFileSync(path.join(dir, name + ".json")));

function observe() {
  performance.setResourceTimingBufferSize(4000);
  const refs = [];
  const events = (window.__THREE_DEVTOOLS__ ??= new EventTarget());
  events.addEventListener("observe", (event) => {
    if (event.detail.isScene) refs.push(new WeakRef(event.detail));
    // The fixed view ends with a single fullscreen triangle. Accumulate the
    // preceding scene passes rather than reporting the final composite alone.
    if (
      event.detail.isWebGLRenderer &&
      window.parent !== window &&
      location.pathname.endsWith("/maquete-3d")
    ) {
      const gl = event.detail,
        render = gl.render;
      const counter = (window.passes = { calls: 0, triangles: 0 });
      gl.render = function (...args) {
        const previous = gl.info.autoReset ? null : { ...gl.info.render };
        render.apply(this, args);
        counter.calls += gl.info.render.calls - (previous?.calls ?? 0);
        counter.triangles +=
          gl.info.render.triangles - (previous?.triangles ?? 0);
      };
    }
  });
  window.reviewRoot = () =>
    refs
      .map((ref) => ref.deref()?.__r3f?.root?.getState())
      .find((r) => r?.controls && r.gl.domElement.isConnected) ??
    window.qaRoot?.();
  window.losses = 0;
  document.addEventListener("webglcontextlost", () => window.losses++, true);
  window.times = {};
  const times = window.times;
  const proto = WebGL2RenderingContext.prototype;
  const link = proto.linkProgram;
  proto.linkProgram = function (...args) {
    times.linkStart ??= performance.now();
    return link.apply(this, args);
  };
  new MutationObserver(() => {
    if (
      document.querySelector(
        "[data-map-boot],.public-map-stage,.public-map-canvas,.commercial-map-shell",
      )
    )
      times.shell ??= performance.now();
    const canvas = document.querySelector(
      "canvas[data-commercial-map-ready=true]",
    );
    if (!canvas) return;
    times.prepared ??= performance.now();
    if (
      !document.querySelector("[data-map-boot],.public-map-stage") &&
      !canvas.closest(".park-scene[data-ready=false]") &&
      canvas.checkVisibility({ visibilityProperty: true }) &&
      window.reviewRoot()?.controls.enabled
    )
      times.interactive ??= performance.now();
  }).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-commercial-map-ready", "data-ready", "style"],
  });
}

function opening() {
  const mark = (key) =>
    performance.getEntriesByName("commercial-map:" + key)[0];
  const { shell, prepared, interactive, linkStart } = window.times;
  return {
    shell: Math.round(shell),
    prepared: Math.round(prepared),
    interactive: Math.round(interactive),
    firstDraw: Math.round(mark("first-draw")?.startTime) || null,
    compileDirect: Math.round(mark("compile-direct")?.duration) || null,
    linkToPrepared: Math.round(prepared - linkStart),
    gpu: window.__commercialMapRuntimeDiagnostics?.capture()?.gpuRenderer,
  };
}

// Estimate scene resources, excluding framebuffer allocations and driver overhead.
// Deduplicate shared buffers and textures referenced by material slots and uniforms.
function inventory() {
  const { gl, scene, camera, controls } = window.reviewRoot();
  const attributes = new Set(),
    materials = new Set(),
    textures = new Set();
  const attribute = (a) => {
    if (a?.array) attributes.add(a.data ?? a);
  };
  const texture = (t) => {
    if (t?.isTexture && t.image?.width && t.image?.height) textures.add(t);
  };
  scene.traverse((o) => {
    if (!o.geometry) return;
    Object.values(o.geometry.attributes).forEach(attribute);
    [o.geometry.index, o.instanceMatrix, o.instanceColor].forEach(attribute);
    for (const m of [o.material].flat())
      if (m && !materials.has(m)) {
        materials.add(m);
        Object.values(m).forEach(texture);
        Object.values(gl.properties.get(m).uniforms || {}).forEach((u) =>
          texture(u?.value),
        );
      }
  });
  const bytes = [...attributes].reduce((n, a) => n + a.array.byteLength, 0);
  const images = [...textures].reduce(
    (n, t) =>
      n + t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1),
    0,
  );
  const d = gl.domElement.dataset;
  const health = JSON.parse(d.commercialMapRenderHealth);
  return {
    tier: JSON.parse(d.commercialMapExecution).tier,
    path: health.path,
    ultra: d.ultraState,
    resolution: [gl.domElement.width, gl.domElement.height],
    dpr: gl.getPixelRatio(),
    ...gl.info.memory,
    materials: materials.size,
    programs: gl.info.programs.length,
    estimateMiB: +((bytes + images) / 1048576).toFixed(1),
    pose: [...camera.position.toArray(), ...controls.target.toArray()].map(
      (n) => +n.toFixed(4),
    ),
    losses: window.losses,
  };
}

// One camera pose per rendered frame. Count all passes recorded by the diagnostic
// build, including post-processing, before Three's next per-frame reset.
async function flight() {
  const { camera, controls, invalidate, gl, scene, internal } =
    window.reviewRoot();
  if (gl.info.autoReset)
    throw Error("Build with VITE_COMMERCIAL_MAP_DIAGNOSTICS=true");
  const old = {
    p: camera.position.clone(),
    t: controls.target.clone(),
    z: camera.zoom,
    f: camera.fov,
    view: camera.view,
  };
  const rows = [];
  const steps = 180;
  let i = -15;
  const stop = internal.subscribe(
    {
      current: () => {
        const u = Math.max(0, i) / steps;
        const r = 110 * Math.pow(0.145, u);
        const a = (u - 0.45) * 0.95;
        camera.position.set(
          1 + r * Math.sin(a),
          0.65 + r * 0.86,
          19 + r * Math.cos(a),
        );
        controls.target.set(1, 0.65, 19);
        camera.lookAt(controls.target);
        camera.updateMatrixWorld(true);
      },
    },
    -0.45,
    scene.__r3f.root,
  );
  camera.zoom = 1;
  camera.fov = 38;
  camera.view = null;
  camera.updateProjectionMatrix();
  const render = gl.render;
  try {
    await new Promise((done, fail) => {
      const timer = setTimeout(
        () => fail(Error("No screen submission")),
        45000,
      );
      gl.render = function (...args) {
        render.apply(this, args);
        if (gl.getRenderTarget()) return;
        if (i >= 0)
          rows.push([
            performance.now(),
            gl.info.render.calls,
            gl.info.render.triangles,
          ]);
        if (++i <= steps) invalidate();
        else {
          clearTimeout(timer);
          done();
        }
      };
      invalidate();
    });
  } finally {
    gl.render = render;
    stop();
    camera.position.copy(old.p);
    controls.target.copy(old.t);
    camera.zoom = old.z;
    camera.fov = old.f;
    camera.view = old.view;
    camera.updateProjectionMatrix();
    controls.update();
    invalidate();
  }
  const percentile = (values, p) =>
    values.sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
  const intervals = rows.slice(1).map((f, k) => f[0] - rows[k][0]);
  const windows = rows.slice(30).map((f, k) => 30000 / (f[0] - rows[k][0]));
  return {
    frames: intervals.length,
    fps: +((1000 * intervals.length) / (rows.at(-1)[0] - rows[0][0])).toFixed(
      1,
    ),
    min30: +Math.min(...windows).toFixed(1),
    p95: +percentile(intervals, 0.95).toFixed(2),
    calls: percentile(
      rows.map((f) => f[1]),
      0.5,
    ),
    triangles: percentile(
      rows.map((f) => f[2]),
      0.5,
    ),
  };
}

async function pavilion(page) {
  await page.evaluate(() => {
    window.original = new WeakRef(window.reviewRoot().gl.domElement);
  });
  const wait = async (inside) =>
    (
      await page.waitForFunction((inside) => {
        const s = window.reviewRoot(),
          canvas = s?.gl.domElement;
        if (
          canvas?.closest(".park-scene")?.dataset.ready === "true" &&
          canvas.dataset.commercialMapReady === "true" &&
          s.controls.enabled &&
          !!document.querySelector("[data-park-entrance]") !== inside &&
          !document.querySelector(".public-map-stage")
        )
          return Math.round(performance.now() - window.from);
      }, inside)
    ).jsonValue();
  const activate = (locator) =>
    locator.evaluate((el) => {
      window.from = performance.now();
      el.click();
    });
  await activate(page.locator('[data-park-entrance="pavilhao-8"]'));
  const entry = await wait(true);
  await page.waitForTimeout(500);
  await activate(
    page.getByRole("button", { name: "Voltar ao parque", exact: true }).first(),
  );
  const back = await wait(false);
  await page.waitForTimeout(400);
  const sameCanvas = await page.evaluate(
    () => window.original.deref() === window.reviewRoot().gl.domElement,
  );
  const after = await page.evaluate(inventory);
  assert(sameCanvas && !after.losses);
  return { entry, back, sameCanvas, after };
}

async function gastronomy(page) {
  const { entities } = synthetic("p").context;
  const points = ["B3", "B10", "B11", "C1", "B28"].map((id) => ({
    id,
    structure_id: entities.find((e) => e.publicIdentifier === id).id,
    position: [0, 0],
  }));
  // Mount the actual iframe in a local same-origin host, independent of the dashboard API.
  await page.route(base + "/host", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<div id="host" data-gastro-canvas-host style="width:960px;height:724px"></div>',
    }),
  );
  await page.goto(base + "/host");
  const result = await page.evaluate(
    (payload) =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error("Gastronomy frame timeout")),
          30000,
        );
        const frame = document.createElement("iframe"),
          channel = "gastronomia-park-preview-v1";
        frame.src = "/comissoes/gastronomia/maquete-3d";
        frame.style.cssText =
          "position:fixed;visibility:hidden;width:1px;height:1px";
        addEventListener("message", (e) => {
          if (
            e.origin !== location.origin ||
            e.source !== frame.contentWindow ||
            e.data?.channel !== channel
          )
            return;
          if (e.data.type === "ready")
            frame.contentWindow.postMessage(
              { channel, type: "scene", hostId: "host", payload },
              location.origin,
            );
          else if (e.data.type === "rendered") {
            clearTimeout(timeout);
            resolve({
              ...e.data.payload,
              ...frame.contentWindow.passes,
              ms: Math.round(performance.now() - start),
            });
          } else reject(Error(e.data.type));
        });
        const start = performance.now();
        document.body.append(frame);
      }),
    { entities, points },
  );
  if (process.env.GASTRO_SHOT)
    await page.locator("#host").screenshot({ path: process.env.GASTRO_SHOT });
  assert(
    result.modelCount > 0 &&
      result.triangles > 1000 &&
      result.positions.length === points.length,
  );
  // The camera is orthographic and north-up. The five test structures all
  // have rectangular footprints. Check the projected position against each
  // actual footprint instead of assuming a new ridge has its old centre.
  const [left, right, top, bottom] = result.camera
    .split(",")
    .slice(-4)
    .map(Number);
  for (const { id, structure_id } of points) {
    const { x, y } = result.positions.find((p) => p.id === id);
    const ring = entities.find((e) => e.id === structure_id).geometry
      .coordinates[0];
    const world = [left + x * (right - left), -top + y * (top - bottom)];
    for (const [i, n] of world.entries()) {
      const extent = ring.map((point) => point[i]);
      assert(n >= Math.min(...extent) && n <= Math.max(...extent), id);
    }
  }
  return result;
}

async function run(name) {
  const mobile = name.endsWith("-mobile"),
    slug = name.replace(/-mobile$/, "");
  const management = ["detail", "fluidity", "ultra"].includes(slug);
  const isPublic = !management && slug !== "gastronomy";
  const browser = await launch();
  let fixture;
  try {
    const ctx = isPublic
      ? await context(browser, mobile)
      : await browser.newContext({
          viewport: mobile
            ? { width: 390, height: 844 }
            : { width: 1440, height: 900 },
          isMobile: mobile,
          hasTouch: mobile,
          deviceScaleFactor: 1,
          serviceWorkers: "block",
        });
    if (management) {
      const tables = synthetic("g");
      tables.commercial_map_user_preferences = [
        {
          quality: slug === "fluidity" ? "fluidity" : "detail",
          appearance: "warm-natural",
          rain_enabled: true,
          night_enabled: true,
          hydrology_enabled: true,
        },
      ];
      fixture = await install(ctx, tables, { network: true });
    }
    if (!isPublic)
      await ctx.route("**/*", (r) =>
        new URL(r.request().url()).hostname === "127.0.0.1"
          ? r.continue()
          : r.abort(),
      );
    await ctx.addInitScript(observe);
    const page = await ctx.newPage(),
      errors = [];
    page.setDefaultTimeout(65000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error" && /shader|WebGL|THREE\./i.test(e.text()))
        errors.push(e.text().slice(0, 200));
    });
    const cdp = await ctx.newCDPSession(page);
    let bytes = 0;
    await cdp.send("Network.enable");
    cdp.on("Network.loadingFinished", (e) => {
      bytes += e.encodedDataLength;
    });
    const result = {
      name,
      browser: browser.version(),
      viewport: page.viewportSize(),
    };
    try {
      if (slug === "gastronomy") result.still = await gastronomy(page);
      else {
        const url = management
          ? base + "/mapa-comercial"
          : "https://mapafenasoja.com/" +
            (slug === "park"
              ? "parque-completo"
              : "areas/" + slug + "/synthetic-fixture");
        await page.goto(url, { waitUntil: "commit" });
        await page.waitForFunction(() => window.times?.interactive);
        result.open = { ...(await page.evaluate(opening)), bytes };
        console.log(name, result.open);
        if (scopedLinks) {
          const digest = (text) =>
            createHash("sha256").update(text).digest("hex");
          await page
            .getByRole("button", { name: "Lista", exact: true })
            .click();
          const items = page.locator(".public-map-list li button");
          await items.first().waitFor({ timeout: 6000 });
          const count = await items.count();
          assert.equal(count, synthetic("p").inventories[slug].lots.length);
          const list = digest(
            await page.locator(".public-map-list").innerText(),
          );
          await items.first().click();
          const detail = page.locator(".public-map-details");
          await detail.waitFor({ timeout: 6000 });
          result.scope = {
            count,
            list,
            detail: digest(await detail.innerText()),
          };
        }
        if (
          !scopedLinks &&
          !openingOnly &&
          (management || slug === "park" || slug === "exporural")
        ) {
          await page.waitForFunction(
            () =>
              window.reviewRoot()?.gl.domElement.dataset
                .commercialMapHydration === "complete",
          );
          if (slug === "ultra") await enter(page);
          await page.waitForTimeout(650);
          result.motion = await page.evaluate(flight);
          assert.equal(result.motion.frames, 180);
          assert(result.motion.calls > 0 && result.motion.triangles > 0);
          await page.waitForTimeout(480);
          result.scene = await page.evaluate(inventory);
          assert(!result.scene.losses);
          result.heapMiB = +(
            (await cdp.send("Runtime.getHeapUsage")).usedSize / 1048576
          ).toFixed(1);
          result.bytes = bytes;
          if (process.env.ARCHITECTURE_GC === "1") {
            // Repeat separately from the navigation series so explicit GC
            // cannot change the pavilion entry and return measurements.
            await cdp.send("HeapProfiler.collectGarbage");
            result.retainedMiB = +(
              (await cdp.send("Runtime.getHeapUsage")).usedSize / 1048576
            ).toFixed(1);
          }
          if (slug === "park") result.interior = await pavilion(page);
        }
      }
      assert.deepEqual(fixture?.mutations || [], []);
      assert.deepEqual(errors, []);
      return result;
    } catch (error) {
      console.error(
        name,
        errors,
        await page.evaluate(() => [
          window.times,
          document.body.innerText.slice(0, 280),
          window.reviewRoot?.()?.gl.domElement.dataset.commercialMapHydration,
        ]),
      );
      throw error;
    }
  } finally {
    await browser.close();
    fixture?.close();
  }
}

(async () => {
  const rows = [];
  if (scopedLinks && !cases.length) {
    // Match scripts/public-park/preview.cjs, which excludes pavilion 7.
    cases.push(
      ...Object.keys(synthetic("p").inventories).filter(
        (s) => s !== "pavilhao-7",
      ),
    );
  }
  for (const name of cases.length
    ? cases
    : [
        "detail",
        "park",
        "fluidity-mobile",
        "park-mobile",
        "ultra",
        "exporural",
        "pavilhao-13",
        "gastronomy",
      ]) {
    const row = await run(name);
    console.log(name, row.motion || row.still || "ready");
    rows.push(row);
    fs.writeFileSync(output, JSON.stringify(rows, null, 2) + "\n");
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
