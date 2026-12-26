// Exercise the authenticated route with the registered park and the private plan.
import assert from "node:assert/strict";
import { browserSession, chromium, origin, start } from "./browser-db.mjs";
import { inspect } from "./map-inspect.mjs";

const app = await start(process.env.T + "/registered.json");
const browser = await chromium.launch({ channel: "chrome" });
const session = await browserSession(browser, app.db, 1, {
  width: 1440,
  height: 920,
});
const page = session.page;
const ready = await inspect(page);
const toggle = (name) =>
  page
    .getByRole("group", { name: "Redes no parque" })
    .getByRole("button", { name, exact: true });
const electric = toggle("Rede elétrica");
const water = toggle("Rede hidráulica");
const mapHref =
  origin + "/comissoes/infraestrutura/mapa-da-infraestrutura?edicao=2028";
const metric = () =>
  page.evaluate(() => {
    const { gl, scene, camera, controls } = window.root();
    const projection = camera.projectionMatrix.toArray();
    return {
      scene: scene.uuid,
      camera: camera.uuid,
      position: camera.position.toArray(),
      target: controls.target.toArray(),
      projection,
      pixelRatio: gl.getPixelRatio(),
      background:
        scene.background?.uuid ?? scene.background?.getHexString?.() ?? null,
      poles: scene.getObjectByName("postes-infraestrutura-eletrica")?.count,
      transformers: scene.getObjectByName("corpos-transformadores")?.count,
      geometry: gl.info.render.triangles,
    };
  });
try {
  await page.goto(mapHref, { waitUntil: "domcontentloaded" });
  await ready();
  await page.waitForFunction(() =>
    window.root()?.scene.getObjectByName("exporural-r34-transformer-assembly"),
  );
  await page.waitForFunction(
    () =>
      window.root()?.scene.getObjectByName("postes-infraestrutura-eletrica")
        ?.count === 406,
  );
  assert.equal(await electric.getAttribute("aria-pressed"), "false");
  const original = await metric();
  await electric.click();
  await page.waitForFunction(
    () => !!window.root().scene.getObjectByName("infra-trace-wires"),
  );
  await page.getByRole("button", { name: "Camadas", exact: true }).click();
  await page.getByRole("button", { name: /^Transformadores\s*14$/ }).waitFor();
  await page.getByRole("button", { name: "Fechar ficha", exact: true }).click();
  await session.shot("mapa-rede-eletrica");
  const base = await metric();
  assert.equal(original.scene, base.scene);
  assert.equal(original.camera, base.camera);
  assert.deepEqual(original.target, base.target);
  assert.equal(base.poles, 406);
  assert.equal(base.transformers, 0);
  await water.click();
  assert.equal(await electric.getAttribute("aria-pressed"), "true");
  assert.equal(await water.getAttribute("aria-pressed"), "true");
  await page.waitForFunction(() =>
    ["wires", "water", "hydrants"].every(
      (kind) =>
        window.root().scene.getObjectByName("infra-trace-" + kind)?.visible,
    ),
  );
  const both = await metric();
  assert.equal(base.scene, both.scene);
  assert.equal(base.camera, both.camera);
  assert.deepEqual(base.position, both.position);
  assert.deepEqual(base.target, both.target);
  assert.deepEqual(base.projection, both.projection);
  assert.equal(base.pixelRatio, both.pixelRatio);
  assert.equal(base.background, both.background);
  await electric.click();
  await page.waitForFunction(
    () =>
      !window.root().scene.getObjectByName("infra-trace-wires") &&
      window.root().scene.getObjectByName("infra-trace-hydrants")?.visible,
  );
  assert.equal(await water.getAttribute("aria-pressed"), "true");
  await session.shot("mapa-rede-hidraulica");
  for (const width of [1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 812 });
    await page.waitForFunction((w) => window.innerWidth === w, width);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    for (const control of [electric, water]) {
      const bounds = await control.boundingBox();
      assert(bounds && bounds.width >= 44 && bounds.height >= 44);
      assert(
        bounds.x >= 0 && bounds.x + bounds.width <= width,
        JSON.stringify({
          width,
          bounds,
          toolbar: await page.locator(".if-park-actions").boundingBox(),
          box: await page.locator(".if-park").boundingBox(),
        }),
      );
      // Playwright checks stacking, disabled state and whether the element receives events.
      await control.click({ trial: true });
    }
  }
  await session.shot("mapa-redes-celular");
  // The dedicated A2 layer stays separate; main network toggles return to the
  // neutral base once both are off, even after inspecting the two together.
  const named = (name) => page.getByRole("button", { name, exact: true });
  await named("Camadas").click();
  await named("Somente base").click();
  assert.equal(
    await page.locator(".if-park").getAttribute("data-profile"),
    "Somente base",
  );
  await water.click();
  await page.waitForFunction(
    () => window.root().scene.getObjectByName("infra-trace-water")?.visible,
  );
  await water.click();
  assert.equal(
    await page.locator(".if-park").getAttribute("data-profile"),
    "Somente base",
  );
  assert.equal((await metric()).transformers, 0);
  await named("Buscar no parque").click();
  const search = page.getByRole("searchbox");
  await search.fill("transformer-ref-018");
  await page.getByText("0 resultados").waitFor();
  await search.fill("transformer-ref-015");
  await page.getByRole("button", { name: /Transformador 015/ }).click();
  await page
    .getByText(/identificado pela comissão neste ponto de hidrante/)
    .waitFor();
  const previousSupport = page.getByText(
    "Poste sugerido pelo modelo anterior",
    {
      exact: true,
    },
  );
  assert.equal(
    await previousSupport.locator("..").locator("dd").textContent(),
    "Poste 348",
  );
  const hydrantHref = await page
    .getByRole("link", { name: "Consultar hidrante deste ponto" })
    .getAttribute("href");
  const destination = new URL(hydrantHref, origin);
  assert.equal(destination.searchParams.get("fonte"), "hydrant-09");
  await named("Fechar ficha").click();
  await named("Camadas").click();
  await page.getByRole("button", { name: /Referências antigas.*7/ }).click();
  await named("Fechar ficha").click();
  await named("Buscar no parque").click();
  await search.fill("transformer-ref-018");
  await page.getByRole("button", { name: /Caixa d’água · A3 018/ }).click();
  await page
    .getByText("A3 · caixas d’água e hidrantes", { exact: true })
    .waitFor();
  assert.equal(
    await page.getByRole("link", { name: "Abrir na rede" }).count(),
    0,
  );
  assert.equal((await metric()).transformers, 0);
  await app.snapshot();
  assert.deepEqual(session.errors, []);
  console.log(
    "PASS real canvas, 406 poles, photographic Exporural assembly and seven archived tank symbols isolated from physical transformers; both networks independently highlighted without changing camera, projection, scene or DPR; controls accessible at 1440, 1024, 768, 390 and 360px.",
  );
} catch (error) {
  await session.shot("mapa-redes-diagnostico");
  throw error;
} finally {
  await browser.close();
  await app.close();
}
