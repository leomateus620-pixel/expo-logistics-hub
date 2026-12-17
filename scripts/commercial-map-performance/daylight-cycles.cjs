// Use on the synthetic production preview only, after the independent timings.
// Walk, toggle vegetation and open a real module on each pass through the clock.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { setup, snapshot, layers, pose, enter } = require("./ultra-views.cjs");
const {
  inspectPavilion,
  ready,
  lot,
  rings,
} = require("./ultra-functional.cjs");

async function sample(page) {
  const s = await snapshot(page);
  assert.equal(s.health.status, "ready");
  assert.equal(s.health.contextLosses, 0);
  const { programs, textures, geometries, frame, inventory, dpr } = s;
  const data = await page.evaluate(() => {
    const { scene, gl } = window.reviewRoot();
    const light = scene.getObjectByName("CommercialMapAuthoritativeSunLight");
    let trees = 0;
    scene.traverseVisible((o) => {
      if (o.material?.name === "district-canopy" && o.isInstancedMesh)
        trees += o.count;
    });
    return {
      trees,
      shadowSize: light.shadow.mapSize.x,
      shadowWindow: light.shadow.camera.view?.enabled || false,
      canvases: document.querySelectorAll("canvas[data-engine]").length,
      heap: performance.memory?.usedJSHeapSize,
      mounted: gl.domElement.isConnected,
    };
  });
  assert(data.mounted && data.canvases === 1);
  return { programs, textures, geometries, frame, inventory, dpr, ...data };
}

async function clock(page, expected) {
  const control = page.locator(
    '[data-commercial-map-control="light-clock"]:visible',
  );
  await control.click();
  assert.equal(await control.getAttribute("data-light"), expected);
  await page.waitForFunction(
    (name) => {
      const sky = window
        .reviewRoot()
        .scene.getObjectByName("CommercialMapPhysicalSunriseSky")
        .material.uniforms;
      const twilight = name === "dawn" || name === "dusk";
      return (
        sky.nightBlend.value === Number(name === "night") &&
        (name === "night" ||
          (sky.twilight.value.x === Number(twilight) &&
            (!twilight || sky.twilight.value.y === Number(name === "dusk"))))
      );
    },
    expected,
    { timeout: 15000 },
  );
  await page.waitForTimeout(250);
}

async function walk(page, dir) {
  const capture = async (name) => {
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(dir, name + ".png") });
    const pose = await snapshot(page);
    return {
      position: pose.position,
      dimensions: pose.buffer,
      health: pose.health.status,
    };
  };
  const start = page.getByRole("button", { name: "Modo Visita", exact: true });
  await start.click();
  await page.waitForFunction(
    () =>
      document.querySelector("[data-visit-hud]")?.dataset.visitPhase ===
      "active",
    null,
    { timeout: 60000 },
  );
  const first = await capture("primeira-pessoa");
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(2200);
  await page.keyboard.up("KeyW");
  const step = await capture("caminhada");
  assert(
    Math.hypot(...first.position.map((p, i) => p - step.position[i])) > 0.02,
  );
  await page.getByRole("button", { name: "3ª pessoa", exact: true }).click();
  const third = await capture("terceira-pessoa");
  await page
    .getByRole("button", { name: "Sair do Modo Visita", exact: true })
    .click();
  await page.waitForFunction(() => !document.querySelector("[data-visit-hud]"));
  await ready(page);
  return { first, step, third };
}

async function trees(page) {
  const panel = await layers(page);
  const visible = panel.getByRole("switch", {
    name: "Árvores e rede elétrica",
  });
  assert.equal(await visible.getAttribute("aria-checked"), "true");
  const changes = [];
  for (const target of [false, true]) {
    await visible.click();
    assert.equal(await visible.getAttribute("aria-checked"), String(target));
    await page.waitForTimeout(1050);
    changes.push(await sample(page));
  }
  await panel.getByRole("button", { name: "Fechar painel" }).click();
  assert.equal(changes[0].trees, 0);
  assert(changes[1].trees > 0);
  return changes;
}

