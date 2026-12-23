import { readFile, writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { install } = require("../internal-ground/fixture.cjs");
const { PNG } = require("pngjs");
const referencePort = Number(process.env.INFRA_REFERENCE_PORT || 0);
const reference = process.env.INFRA_REFERENCE_COMMIT;
if (process.env.INFRA_REFERENCE_PORT != null) {
  assert(
    Number.isInteger(referencePort) &&
      referencePort >= 1024 &&
      referencePort < 65536,
  );
  assert.notEqual(referencePort, Number(new URL(origin).port));
  assert.match(reference ?? "", /^[0-9a-f]{40}$/);
}
const path =
  process.env.INFRA_NAV_INVENTORY || process.env.T + "/inventory.json";
const app = await start(path),
  data = JSON.parse(await readFile(path, "utf8"));
data.map_entities.push(
  ...(await app.db`select * from map_entities where classification='FOOD_POINT'`),
);
data.commercial_lots.push(
  ...(await app.db`select * from commercial_lots where commercial_unit='FOOD_POINT'`),
);
for (const k of ["map_entities", "commercial_lots"])
  data[k].sort((a, b) => (a.id < b.id ? -1 : 1));
for (const l of data.commercial_lots) l.status = "AVAILABLE";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--force-color-profile=srgb", "--disable-accelerated-2d-canvas"],
});
const root = origin + "/comissoes/infraestrutura/mapa-da-infraestrutura";
const views = [
  ["geral", [0, 0, -13], [2, 123, 108]],
  ["pavilhoes", [-9, 0.8, 12], [9, 8.8, 31]],
  ["rural", [32, 0.1, -24], [50, 25, -3]],
  ["gastronomia", [10, 0.3, -1], [16, 6, 6]],
  [
    "interior",
    [-19.05818181818182, 0.10697852319133176, 15.370909168072291],
    [-19.44763636363636, 13.291774796450122, 15.370909168072291],
  ],
];
const errors = [];
const viewport = { width: 1366, height: 768 },
  results = {};
