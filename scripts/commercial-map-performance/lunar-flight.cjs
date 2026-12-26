const fs = require("node:fs");
const assert = require("node:assert/strict");
const park = require("../public-park/browser-common.cjs");
const { install } = require("../internal-ground/fixture.cjs");
const [port, inventory, out, mode = "desktop"] = process.argv.slice(2);
const mobile = mode === "mobile" || mode === "public-mobile",
  base = mode === "base",
  publicPark = mode === "public" || mode === "public-mobile";
assert(/^\d+$/.test(port));
async function run() {
  fs.mkdirSync(out, { recursive: true });
  if (publicPark) {
    assert(/^\d+$/.test(process.env.PARK_CANDIDATE_PORT));
    process.env.PARK_PREVIEW_PORT = port;
  }
  const browser = await park.launch();
  const context = publicPark
    ? await park.context(browser, mobile)
    : await browser.newContext({
        viewport: mobile
          ? { width: 390, height: 844 }
          : { width: 1366, height: 850 },
        hasTouch: mobile,
        isMobile: mobile,
        deviceScaleFactor: 1,
        serviceWorkers: "block",
      });
  const fixture = publicPark
    ? null
    : await install(context, JSON.parse(fs.readFileSync(inventory)), {
        network: true,
      });
  const report = {
    mode,
    version: browser.version(),
    shots: [],
    errors: [],
    requests: 0,
  };
  try {
    const page = await context.newPage();
    page.on("pageerror", (e) => report.errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && /WebGL|shader/.test(m.text()))
        report.errors.push(m.text().slice(0, 300));
    });
    page.on("request", (r) => {
      if (r.url().includes("lancamento.mp3")) report.requests++;
    });
    await page.addInitScript(() => {
      const roots = [];
      window.__THREE_DEVTOOLS__ = new EventTarget();
      window.__THREE_DEVTOOLS__.addEventListener("observe", (e) => {
        if (e.detail.isScene) roots.push(e.detail);
      });
      window.reviewRoot = () =>
        roots
          .map((s) => s.__r3f?.root?.getState())
          .find((r) => r?.controls && r.gl.domElement.isConnected);
      window.addEventListener(
        "pointerup",
        (event) => {
          if (event.target instanceof HTMLCanvasElement)
            window.beforeTap = reviewRoot().camera.position.toArray();
        },
        true,
      );
      const original = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (this.src.includes("lancamento.mp3")) window.motor = this;
        return original.call(this);
      };
    });
    await page.goto(
      publicPark
        ? "https://mapafenasoja.com/parque-completo"
        : "http://127.0.0.1:" + port + "/mapa-comercial",
      { waitUntil: "commit" },
    );
    await page.waitForFunction(
      () =>
        reviewRoot()?.gl.domElement.dataset.commercialMapHydration ===
          "complete" && !document.querySelector("[data-map-boot]"),
      null,
      { timeout: 75000 },
    );
    await page.waitForTimeout(1500);
    const pose = async () => {
      await page.evaluate(() => {
        const { camera, controls, invalidate, scene } = reviewRoot();
        const assembly = scene.getObjectByName("apollo-xiv-launch-assembly");
        const center = assembly.getWorldPosition(camera.position.clone());
        center.y += 1.9;
        controls.reset();
        controls.minDistance = 0.1;
        controls.maxPolarAngle = Math.PI / 2 + 0.55;
        camera.position.copy(center);
        camera.position.x += 9.3;
        camera.position.z += 3.1;
        camera.position.y += 1.2;
        controls.target.copy(center);
        camera.fov = 44;
        camera.zoom = 1;
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
        controls.update();
        invalidate();
      });
      await page.waitForTimeout(500);
      return page.evaluate(() => {
        const { camera, gl, scene } = reviewRoot();
        const p = scene
          .getObjectByName("alvo-lancamento-apollo-xiv")
          .getWorldPosition(camera.position.clone())
          .project(camera);
        const b = gl.domElement.getBoundingClientRect();
        return [
          b.left + ((p.x + 1) * b.width) / 2,
          b.top + ((1 - p.y) * b.height) / 2,
        ];
      });
    };
    const shot = async (name) => {
      const meta = await page.evaluate(() => {
        const { scene, gl, camera } = reviewRoot();
        const rocket = scene.getObjectByName("apollo-xiv-launch-assembly");
        const sound = window.motor;
        return {
          phase: document
            .querySelector("[data-lunar-launch-skip]")
            ?.closest("[data-phase]")?.dataset.phase,
          elapsed: sound?.currentTime,
          paused: sound?.paused,
          muted: sound?.muted,
          count: document.querySelector("[data-lunar-count]")?.textContent,
          beforeTap: window.beforeTap,
          altitude: rocket.position.y,
          active: rocket.visible,
          camera: camera.position.toArray(),
          calls: gl.info.render.calls,
          programs: gl.info.programs.length,
          health: JSON.parse(gl.domElement.dataset.commercialMapRenderHealth)
            .status,
        };
      });
      console.log(name, meta);
      report.shots.push({ name, ...meta });
      assert.equal(meta.health, "ready");
      await page.screenshot({ path: out + "/" + name + ".jpg", quality: 92 });
      return meta;
    };
    const start = async ([x, y]) => {
      if (mobile) {
        await page.touchscreen.tap(x, y);
        await page.touchscreen.tap(x, y);
      } else await page.mouse.dblclick(x, y, { delay: 38 });
      await page.waitForSelector("[data-lunar-launch-skip]:visible", {
        timeout: 3500,
      });
    };
    const p = await pose();
    await shot("monumento");
    assert.equal(report.requests, 0);
    await start(p);
    if (!base) {
      await page.waitForFunction(() => window.motor?.currentTime > 1.25, null, {
        timeout: 4000,
      });
      const counted = await shot("contagem");
      assert.equal(counted.count, "4");
      assert.equal(counted.altitude, 0);
      assert(!counted.paused);
    }
    for (const [name, t] of [
      ["ignicao", 0.97],
      ["decolagem", 1.82],
      ["ascensao", 2.62],
      ["orbita", 4.35],
    ]) {
      if (base)
        await page.waitForTimeout(
          name === "ignicao"
            ? 970
            : name === "decolagem"
              ? 770
              : name === "ascensao"
                ? 715
                : 1650,
        );
      else
        await page.waitForFunction(
          (t) => window.motor.currentTime >= t,
          t + 3.82,
          { timeout: 6600 },
        );
      const a = await shot(name);
      assert(a.active);
      if (name === "decolagem") assert(a.altitude > 0);
    }
    await page.waitForSelector("[data-lunar-launch-return]", {
      timeout: 18000,
    });
    const end = await shot("fim");
    if (!base) assert(end.paused);
    await page.locator("[data-lunar-launch-return]").click();
    await page.waitForTimeout(1600);
    const returned = await shot("retorno");
    assert(returned.active && returned.altitude === 0);
    if (!base) {
      assert(
        returned.camera.every(
          (v, i) => Math.abs(v - returned.beforeTap[i]) < 0.08,
        ),
      );
      await start(await pose());
      await page.waitForTimeout(600);
      await page.locator("[data-lunar-sound]").click();
      const mute = await shot("mudo");
      assert(mute.muted);
      await page.locator("[data-lunar-sound]").click();
      const sound = await shot("som");
      assert(!sound.muted);
      if (mobile) await page.locator("[data-lunar-launch-skip]").tap();
      else await page.keyboard.press("Escape");
      await page.waitForTimeout(550);
      const skipped = await shot("pular");
      assert(skipped.active && skipped.altitude === 0 && skipped.paused);
      assert(
        skipped.camera.every(
          (v, i) => Math.abs(v - skipped.beforeTap[i]) < 0.08,
        ),
      );
    }
    assert(!report.errors.length && !fixture?.mutations.length);
    report.status = "ok";
  } finally {
    fs.writeFileSync(out + "/report.json", JSON.stringify(report, null, 2));
    fixture?.close();
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
