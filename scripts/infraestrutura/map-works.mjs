import { inspect } from "./map-inspect.mjs";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { prepare } from "./room-data.mjs";
import { registerSource } from "./networks.mjs";
const app = await start(
  process.env.INFRA_NAV_INVENTORY || process.env.T + "/registered.json",
);
const browser = await chromium.launch({ channel: "chrome" });
const mobile = process.env.MOBILE === "1";
const s = await browserSession(
  browser,
  app.db,
  1,
  mobile ? { width: 390, height: 844 } : { width: 1440, height: 920 },
);
const p = s.page,
  ready = await inspect(p);
const btn = (name) => p.getByRole("button", { name, exact: true });
const sheet = p.locator(".if-park-sheet");
const close = () => btn("Fechar ficha").click();
const shot = async (name, ms = 700) => {
  await p.waitForTimeout(ms);
  await s.shot((mobile ? "m-" : "") + name);
  console.log("captured", name);
};
const find = async (text) => {
  await btn("Buscar no parque").click();
  await sheet.getByRole("searchbox").fill(text);
  await sheet.locator(".if-row").first().click();
};
const profile = async (name) => {
  await btn("Camadas").click();
  await btn(name).click();
  if (name !== "Somente base") await close();
};
const aim = async (target, offset) => {
  console.log(
    await p.evaluate(
      ({ target, offset }) => {
        const s = window.root(),
          pos = target.map((x, i) => x + offset[i]);
        s.controls.target.set(...target);
        s.camera.position.set(...pos);
        s.controls.update();
        s.invalidate();
        return {
          position: s.camera.position.toArray(),
          min: s.controls.minDistance,
        };
      },
      { target, offset },
    ),
  );
};
const project = async (xyz) => {
  const pos = await p.evaluate((xyz) => {
    const { gl, camera } = window.root(),
      rect = gl.domElement.getBoundingClientRect();
    const v = camera.position
      .clone()
      .set(...xyz)
      .project(camera);
    return [
      rect.x + ((v.x + 1) * rect.width) / 2,
      rect.y + ((1 - v.y) * rect.height) / 2,
    ];
  }, xyz);
  return pos;
};
const report = {};
try {
  const { front } = await prepare(app);
  const equipment = await registerSource(app.admin, "transformer-ref-015");
  const pole = await registerSource(app.admin, "pole-ref-348");
  await app.admin.cmd("mount", {
    node_id: equipment.id,
    version: equipment.version,
    pole_id: pole.id,
    base_revision: (await app.admin.read("base_revision")).data,
    mode: "pole",
    height_m: 4,
    offset_m: 0.8,
    orientation_deg: 90,
    support: "Suporte do cenário de ensaio",
    precision_note: "Homologação",
    reason: "Ensaio de montagem e seleção em 3D",
    confirmed: true,
  });
  const base = (await app.admin.read("park")).data;
  const facade = (await app.admin.read("layers")).data.features.find(
    (f) => f.work_id === front.id,
  );
  const route = origin + "/comissoes/infraestrutura/mapa-da-infraestrutura";
  await p.goto(route, { waitUntil: "domcontentloaded" });
  await ready();
  await p.waitForFunction(
    () => window.root()?.scene.getObjectByName("apoios-dos-transformadores"),
    null,
    { timeout: 35000 },
  );
  await shot("parque", 1400);
  await btn("Obras no parque").click();
  await sheet.getByRole("button", { name: /Pintura dos pavilhões/ }).click();
  await sheet.getByText("Checklist da obra").waitFor();
  const text = await sheet.innerText();
  for (const key of ["73%", "730", "270", "Responsável", "Equipe de pintura"])
    assert(text.includes(key), key);
  await shot("mapa-obra", 1900);
  await btn("Voltar às obras").click();
  assert.match(
    await p.evaluate(() => document.activeElement?.textContent),
    /Pintura dos pavilhões/,
  );
  await p.keyboard.press("Enter");
  await sheet.getByText("Checklist da obra").waitFor();
  await p.waitForTimeout(1400);
  const pose = await p.evaluate(() => window.sceneMetrics());
  await close();
  await shot("mapa-trajeto");
  const pose2 = await p.evaluate(() => window.sceneMetrics());
  assert(pose.camera.every((x, i) => Math.abs(x - pose2.camera[i]) < 0.001));
  report.work = { pose, pose2 };
  const [x, z] = facade.path[0];
  const [u, v] = await project([x, 0.41, z]);
  console.log("endpoint A", u, v);
  await p.mouse.click(u, v);
  await sheet.getByText("Checklist da obra").waitFor({ timeout: 5000 });
  await sheet.getByText("Fotos e anexos").click();
  await sheet.locator("img").first().waitFor({ timeout: 6000 });
  await shot("evidencias");
  await close();
  await find("Q-R-34");
  await sheet.getByText("Lote 34", { exact: true }).waitFor();
  assert.match(await sheet.innerText(), /Quadra R/);
  await shot("lote", 1700);
  await btn("Voltar à busca").click();
  assert.equal(await sheet.getByRole("searchbox").inputValue(), "Q-R-34");
  assert.equal(await sheet.locator(".if-row:focus").count(), 1);
  await close();
  report.savedFocus = ["Obras", "Busca"];
  if (!mobile) {
    await profile("Elétrica");
    await find("transformer-ref-015");
    await sheet.getByText("transformer-ref-015", { exact: true }).waitFor();
    assert.match(await sheet.innerText(), /Poste 348/);
    await shot("transformador-ficha", 1600);
    await close();
    report.hardware = await p.evaluate(() => {
      const { scene } = window.root();
      return Object.fromEntries(
        [
          "corpos-transformadores",
          "bases-transformadores",
          "postes-infraestrutura-eletrica",
          "apoios-dos-transformadores",
        ].map((n) => {
          const o = scene.getObjectByName(n);
          const positions = [];
          if (o)
            for (let i = 0; i < o.count; i++) {
              const m = o.matrix.clone();
              o.getMatrixAt(i, m);
              const xyz = o.position.clone().setFromMatrixPosition(m);
              positions.push(xyz.applyMatrix4(o.matrixWorld).toArray());
            }
          return [n, positions];
        }),
      );
    });
    const bodies = report.hardware["corpos-transformadores"];
    console.log(
      "bodies",
      bodies.length,
      bodies[0],
      report.hardware["apoios-dos-transformadores"].length,
      report.hardware["bases-transformadores"].length,
    );
    assert.equal(bodies.length, 1);
    const [tx, ty, tz] = bodies[0];
    await aim([tx, ty - 0.1, tz], [2.1, 1.9, 3.6]);
    await shot("suporte-eletrica", 1200);
    // Look down on the reviewed support so both icons share a screen location.
    await aim([tx, ty, tz], [0.4, 14, 1.2]);
    // Pick the small lightning badge, not the count in the center. Derive the
    // test pointer from the actual instanced glyph and its pixel offset.
    const badgeHandle = await p.waitForFunction(
      () => {
        const { scene, gl, camera } = window.root();
        const rect = gl.domElement.getBoundingClientRect(),
          badges = [];
        scene.traverseVisible((obj) => {
          const tiles = obj.geometry?.attributes.tile;
          if (!obj.isInstancedMesh || !tiles || obj.renderOrder !== 600) return;
          for (let i = 0; i < obj.count; i++) {
            const offset = tiles.getW(i);
            if (offset <= 0) continue;
            const matrix = obj.matrix.clone();
            obj.getMatrixAt(i, matrix);
            const ndc = obj.position
              .clone()
              .setFromMatrixPosition(matrix)
              .applyMatrix4(obj.matrixWorld)
              .project(camera);
            if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) continue;
            badges.push({
              x: rect.x + ((ndc.x + 1) * rect.width) / 2 + offset,
              y: rect.y + ((1 - ndc.y) * rect.height) / 2 - offset,
              distance: Math.hypot(ndc.x * rect.width, ndc.y * rect.height),
            });
          }
        });
        return badges.sort((a, b) => a.distance - b.distance)[0];
      },
      undefined,
      { timeout: 5000 },
    );
    const badge = await badgeHandle.jsonValue();
    assert(badge, "Agrupamento sem símbolo do equipamento elétrico");
    await p.mouse.click(badge.x, badge.y);
    const cluster = sheet.locator("button.if-row");
    await cluster.first().waitFor({ timeout: 4500 });
    report.badge = await cluster.locator("strong").allTextContents();
    assert(
      report.badge.some((item) => /Poste 348/.test(item)),
      report.badge.join(", "),
    );
    const transformer = cluster.filter({ hasText: "transformer-ref-015" });
    await transformer.click({ timeout: 4500 });
    await sheet
      .getByText("transformer-ref-015", { exact: true })
      .waitFor({ timeout: 4500 });
    await btn("Voltar ao grupo").click();
    await transformer.waitFor({ timeout: 4500 });
    await shot("grupo-eletrico", 400);
    await close();
    await profile("Montagem");
    await aim([tx, ty - 0.05, tz], [1.9, 0.55, 2.8]);
    await shot("suporte", 1200);
    await aim([tx, ty - 0.05, tz], [-1.8, 1.4, -2]);
    await shot("suporte-verso", 1300);
    await aim([30.88, 1, -21.05], [2.3, 1.7, 3.3]);
    await shot("exporural");
    await profile("Hidráulica");
    await aim([0, 0.35, 0], [1.8, 76, 31]);
    await shot("agua", 1700);
    await btn("Camadas").click();
    await shot("camadas");
    await close();
    await find("Hidrante 03");
    await shot("hidrante", 1800);
    await close();
    await btn("Câmera e luz").click();
    await sheet
      .locator("select:has(option[value=ultra-realistic])")
      .selectOption("ultra-realistic");
    await p.waitForTimeout(3500);
    console.log("Ultra", await sheet.innerText());
    await close();
    await aim([-10, 0.25, 10], [2, 22, 12]);
    await shot("realista", 2500);
  } else {
    await profile("Hidráulica");
    await aim([-10, 0.25, 10], [2, 22, 12]);
    await shot("agua", 1400);
  }
  assert.equal(base.reference, "2026.4");
  await app.snapshot();
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.unexpected, []);
  console.log(
    "PASS work A/B, checklist, lot, photographic evidence, physical objects",
  );
} catch (e) {
  console.log(
    (await p.locator("body").innerText()).slice(-640),
    s.errors.slice(-3),
    s.calls.slice(-2),
  );
  await shot("failed", 100);
  throw e;
} finally {
  await writeFile(
    folder + "/checks.json",
    JSON.stringify({
      ...report,
      errors: s.errors,
      calls: s.calls,
      unexpected: s.unexpected,
    }),
  );
  await browser.close();
  await app.close();
}