async function filters(page, dir) {
  const dock = page.locator("[data-commercial-map-dock-toggle]");
  if ((await dock.getAttribute("aria-expanded")) === "false")
    await dock.click();
  const segments = page.getByRole("group", {
    name: "Filtrar mapa por segmento",
  });
  const available = page
    .locator(".commercial-context-statuses:visible")
    .getByRole("button", { name: /^Disponível:/i });
  const entries = segments.locator("button:enabled");
  await entries.first().waitFor();
  const n = await entries.count();
  assert(n > 0);
  const total = await available.getAttribute("aria-label");
  // Capture the figures displayed for the current scope before selecting
  // a status. The area breakdown is inside a collapsed details element.
  const readLegend = () =>
    page.locator(".commercial-context-legend:visible").evaluate((section) => ({
      total: section.querySelector(".commercial-context-summary strong")
        .textContent,
      statuses: Array.from(
        section.querySelectorAll(".commercial-context-statuses button"),
        (control) => control.getAttribute("aria-label"),
      ),
      areas: Array.from(
        section.querySelectorAll(
          ".commercial-context-primary-area dt, .commercial-context-areas dt",
        ),
        (dt) => [dt.textContent, dt.nextElementSibling.textContent],
      ),
    }));
  const park = await readLegend();
  const observations = [];
  for (let i = 0; i < n; i++) {
    const entry = entries.nth(i);
    const label = await entry.locator("strong").innerText();
    await entry.click();
    await segments.locator('button[aria-pressed="true"]').waitFor();
    assert.equal(await entry.getAttribute("aria-pressed"), "true");
    const count = await available.getAttribute("aria-label");
    const legend = await readLegend();
    await available.click();
    await page.locator(".commercial-map-dock__filter-note").waitFor();
    assert.equal(await available.getAttribute("aria-pressed"), "true");
    await page.waitForTimeout(1100);
    const target = await page.evaluate(() =>
      window.reviewRoot().controls.target.toArray(),
    );
    observations.push({ label, count, target, legend });
    await page.screenshot({ path: path.join(dir, "segmento-" + i + ".png") });
    await page
      .getByRole("button", { name: "Limpar filtro de situação comercial" })
      .click();
    await page
      .locator(".commercial-map-dock__filter-note")
      .waitFor({ state: "hidden" });
    assert.equal(await available.getAttribute("aria-pressed"), "false");
    await page.getByRole("button", { name: "Limpar segmento" }).click();
    await segments
      .locator('button[aria-pressed="true"]')
      .waitFor({ state: "hidden" });
    assert.equal(await available.getAttribute("aria-label"), total);
  }
  assert(observations.some(({ count }) => count !== total));
  assert.deepEqual(await readLegend(), park);
  return { total, park, observations };
}

// Project the same real fixture polygon at street, block and park distances.
// The actual DOM hit test, panel, price and close button are exercised by lot().
async function heights(page, tables, dir, touch) {
  const { points } = rings(tables).find(({ code }) => code === "Q-D-01");
  const [x, z] = [0, 1].map(
    (axis) => points.reduce((sum, v) => sum + v[axis], 0) / points.length,
  );
  const visits = [];
  for (const [dx, y, dz] of [
    [0, 0.39, 1.31],
    [1.2, 2.9, 2.7],
    [3.5, 10, 4.8],
    [7, 36, 10],
  ]) {
    const output = path.join(dir, "altura-" + y);
    fs.mkdirSync(output, { recursive: true });
    const position = [x + dx, y, z + dz];
    await pose(page, ["quadra-d", position, [x, 0.16, z]]);
    const state = await snapshot(page);
    assert(Math.hypot(...state.position.map((v, i) => v - position[i])) < 1e-4);
    // Hold only until the input is delivered. A persistent test subscription
    // would fight the real transition to the detail sheet on a narrow screen.
    await page.evaluate(() => {
      const { gl } = window.reviewRoot();
      gl.domElement.addEventListener(
        "pointerup",
        () => {
          window.releasePose();
          delete window.releasePose;
        },
        { once: true },
      );
    });
    const visit = await lot(page, tables, output, touch);
    visits.push({ position, ...visit });
    await ready(page);
  }
  assert.equal(new Set(visits.map((s) => s.title)).size, 1);
  return visits;
}