async function capture(variant) {
  const server =
    variant === "anterior" ? "http://127.0.0.1:" + referencePort : origin;
  const demo =
    variant === "infra"
      ? await browserSession(browser, app.db, 1, viewport)
      : null;
  const ctx =
    demo?.ctx ??
    (await browser.newContext({
      viewport,
      serviceWorkers: "block",
      reducedMotion: "reduce",
      timezoneId: "America/Sao_Paulo",
      locale: "pt-BR",
    }));
  if (!demo) {
    await ctx.route("**/*", (route) =>
      new URL(route.request().url()).origin === server
        ? route.continue()
        : route.abort(),
    );
    await install(ctx, data);
  }
  const page = demo?.page ?? (await ctx.newPage());
  results.environment = {
    browser: browser.version(),
    viewport,
    reference: "2026.4",
    resolution: "1366×768",
    appearance: "warm-natural",
    time: "opening",
    canvas2d: "software",
    color: "srgb",
    commercial: "neutral",
    data: "synthetic",
  };
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(12000);
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent =
        ".if-park-stage,.commercial-map-stage{position:fixed!important;inset:0!important;width:1366px!important;height:768px!important;max-width:none!important;max-height:none!important}.commercial-map-stage .commercial-map-canvas,.if-park-stage .commercial-map-canvas{width:1366px!important;height:768px!important;position:absolute!important;inset:0!important}";
      document.head.append(style);
    });
    const dev = (window.__THREE_DEVTOOLS__ = new EventTarget()),
      scenes = [];
    dev.addEventListener("observe", (e) => {
      if (e.detail.isScene) scenes.push(new WeakRef(e.detail));
    });
    window.root = () =>
      scenes
        .map((x) => x.deref()?.__r3f?.root?.getState())
        .find((s) => s?.controls && s.gl.domElement.isConnected);
    localStorage.setItem("commercial-map:appearance", "warm-natural");
  });
  page.on("pageerror", (e) => errors.push(variant + ": " + e.message));
  try {
    await page.goto(demo ? root : server + "/mapa-comercial", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForFunction(
      () =>
        window.root() &&
        document.querySelector("canvas[data-commercial-map-ready=true]") &&
        !document.querySelector("[data-map-boot]"),
      null,
      { timeout: 95000 },
    );
    if (demo) {
      await page.getByRole("button", { name: "Camadas", exact: true }).click();
      await page.getByRole("button", { name: "Somente base" }).click();
    }
    await page.addStyleTag({
      content:
        ".commercial-map-stage .commercial-map-canvas,.if-park-stage .commercial-map-canvas{width:1366px!important;height:768px!important;position:absolute!important;inset:0!important}",
    });
    await page.waitForFunction(
      () => {
        const s = window.root();
        if (!s) return false;
        const floor = s.scene.getObjectByName("commercial-map-ground-plane");
        return (
          floor &&
          s.gl.properties.get(floor.material).uniforms?.parkGroundMapsReady
            ?.value?.z === 1
        );
      },
      null,
      { timeout: 25000 },
    );
    await page.waitForTimeout(3600);
    const shots = {};
    for (const [name, target, position] of views) {
      if (name === "interior") {
        if (demo) {
          await page.getByRole("button", { name: "Buscar no parque" }).click();
          await page.locator(".if-park-sheet input[type=search]").fill("B1");
          await page.locator(".if-park-sheet .if-row").first().click();
          await page
            .getByRole("button", { name: "Entrar na estrutura" })
            .click();
        } else {
          const input = page
            .locator("[data-commercial-map-search]:visible")
            .first();
          if (!(await input.isVisible()))
            await page
              .locator("[data-commercial-map-shell-search-trigger]:visible")
              .first()
              .click();
          await input.fill("B1");
          await input.press("Enter");
          await page
            .getByRole("listbox")
            .getByRole("option", { name: /, B1\./i })
            .first()
            .click();
          await page.waitForTimeout(1200);
          const details = page.getByRole("button", {
            name: /Expandir detalhes da estrutura/i,
          });
          if (await details.isVisible()) await details.click();
          await page
            .locator("[data-commercial-map-interior-trigger]:visible")
            .first()
            .click();
        }
        await page.waitForTimeout(2200);
      }
      // The Gestão view contains a sales overlay. Store it too, before switching off
      // sales badges on the source scene. No pixels of either capture are edited.
      const shot = await page.evaluate(
        async ({ target, position, variant }) => {
          const { camera, controls, gl, invalidate, clock, scene } =
            window.root();
          const fix = () => {
            controls.update();
            camera.position.fromArray(position);
            camera.up.set(0, 1, 0);
            controls.target.fromArray(target);
            camera.zoom = 1;
            camera.fov = 38;
            camera.near = 0.1;
            camera.far = 1400;
            camera.clearViewOffset();
            camera.updateProjectionMatrix();
            controls.update();
          };
          fix();
          invalidate();
          await new Promise((r) => setTimeout(r, 1000));
          fix();
          invalidate();
          return await new Promise((resolve, reject) => {
            const original = gl.render;
            const timeout = setTimeout(() => {
              gl.render = original;
              reject(new Error("No presentation"));
            }, 15000);
            let queued = false,
              raw;
            const removed = [];
            const restore = () => {
              for (const obj of removed) obj.visible = true;
            };
            const overlayNames = [
              "pavilion-sales-progress-markers",
              "gastronomy-structure-markers",
            ];
            const prev = clock.elapsedTime,
              getDelta = clock.getDelta;
            clock.elapsedTime = 30;
            clock.getDelta = () => 0;
            gl.render = function (...args) {
              // Force one identical projection only in this controlled capture.
              // Orbit's distance-dependent clipping otherwise differs by host width.
              if (args[1] === camera) {
                for (const obj of removed) obj.visible = false;
                camera.position.fromArray(position);
                camera.up.set(0, 1, 0);
                controls.target.fromArray(target);
                camera.lookAt(controls.target);
                camera.updateMatrixWorld(true);
                camera.near = 0.1;
                camera.far = 1400;
                camera.updateProjectionMatrix();
                gl.shadowMap.needsUpdate = true;
              }
              original.apply(this, args);
              if (!gl.getRenderTarget() && !queued) {
                queued = true;
                queueMicrotask(() => {
                  const url = gl.domElement.toDataURL("image/png");
                  if (!raw && variant !== "infra") {
                    raw = url;
                    for (const key of overlayNames) {
                      const obj = scene.getObjectByName(key);
                      if (obj?.visible) {
                        removed.push(obj);
                        obj.visible = false;
                      }
                    }
                    if (removed.length) {
                      queued = false;
                      invalidate();
                      return;
                    }
                  }
                  clearTimeout(timeout);
                  gl.render = original;
                  clock.elapsedTime = prev;
                  clock.getDelta = getDelta;
                  restore();
                  resolve({
                    url,
                    raw,
                    metrics: {
                      disabled: removed.map((o) => o.name),
                      position: camera.position.toArray(),
                      target: controls.target.toArray(),
                      view: camera.view?.enabled ? camera.view : null,
                      rotation: camera.quaternion.toArray(),
                      near: camera.near,
                      far: camera.far,
                      projection: camera.projectionMatrix.toArray(),
                      fov: camera.fov,
                      dpr: gl.getPixelRatio(),
                      width: gl.domElement.width,
                      height: gl.domElement.height,
                      draw: gl.info.render.calls,
                      triangles: gl.info.render.triangles,
                      geometry: gl.info.memory.geometries,
                      textures: gl.info.memory.textures,
                    },
                  });
                });
              }
            };
            invalidate();
          });
        },
        { variant, target, position },
      );
      if (shot.raw)
        await writeFile(
          folder + "/" + name + "-" + variant + "-com-indicadores.png",
          Buffer.from(shot.raw.split(",")[1], "base64"),
        );
      const bytes = Buffer.from(shot.url.split(",")[1], "base64");
      assert(bytes.length > 30000, "Empty framebuffer");
      await writeFile(folder + "/" + name + "-" + variant + ".png", bytes);
      console.log(
        variant,
        name,
        bytes.length,
        shot.metrics.width,
        shot.metrics.height,
        shot.metrics.triangles,
      );
      shots[name] = shot.metrics;
    }
    if (demo) assert.deepEqual(demo.unexpected, []);
    return shots;
  } catch (e) {
    console.log(variant, (await page.locator("body").innerText()).slice(-410));
    await page.screenshot({ path: folder + "/erro-paridade.png" });
    throw e;
  } finally {
    await ctx.close();
  }
}
async function compare(name, left, right, filename) {
  const [a, b] = await Promise.all(
    [left, right].map(async (v) =>
      PNG.sync.read(await readFile(folder + "/" + name + "-" + v + ".png")),
    ),
  );
  assert.equal(a.width, b.width);
  assert.equal(a.height, b.height);
  const diff = new PNG({ width: a.width, height: a.height });
  let unequal = 0,
    total = 0,
    high = 0;
  for (let k = 0; k < a.data.length; k += 4) {
    let max = 0;
    for (let c = 0; c < 3; c++) {
      const val = Math.abs(a.data[k + c] - b.data[k + c]);
      total += val;
      max = Math.max(val, max);
      diff.data[k + c] = Math.min(255, val * 5);
    }
    diff.data[k + 3] = 255;
    if (max > 0) unequal++;
    if (max > 10) high++;
  }
  await writeFile(
    folder + "/" + name + "-" + filename + ".png",
    PNG.sync.write(diff),
  );
  return {
    pixels: a.width * a.height,
    unequal,
    high,
    mae: total / (a.width * a.height * 3),
  };
}
try {
  if (referencePort) {
    results.referenceCommit = reference;
    results.anterior = await capture("anterior");
  }
  for (const variant of ["gestao", "infra"])
    results[variant] = await capture(variant);
  await app.snapshot();
  for (const [name] of views) {
    results[name] = await compare(name, "gestao", "infra", "diferenca");
    if (referencePort) {
      results[name].base = await compare(
        name,
        "anterior",
        "gestao",
        "diferenca-base",
      );
      results[name].indicators = await compare(
        name,
        "anterior-com-indicadores",
        "gestao-com-indicadores",
        "diferenca-indicadores",
      );
    }
    console.log(name, results[name]);
  }
  assert.deepEqual(errors, []);
  for (const [name] of views) {
    assert.equal(results[name].unequal, 0, name);
    if (referencePort) {
      assert.equal(results[name].base.unequal, 0, name + " · base anterior");
      assert.equal(
        results[name].indicators.unequal,
        0,
        name + " · indicadores comerciais",
      );
    }
  }
} finally {
  await writeFile(folder + "/paridade.json", JSON.stringify(results, null, 2));
  await browser.close();
  await app.close();
}
