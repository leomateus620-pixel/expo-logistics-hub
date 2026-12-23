import assert from "node:assert/strict";
import { park, uuid } from "./local-db.mjs";

export async function install({ page }, app, paired = true) {
  const profile = ["infra", uuid(1), uuid(102), park, app.c, "Montagem"].join(
    ":",
  );
  const countContexts = !paired && process.env.INFRA_PERF_CONTROL === "1";
  await page.addInitScript(
    ({ profile, paired, countContexts }) => {
      if (location.hostname !== "127.0.0.1") return;
      if (paired) {
        // Same viewport and no operational markers, as in parity.mjs. Leave
        // adaptive quality, lighting, renderer and scene preparation untouched.
        localStorage.setItem(profile, "[]");
        document.addEventListener("DOMContentLoaded", () => {
          const style = document.createElement("style");
          style.textContent =
            ".if-park-stage,.commercial-map-stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important}.commercial-map-stage .commercial-map-canvas,.if-park-stage .commercial-map-canvas{width:100vw!important;height:100vh!important;position:absolute!important;inset:0!important}";
          document.head.append(style);
        });
      }
      const scenes = [];
      const events = (window.__THREE_DEVTOOLS__ = new EventTarget());
      events.addEventListener("observe", (event) => {
        if (event.detail.isScene) scenes.push(new WeakRef(event.detail));
      });
      const roots = () =>
        scenes
          .map((ref) => ref.deref()?.__r3f?.root?.getState())
          .filter(
            (state) => state?.controls && state.gl.domElement.isConnected,
          );
      window.parkRoot = () => roots()[0];
      const ids = new WeakMap();
      const renderers = [];
      window.retainedRenderers = () =>
        renderers.reduce((count, ref) => count + Number(!!ref.deref()), 0);
      if (countContexts) {
        // Never keep a canvas, renderer or WebGL context alive for the probe.
        window.parkResources = () => {
          let connected = 0,
            contexts = 0,
            lost = 0;
          for (const item of renderers) {
            const gl = item.deref();
            if (!gl) continue;
            if (gl.domElement.isConnected) connected++;
            const context = gl.getContext();
            if (!context) continue;
            contexts++;
            if (context.isContextLost()) lost++;
          }
          return {
            connected,
            contexts,
            lost,
            available: contexts - lost,
            scenes: new Set(roots().map((r) => r.scene)).size,
          };
        };
      }
      let serial = 0;
      const identify = (x) => {
        if (!ids.has(x)) ids.set(x, ++serial);
        return ids.get(x);
      };
      window.parkState = () => {
        const s = window.parkRoot();
        if (!s) return null;
        const { gl, scene, camera, controls } = s,
          canvas = gl.domElement;
        if (!ids.has(gl)) renderers.push(new WeakRef(gl));
        return {
          active: new Set(roots().map((r) => r.scene)).size,
          live: scenes.filter((x) => x.deref()?.__r3f?.root).length,
          ids: [gl, gl.getContext(), scene, canvas].map(identify),
          camera: [
            ...camera.position.toArray(),
            ...controls.target.toArray(),
            camera.fov,
            camera.zoom,
          ],
          size: [canvas.width, canvas.height],
          dpr: gl.getPixelRatio(),
          geometries: gl.info.memory.geometries,
          textures: gl.info.memory.textures,
          quality: JSON.parse(canvas.dataset.commercialMapQuality || "null"),
          health: JSON.parse(
            canvas.dataset.commercialMapRenderHealth || "null",
          ),
          ready:
            canvas.dataset.commercialMapReady === "true" &&
            !document.querySelector("[data-map-boot]") &&
            !!controls.enabled,
        };
      };
      window.lost = 0;
      window.restored = 0;
      document.addEventListener("webglcontextlost", () => window.lost++, true);
      document.addEventListener(
        "webglcontextrestored",
        () => window.restored++,
        true,
      );
    },
    { profile, paired, countContexts },
  );
}
export async function ready({ page }, row = {}) {
  const mark = await page.waitForFunction(
    () => {
      const s = window.parkRoot();
      if (document.querySelector(".if-support")) return "limited";
      if (
        !s?.controls.enabled ||
        s.gl.domElement.dataset.commercialMapReady !== "true" ||
        document.querySelector("[data-map-boot]")
      )
        return false;
      return new Promise((done) =>
        requestAnimationFrame(() => done(performance.now())),
      );
    },
    null,
    { timeout: 65000 },
  );
  const value = await mark.jsonValue();
  assert.notEqual(value, "limited", "3D unavailable, limited mode");
  row.ready = Math.round(value);
  row.initial = await page.evaluate(() => window.parkState());
  assert.equal(row.initial.active, 1);
  assert(row.initial.health?.presentedFrames > 0);
  return row.initial;
}