// Cast into only the two architectural owners. Production raycasting is
// disabled on these surfaces, so use the Three prototype on this test page.
async function approaches(page) {
  const { shots } = require("./daylight-review.cjs");
  const rows = [];
  for (const id of ["B3", "B4", "B5"]) {
    await pose(
      page,
      shots.find(([name]) => name === "C-frente-" + id.toLowerCase()),
    );
    const data = await page.evaluate((id) => {
      const { scene, raycaster, camera } = window.reviewRoot();
      const hall = scene.getObjectByName("architecture-2026:" + id);
      const platform = hall.getObjectByName("pavilion-finish:platform");
      const steel = hall.getObjectByName("pavilion-finish:metal");
      const sidewalk = scene.getObjectByName("park-access-sidewalks");
      if (!platform?.isInstancedMesh || !sidewalk)
        throw Error("Missing courtyard at " + id);
      // Select the full-width nose by its width, independently of post count.
      const slabs = Array.from({ length: platform.count }, (_, index) => {
        const m = platform.matrix.clone();
        platform.getMatrixAt(index, m);
        const e = m.elements;
        return {
          w: e[0],
          d: e[10],
          top: e[13] + e[5] / 2,
          end: e[14] + e[10] / 2,
        };
      });
      const edge = slabs.sort((a, b) => b.w - a.w)[0];
      const rc = new raycaster.constructor();
      rc.ray.direction.set(0, -1, 0);
      rc.camera = camera;
      const records = [];
      for (const path of [-0.28, 0.016, 0.24])
        for (const step of [-edge.d * 0.73, -0.003, 0.003]) {
          rc.ray.origin
            .set(path * edge.w, edge.top + 0.15, edge.end + step)
            .applyMatrix4(platform.matrixWorld);
          const hits = [];
          for (const mesh of [platform, sidewalk])
            Object.getPrototypeOf(mesh).raycast.call(mesh, rc, hits);
          const visible = hits.filter(
            (h) => Math.abs(h.point.y - edge.top) < 0.0001,
          );
          const owners = new Set(
            visible.map(
              (hit) => hit.object.name + "-" + (hit.instanceId ?? ""),
            ),
          );
          records.push({
            path,
            step,
            height: visible[0]?.point.y,
            owners: owners.size,
            surface: visible[0]?.object.name,
          });
        }
      return { id, edge, steelShadow: steel.castShadow, records };
    }, id);
    for (const r of data.records) {
      assert.equal(r.owners, 1, id + " " + JSON.stringify(r));
      assert.equal(
        r.surface,
        r.step < 0 ? "pavilion-finish:platform" : "park-access-sidewalks",
      );
      assert(Math.abs(r.height - 0.068) < 0.0001);
    }
    if (id !== "B3") assert.equal(data.steelShadow, true);
    rows.push(data);
  }
  return rows;
}

async function run(port, inventory, dir, operation = "cycles") {
  fs.mkdirSync(dir, { recursive: true });
  const touch = operation === "heights" && process.env.TOUCH === "1";
  const ultra =
    ["heights", "approaches"].includes(operation) && process.env.ULTRA === "1";
  const { page, fixture, errors, tables, close } = await setup(
    port,
    inventory,
    {
      rain: false,
      ...(touch
        ? {
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
          }
        : {}),
    },
  );
  const report = { operation, errors, touch, ultra, cycles: [] };
  const save = () =>
    fs.writeFileSync(
      path.join(dir, "result.json"),
      JSON.stringify(report, null, 2),
    );
  try {
    page.setDefaultTimeout(12000);
    if (ultra) await enter(page);
    await ready(page);
    report.initial = await sample(page);
    if (operation === "walk") report.walk = await walk(page, dir);
    else if (operation === "trees") report.vegetation = await trees(page);
    else if (operation === "filters") report.filters = await filters(page, dir);
    else if (operation === "approaches")
      report.approaches = await approaches(page);
    else if (operation === "heights")
      report.visits = await heights(page, tables, dir, touch);
    else {
      assert.equal(operation, "cycles");
      // Keep the same building and module selection rule for the leak test.
      // All eight pavilions are exercised separately by ultra-functional.
      const lights = ["dawn", "day", "dusk", "night"];
      const cycles = Number(process.env.CYCLES || 20);
      assert(Number.isInteger(cycles) && cycles > 0);
      for (let i = 0; i < cycles; i++) {
        const light = lights[i % 4];
        await clock(page, light);
        const visit = await inspectPavilion(page, tables, "B8", dir, false);
        assert(visit.position < 0.05 && visit.target < 0.05);
        await ready(page);
        const end = await sample(page);
        assert.deepEqual(end.inventory, report.initial.inventory);
        report.cycles.push({ light, visit, end });
        console.log(i + 1, light, end.textures, end.geometries, end.programs);
        save();
      }
      // A short smoke test can stop in any phase, including sunrise.
      let index = (cycles - 1) % lights.length;
      while (lights[index] !== "day") {
        index = (index + 1) % lights.length;
        await clock(page, lights[index]);
      }
      await ready(page);
    }
    report.final = await sample(page);
    assert.deepEqual(report.initial.inventory, report.final.inventory);
    assert.deepEqual(errors, []);
    assert.deepEqual(fixture.mutations, []);
  } catch (error) {
    report.failure = error.message;
    report.transition = await page
      .evaluate(() => {
        const root = window.reviewRoot();
        if (!root) return null;
        return {
          enabled: root.controls.enabled,
          current: root.gl.domElement.dataset.commercialMapCameraTransition,
          forced: !!window.releasePose,
        };
      })
      .catch(() => null);
    await page
      .screenshot({ path: path.join(dir, "falha.png") })
      .catch(() => {});
    throw error;
  } finally {
    save();
    await close();
  }
}
if (require.main === module)
  run(...process.argv.slice(2)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
