import assert from "node:assert/strict";
import {
  chromium,
  start,
  browserSession,
  origin,
  withPdfViewer,
} from "./browser-db.mjs";
import { day, pdf } from "./documents-safety.mjs";
import { uuid } from "./local-db.mjs";
import { inspect } from "./map-inspect.mjs";

const app = await start(
  process.env.INFRA_NAV_INVENTORY || process.env.T + "/registered.json",
);
const browser = await chromium.launch({ channel: "chrome" });
const mobile = process.env.MOBILE === "1";
const s = await browserSession(
  withPdfViewer(browser),
  app.db,
  1,
  mobile ? { width: 390, height: 844 } : { width: 1440, height: 920 },
);
const p = s.page,
  ready = await inspect(p);
const btn = (name, loc = p) => loc.getByRole("button", { name, exact: true });
const sheet = p.locator(".if-park-sheet");
const dialog = p.getByRole("dialog").last();
const field = (name) => dialog.locator('[name="' + name + '"]');
const shot = async (name) => {
  await p.waitForTimeout(450);
  await s.shot((mobile ? "m-" : "") + name);
  console.log("captured", name);
};
const route = origin + "/comissoes/infraestrutura/";
const title = "Iluminação do auditório";
const caption = "Preparação da montagem";
const expectProgress = async (done) => {
  await sheet
    .locator(".if-checklist header b", { hasText: done + " de 5" })
    .waitFor();
  assert.equal(
    (await sheet.locator(".if-work-ring").innerText()).split(/\s/).at(-1),
    done * 20 + "%",
  );
};
// Drive the pointer through the rendered pin. The test never supplies map coordinates.
const pin = async (percentage) => {
  const handle = await p.waitForFunction(
    (fraction) => {
      const { camera, gl, scene } = window.root();
      const rect = gl.domElement.getBoundingClientRect();
      let point;
      scene.traverseVisible((o) => {
        const tiles = o.geometry?.attributes.tile,
          lift = o.geometry?.attributes.lift;
        if (!o.isInstancedMesh || !tiles || !lift || o.renderOrder !== 600)
          return;
        for (let i = 0; i < o.count; i++) {
          if (lift.getX(i) <= 0 || Math.abs(tiles.getZ(i) - fraction) > 0.001)
            continue;
          const m = o.matrix.clone();
          o.getMatrixAt(i, m);
          const v = o.position
            .clone()
            .setFromMatrixPosition(m)
            .applyMatrix4(o.matrixWorld)
            .project(camera);
          point = {
            x: rect.left + ((1 + v.x) * rect.width) / 2,
            y: rect.top + ((1 - v.y) * rect.height) / 2 - lift.getX(i),
            glyph: tiles.getX(i),
          };
        }
      });
      return point;
    },
    percentage / 100,
    { timeout: 6500 },
  );
  const { x, y, glyph } = await handle.jsonValue();
  if (mobile) await p.touchscreen.tap(x, y);
  else await p.mouse.click(x, y);
  await sheet.getByText("Checklist da obra").waitFor({ timeout: 6000 });
  return glyph;
};
try {
  await p.goto(route + "mapa-da-infraestrutura?edicao=2028", {
    waitUntil: "domcontentloaded",
  });
  await ready();
  p.setDefaultTimeout(8500);
  await p.evaluate(() => {
    window.firstCanvas = window.root().gl.domElement;
  });
  await btn("Obras no parque").click();
  await btn("Nova obra", sheet).click();
  await sheet.getByRole("searchbox").fill("Q-R-34");
  await sheet.locator(".if-row").first().click();
  await dialog.getByText("Quadra R · Lote 34", { exact: true }).waitFor();
  await btn("Fechar", dialog).click();
  await btn("Fechar ficha").click();
  await btn("Buscar no parque").click();
  await sheet.getByRole("searchbox").fill("Centro administrativo");
  await sheet.locator(".if-row").first().click();
  // Use a local view of the selected structure as the upload fixture.
  await p.waitForTimeout(1450);
  const view = await p.screenshot({
    type: "jpeg",
    clip: mobile
      ? { x: 8, y: 121, width: 374, height: 280 }
      : { x: 315, y: 116, width: 690, height: 560 },
  });
  await btn("Criar obra aqui").click();
  await shot("modalidades");
  await dialog.getByRole("button", { name: /Provisória/ }).click();
  await field("owner_id").waitFor();
  assert.match(await field("place").inputValue(), /Centro administrativo/i);
  assert.equal(await field("sector").inputValue(), "");
  assert.deepEqual(
    await field("owner_id")
      .locator("option")
      .evaluateAll((opts) =>
        opts
          .map((o) => o.value)
          .filter(Boolean)
          .sort(),
      ),
    [uuid(302), uuid(310)],
  );
  await btn("Adicionar nome", dialog).click();
  await field("external_owner").fill("Responsável local");
  await btn("Usar comissão", dialog).click();
  await field("owner_id").selectOption(uuid(302));
  await field("title").fill(title);
  await field("sector").fill("Administração");
  await field("discipline").fill("Elétrica");
  await btn("Adicionar etapa", dialog).click();
  await field("step.3.title").fill("Testar as luminárias");
  await dialog
    .locator("form")
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  const numbersClear = await dialog
    .locator(".if-plan-list label")
    .evaluateAll((labels) =>
      labels.every((label) => {
        const input = label.querySelector("input");
        return (
          label.querySelector("span").getBoundingClientRect().right <
          input.getBoundingClientRect().left +
            parseFloat(getComputedStyle(input).paddingLeft)
        );
      }),
    );
  assert(numbersClear);
  await shot("formulario");
  await btn("Salvar obra ou serviço", dialog).click();
  await sheet.getByText("Checklist da obra").waitFor();
  await btn("Adicionar etapa", sheet).click();
  await field("title").fill("Entregar ao responsável");
  await btn("Adicionar etapa", dialog).click();
  await expectProgress(0);
  const work = (await app.admin.read("works", { q: title })).data.rows[0];
  assert.equal(work.title, title);
  await sheet.getByRole("button", { name: /^Anexos de Preparar/ }).click();
  await btn("Adicionar evidência", dialog).click();
  await field("caption").fill(caption);
  await dialog
    .locator("input[type=file]")
    .setInputFiles({ name: "vista.jpg", mimeType: "image/jpeg", buffer: view });
  await btn("Vincular arquivo", dialog).click();
  await dialog.locator(".if-media-item").first().waitFor();
  await btn("Abrir", dialog).click();
  await dialog.locator("img").first().waitFor();
  await shot("foto");
  await btn("Fechar", dialog).click();
  await btn("Fechar", dialog).click();
  let glyph;
  for (let i = 1; i <= 5; i++) {
    await sheet
      .getByRole("button", { name: new RegExp("Concluir etapa " + i + " ·") })
      .click();
    await field("date").fill(day(-1));
    if (i === 1) await field("confirmed").check();
    if (i === 5) await shot("aceite-final");
    await btn(
      i === 5 ? "Concluir etapa e obra" : "Confirmar conclusão",
      dialog,
    ).click();
    await expectProgress(i);
    if (i !== 3 && i !== 5) continue;
    await sheet.evaluate((el) => {
      el.scrollTop = 0;
    });
    await p.locator("[data-sonner-toast]").first().waitFor({ state: "hidden" });
    await shot("obra-" + i);
    await btn("Fechar ficha").click();
    await shot("marcador-" + i);
    const current = await pin(i * 20);
    if (i === 3) glyph = current;
    else assert.notEqual(current, glyph);
    await expectProgress(i);
  }
  await btn("Fechar ficha").click();
  await btn("Anexos e evidências").click();
  await dialog.getByText(caption, { exact: true }).first().waitFor();
  assert.match(await dialog.innerText(), /Preparar o local/);
  await shot("acervo");
  if (!mobile) {
    // Add a second attachment via the archive, then inspect it at its stage.
    const sample = pdf("work", "Ficha de teste");
    await btn("Adicionar evidência", dialog).click();
    await field("source").selectOption("work_id");
    await field("work_id").selectOption(work.id);
    await field("milestone_id").selectOption({ label: "Testar as luminárias" });
    await field("caption").fill("Ficha de teste");
    await dialog.locator("input[type=file]").setInputFiles({
      name: "ficha.pdf",
      mimeType: sample.mime,
      buffer: Buffer.from(sample.bytes, "base64"),
    });
    await p.route(
      /^chrome-extension:\/\/mhjfbmdgcfjbbpaeojofohoefgiehjai\//,
      (r) => r.continue(),
    );
    await p.route(/^chrome:\/\/resources\//, (r) => r.continue());
    await btn("Vincular arquivo", dialog).click();
    await dialog.locator(".if-ev-pdf").waitFor();
    assert.match(await dialog.innerText(), /Testar as luminárias/);
    await btn("Fechar", dialog).click();
  }
  await btn("Ver obra no mapa", dialog).click();
  await expectProgress(5);
  if (!mobile) {
    await sheet
      .getByRole("button", { name: "Anexos de Testar as luminárias · 1" })
      .click();
    await dialog.getByText("Ficha de teste", { exact: true }).first().waitFor();
    assert.equal(await dialog.locator(".if-media-item").count(), 1);
    await btn("Abrir", dialog).click();
    await dialog.locator(".if-ev-pdf").waitFor();
    await btn("Fechar", dialog).click();
    await btn("Fechar", dialog).click();
  }
  await btn("Fechar ficha").click();
  assert.equal(
    new URL(p.url()).pathname,
    "/comissoes/infraestrutura/mapa-da-infraestrutura",
  );
  assert(
    await p.evaluate(() => window.root().gl.domElement === window.firstCanvas),
  );
  if (!mobile) {
    for (const width of [1280, 1160, 1024, 820, 768, 600, 375, 320]) {
      await p.setViewportSize({ width, height: 850 });
      const toolbar = p.locator(".if-park-actions");
      await toolbar.waitFor();
      await p.waitForTimeout(175);
      const issues = await toolbar.evaluate((row) => {
        const controls = Array.from(row.children).filter(
          (el) => el.offsetWidth > 0,
        );
        const problems = [];
        for (const [i, el] of controls.entries()) {
          const r = el.getBoundingClientRect();
          if (r.left < 0 || r.right > window.innerWidth + 1 || r.height > 55)
            problems.push(el.outerHTML.slice(0, 140));
          for (const peer of controls.slice(i + 1)) {
            const t = peer.getBoundingClientRect();
            if (
              Math.min(r.right, t.right) > Math.max(r.left, t.left) + 1 &&
              Math.min(r.bottom, t.bottom) > Math.max(r.top, t.top) + 1
            )
              problems.push([el.innerText, peer.innerText]);
          }
        }
        return problems;
      });
      assert.deepEqual(
        issues,
        [],
        "Toolbar at " + width + ": " + JSON.stringify(issues),
      );
    }
    await p.setViewportSize({ width: 1440, height: 920 });
  }
  await p.goto(route + "obras/" + work.id + "?edicao=2028", {
    waitUntil: "domcontentloaded",
  });
  await p.getByText("Obra concluída · 100%").waitFor();
  await p.goto(route + "anexos?edicao=2028", { waitUntil: "domcontentloaded" });
  if (!mobile) await p.getByRole("searchbox").fill(caption);
  await p.getByText(caption, { exact: true }).first().waitFor();
  await p
    .locator(".if-ev-origins")
    .getByText(/Preparar o local/)
    .waitFor();
  if (mobile) {
    // Check the same map under the assigned volunteer's own, non-admin session.
    const linked = (await app.admin.read("work", { id: work.id })).data;
    const inspection = await app.admin.cmd("work", {
      entity_id: linked.entity_id,
      owner_id: linked.owner_id,
      place: linked.place,
      title: "Inspeção das luminárias",
      discipline: "Elétrica",
      sector: linked.sector,
      method: "checklist",
      mode: "temporary",
      steps: [{ title: "Testar a iluminação" }],
    });
    const session = await browserSession(browser, app.db, 2, {
      width: 390,
      height: 844,
    });
    const volunteer = session.page;
    await volunteer.goto(
      route +
        "mapa-da-infraestrutura?edicao=2028&tipo=obra&id=" +
        inspection.id,
      { waitUntil: "domcontentloaded" },
    );
    await volunteer
      .getByRole("button", { name: /^Concluir etapa 1 ·/ })
      .waitFor({ timeout: 25000 });
    assert.equal(await btn("Gerenciar execução", volunteer).count(), 0);
    await volunteer.getByRole("button", { name: /^Anexos de Testar/ }).click();
    await btn("Adicionar evidência", volunteer).click();
    await volunteer.locator('[name="caption"]').fill("Teste da equipe");
    await volunteer.locator("input[type=file]").setInputFiles({
      name: "vista.jpg",
      mimeType: "image/jpeg",
      buffer: view,
    });
    await btn("Vincular arquivo", volunteer).click();
    await volunteer.locator(".if-media-item").first().waitFor();
    await btn("Fechar", volunteer).click();
    await volunteer
      .getByRole("button", { name: /^Concluir etapa 1 ·/ })
      .click();
    await volunteer.locator("[name=confirmed]").check();
    await btn("Concluir etapa e obra", volunteer).click();
    await volunteer.getByText("Obra concluída · 100%").waitFor();
    const current = (await app.admin.read("work", { id: inspection.id })).data;
    assert.equal(current.steps[0].completed_by, uuid(2));
    assert.equal(current.steps[0].files, 1);
    assert.deepEqual(session.errors, []);
    assert.deepEqual(session.unexpected, []);
    await session.ctx.close();
  }
  await app.snapshot();
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.unexpected, []);
  console.log(
    "PASS location, work, scoped owner, 5 steps, photo, changing marker, shared portfolio and archive",
  );
} catch (error) {
  console.log(
    (await p.locator("body").innerText()).slice(-880),
    s.errors.slice(-2),
    s.calls.slice(-3),
  );
  await shot("failed-work");
  throw error;
} finally {
  await browser.close();
  await app.close();
}