async function touch({ page }, p, scenario) {
  const search = page.locator("[data-commercial-map-search]:visible").first();
  const direct = scenario === "gestao" && (await search.isVisible());
  const action =
    scenario === "layers"
      ? page.locator(".if-layers-btn")
      : scenario === "infra"
        ? page.locator(".if-find")
        : direct
          ? search
          : page
              .locator("[data-commercial-map-shell-search-trigger]:visible")
              .first();
  await page.evaluate(
    ({ direct, scenario }) => {
      window.feedback = null;
      window.addEventListener(
        "pointerdown",
        (e) => {
          const check = () => {
            const search =
              scenario === "layers"
                ? document.querySelector(".if-park-sheet .if-view-modes button")
                : scenario === "infra"
                  ? document.querySelector(".if-park-sheet input[type=search]")
                  : Array.from(
                      document.querySelectorAll("[data-commercial-map-search]"),
                    ).find((x) => x.getClientRects().length);
            if (
              search?.getClientRects().length &&
              (!direct || search === document.activeElement)
            )
              requestAnimationFrame(
                () =>
                  (window.feedback = Math.round(
                    performance.now() - e.timeStamp,
                  )),
              );
            else if (performance.now() - e.timeStamp < 4000)
              requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        },
        { once: true, capture: true },
      );
    },
    { direct, scenario },
  );
  if (p.device) await action.tap({ timeout: 4000 });
  else await action.click({ timeout: 4000 });
  await page.waitForFunction(() => window.feedback !== null, null, {
    timeout: 5000,
  });
  return await page.evaluate(() => window.feedback);
}
export async function motion(user, p, scenario, row) {
  const { page, cdp } = user;
  const floorReady = page.waitForFunction(
    () => {
      const s = window.parkRoot();
      const floor = s?.scene.getObjectByName("commercial-map-ground-plane");
      if (
        floor &&
        s.gl.properties.get(floor.material).uniforms?.parkGroundMapsReady?.value
          ?.z === 1
      )
        return performance.now();
      return false;
    },
    null,
    { timeout: 25000 },
  );
  // Select the same neutral electrical grid used by the visual parity test.
  // Track this first interaction separately from search after the camera arc.
  const selectBase = async () => {
    if (scenario !== "infra") return;
    row.layersTouch = await touch(user, p, "layers");
    await page
      .getByRole("button", { name: "Somente base", exact: true })
      .click();
    await page.locator('.if-park[data-profile="Somente base"]').waitFor();
  };
  const [floor] = await Promise.all([floorReady, selectBase()]);
  row.floor = Math.round(await floor.jsonValue());
  await page.waitForTimeout(650);
  // Rotate the camera by the same arc on both routes. Count only renderer
  // submissions to screen, accumulating intermediate Three.js passes as well.
  Object.assign(
    row,
    await page.evaluate(async () => {
      const { gl, camera, controls, invalidate } = window.parkRoot();
      const frames = [];
      const saved = gl.render;
      let calls = 0,
        triangles = 0;
      const pose = (angle) => {
        camera.position.set(
          2 + Math.sin(angle) * 121,
          123,
          Math.cos(angle) * 121 - 13,
        );
        camera.up.set(0, 1, 0);
        controls.target.set(0, 0, -13);
        camera.zoom = 1;
        camera.fov = 38;
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
        controls.update();
        invalidate();
      };
      pose(0);
      await new Promise((r) => setTimeout(r, 450));
      const startPose = window.parkState();
      gl.render = function (...args) {
        const before = gl.info.autoReset ? null : { ...gl.info.render };
        saved.apply(this, args);
        calls += gl.info.render.calls - (before?.calls ?? 0);
        triangles += gl.info.render.triangles - (before?.triangles ?? 0);
        if (!gl.getRenderTarget()) {
          frames.push({ at: performance.now(), calls, triangles });
          calls = triangles = 0;
        }
      };
      try {
        const start = performance.now();
        await new Promise((done) => {
          const frame = () => {
            const u = Math.min(1, (performance.now() - start) / 1800);
            pose(0.24 * u);
            if (u < 1) requestAnimationFrame(frame);
            else requestAnimationFrame(done);
          };
          frame();
        });
      } finally {
        gl.render = saved;
      }
      const endPose = window.parkState();
      const percentile = (list, p) =>
        list.sort((a, b) => a - b)[Math.ceil(p * list.length) - 1];
      const gaps = frames.slice(1).map((x, i) => x.at - frames[i].at);
      const count = frames.length;
      return {
        startPose,
        endPose,
        frames: count,
        intervalMs: Math.round(frames.at(-1)?.at - frames[0]?.at),
        fps:
          count > 1
            ? Number(
                (
                  (1000 * (count - 1)) /
                  (frames.at(-1).at - frames[0].at)
                ).toFixed(1),
              )
            : null,
        p95: Number(percentile(gaps, 0.95)?.toFixed(1)),
        maxGap: Math.round(Math.max(...gaps)),
        calls: percentile(
          frames.map((f) => f.calls),
          0.5,
        ),
        triangles: percentile(
          frames.map((f) => f.triangles),
          0.5,
        ),
        dpr: endPose.dpr,
        textures: endPose.textures,
        geometries: endPose.geometries,
        losses: window.lost,
      };
    }),
  );
  assert(
    row.frames > 1 && row.calls > 0 && row.triangles > 0,
    "No screen submissions in camera arc",
  );
  assert.equal(row.losses, 0);
  assert.deepEqual(row.initial.ids, row.startPose.ids);
  assert.deepEqual(row.startPose.ids, row.endPose.ids);
  assert(
    Math.abs(row.endPose.camera[0] - row.startPose.camera[0]) > 5,
    "Camera did not move",
  );
  if (cdp)
    row.heapMB = Number(
      ((await cdp.send("Runtime.getHeapUsage")).usedSize / 1048576).toFixed(1),
    );
  row.touch = await touch(user, p, scenario);
}
