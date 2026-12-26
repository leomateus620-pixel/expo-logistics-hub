// Use a diagnostics build on loopback. No production account, data or token.
const fs = require("node:fs");
const { chromium } = require("playwright");
const sharp = require("sharp");
const { install } = require("../internal-ground/fixture.cjs");
const [port, inventory, out, filter = ".", quality = "detail"] =
  process.argv.slice(2);
const views = {
  parque: [
    [33, 67, 80],
    [0, 0.35, 0],
  ],
  sequencia: [
    [25, 13, 22],
    [1, 1, 21.9],
  ],
  fileira: [
    [0.2, 2.6, 9.4],
    [0.4, 0.91, 18.7],
  ],
  fileira2: [
    [1.8, 2.2, 9.75],
    [0.7, 0.91, 18.7],
  ],
  argentina: [
    [8.5, 5.4, 8],
    [0, 1, 20],
  ],
  chegada: [
    [-0.5, 5.5, 32],
    [11.6, 0.6, 22],
  ],
  administrativo: [
    [14.6, 1.25, 25.8],
    [10.2, 0.85, 22.3],
  ],
  quadra: [
    [16, 6.8, 26],
    [13.75, 0, 21.7],
  ],
  fachada: [
    [12.85, 1.18, 7.48],
    [15.6, 1, 7.25],
  ],
  lateral: [
    [11.64, 1.01, 11.48],
    [15.69, 1.04, 7.52],
  ],
  cooperativa: [
    [-4.41, 1.52, -5.33],
    [-5.24, 1.18, -9.82],
  ],
  eventos: [
    [10.5, 6.6, 4.5],
    [19.7, 1, 7.3],
  ],
  cooperativo: [
    [-9, 2.15, -6.2],
    [-5.24, 1.2, -9.82],
  ],
  letreiro: [
    [-55.172, 0.42, 25.45],
    [-51.172, 0.38, 25.9],
  ],
  portaria: [
    [9.15, 0.35, 27.1],
    [12.35, 0.38, 27.1],
  ],
};
// Centre, radius, subject height, outward normal (+Z at angle 0)
const buildings = {
  B3: [-8.3, 21.45, 8, 1, Math.PI],
  B4: [-2.53, 21.14, 6.5, 0.68, Math.PI],
  B5: [0.57, 20.6, 6.2, 0.68, Math.PI],
  B6: [4.69, 21.1, 7.6, 0.65, Math.PI],
  B10: [-26.38, -14.39, 6, 0.65, 0],
  B11: [9.76, 22.36, 6, 0.8, Math.PI / 2],
  B28: [-5.24, -9.82, 5.4, 1.22, 0],
  C1: [19.74, 7.25, 10, 0.87, -Math.PI / 2],
  A3: [12.35, 27.1, 3.8, 0.42, -Math.PI / 2],
  A: [14.25, 21.85, 7, 0.18, -Math.PI / 2],
  rotula: [-51.17225, 25.90365, 5, 0.35, -Math.PI / 2],
};
for (const [id, [x, z, d, h, a]] of Object.entries(buildings)) {
  for (const [view, [u, v, w]] of Object.entries({
    vertical: [0, 1.95, 0.001],
    obliqua: [-0.64, 0.8, 0.91],
    frente: [0.025, 0.18, 1],
    esquerda: [-1, 0.48, 0.22],
    direita: [1, 0.48, 0.22],
    fundos: [-0.19, 0.43, -1],
    pedestre: [-0.25, 0, 0.86],
    ampla: [0.88, 1.37, 1.7],
  })) {
    views[id + "-" + view] = [
      [
        x + d * (u * Math.cos(a) + w * Math.sin(a)),
        v ? h + d * v : 0.285,
        z + d * (w * Math.cos(a) - u * Math.sin(a)),
      ],
      [x, h, z],
    ];
  }
}
// Keep sight lines clear of the row of trees, street poles and B11 itself.
Object.assign(views, {
  "A-frente": [
    [11.22, 1.31, 21.88],
    [14.1, 0.06, 21.88],
  ],
  "A-fundos": [
    [15.36, 1.82, 20.66],
    [14.07, 0.04, 21.58],
  ],
  "A-pedestre": [
    [14.09, 0.31, 18.06],
    [14.09, 0.12, 21.5],
  ],
  "A3-esquerda": [
    [12.17, 1.74, 24.53],
    [12.29, 0.24, 27.05],
  ],
  "B5-frente": [
    [-0.26, 1.76, 14.44],
    [0.57, 0.65, 18.71],
  ],
  "B6-frente": [
    [6.38, 2.16, 15.12],
    [4.69, 0.65, 18.95],
  ],
  "B10-direita": [
    [-22.26, 2.87, -11.77],
    [-26.38, 0.59, -14.39],
  ],
  "rotula-esquerda": [
    [-51.65, 2.23, 22.08],
    [-51.172, 0.41, 25.9],
  ],
  "C1-pedestre": [
    [13.12, 0.33, 8.43],
    [15.8, 0.98, 7.37],
  ],
  "C1-frente": [
    [12.67, 1.68, 6.34],
    [15.6, 1, 7.25],
  ],
});
async function capture() {
  const browser = await chromium.launch({ channel: "chrome" });
  const data = JSON.parse(fs.readFileSync(inventory));
  data.commercial_map_user_preferences = [
    {
      quality: quality === "fluidity" ? quality : "detail",
      appearance: "warm-natural",
    },
  ];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 928 },
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  const fixture = await install(context, data, { network: true });
  const errors = [];
  try {
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && /WebGL|shader|geometry/i.test(m.text()))
        errors.push(m.text().slice(0, 250));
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
    });
    await page.goto(
      "http://127.0.0.1:" +
        port +
        "/mapa-comercial" +
        (quality === "detail" ? "?qualityQa=HIGH" : ""),
      { waitUntil: "commit" },
    );
    await page.waitForFunction(
      () =>
        reviewRoot()?.gl.domElement.dataset.commercialMapHydration ===
          "complete" && !document.querySelector("[data-map-boot]"),
      null,
      { timeout: 75000 },
    );
    await page.waitForTimeout(1800);
    if (quality === "ultra-realistic")
      await require("./ultra-views.cjs").enter(page);
    fs.mkdirSync(out, { recursive: true });
    const report = { quality, poses: {}, errors };
    for (const [key, pose] of Object.entries(views)) {
      if (!new RegExp(filter).test(key)) continue;
      await page.evaluate(([p, t]) => {
        const { camera, controls, invalidate } = reviewRoot();
        controls.reset();
        controls.minDistance = 0.1;
        controls.maxPolarAngle = Math.PI / 2 + 0.55;
        camera.position.fromArray(p);
        controls.target.fromArray(t);
        camera.fov = 44;
        camera.zoom = 1;
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
        controls.update();
        invalidate();
      }, pose);
      await page.waitForTimeout(310);
      const { url, ...meta } = await page.evaluate(async () => {
        const { camera, controls, gl, invalidate, scene } = reviewRoot();
        return new Promise((resolve) => {
          const prev = scene.onAfterRender;
          scene.onAfterRender = function (...args) {
            prev.apply(this, args);
            scene.onAfterRender = prev;
            queueMicrotask(() =>
              resolve({
                position: camera.position.toArray(),
                target: controls.target.toArray(),
                buffer: [gl.domElement.width, gl.domElement.height],
                url: gl.domElement.toDataURL("image/jpeg", 0.96),
                health: JSON.parse(
                  gl.domElement.dataset.commercialMapRenderHealth,
                ),
              }),
            );
          };
          invalidate();
        });
      });
      if (meta.health.status !== "ready" || meta.health.contextLosses)
        throw Error("renderer " + key);
      await sharp(Buffer.from(url.split(",")[1], "base64"))
        .resize({ width: 1440 })
        .webp({ quality: 90 })
        .toFile(out + "/" + key + ".webp");
      report.poses[key] = meta;
      console.log(key);
    }
    fs.writeFileSync(out + "/views.json", JSON.stringify(report, null, 2));
    if (errors.length || fixture.mutations.length)
      throw Error(JSON.stringify({ errors, mutations: fixture.mutations }));
  } finally {
    fixture.close();
    await browser.close();
  }
}
capture().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
