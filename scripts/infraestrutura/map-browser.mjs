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
const app = await start(process.env.T + "/inventory.json");
const browser = await chromium.launch({ channel: "chrome" });
const desktop = await browserSession(browser, app.db, 1, {
  width: 1366,
  height: 768,
});
const page = desktop.page;
const button = (name) => page.getByRole("button", { name, exact: true });
const route = origin + "/comissoes/infraestrutura/mapa-da-infraestrutura";
const ready = await inspect(page);
try {
  await page.goto(route, { waitUntil: "domcontentloaded" });
  await ready();
  await desktop.shot("mapa");
  await button("Camadas").click();
  await button("Somente base").click();
  await page.waitForTimeout(1700);
  await desktop.shot("base-infra");
  await button("Buscar no parque").click();
  await page.locator("input[type=search]").last().fill("B1");
  await page.locator(".if-park-sheet .if-row").first().click();
  await button("Entrar na estrutura").click();
  await button("Sair do interior").waitFor();
  await page.waitForTimeout(2200);
  await desktop.shot("interior-infra");
  const inside = await page.evaluate(() => window.sceneMetrics());
  await button("Camadas").click();
  await button("Elétrica").click();
  await button("Fechar ficha").click();
  await page.waitForTimeout(500);
  const second = await page.evaluate(() => window.sceneMetrics());
  assert(inside.camera.every((v, i) => Math.abs(second.camera[i] - v) < 0.001));
  await button("Sair do interior").click();
  await page.waitForTimeout(1200);
  await button("Marcar no mapa").click();
  await button("Área").click();
  for (const [x, y] of [
    [642, 335],
    [734, 330],
    [710, 407],
  ])
    await page.mouse.click(x, y);
  await button("Conferir").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[name=label]").fill("Revisar acesso");
  await dialog.locator("input[name=sector]").fill("Pavilhões");
  await dialog.getByRole("checkbox").check();
  await button("Salvar no parque").click();
  await button("Mover").waitFor();
  await desktop.shot("mapa-marcador");
  await button("Mover").click();
  await page.mouse.click(522, 383);
  await button("Conferir").click();
  await dialog.locator("input[name=reason]").fill("Ajuste em homologação");
  await dialog.getByRole("checkbox").check();
  await button("Salvar no parque").click();
  await button("Mover").waitFor();
  await page.reload();
  await ready();
  await button("Buscar no parque").click();
  await page.locator("input[type=search]").last().fill("revisar acesso");
  await page.locator(".if-park-sheet .if-row").first().click();
  await page.getByText(/v2/).first().waitFor();
  const [{ n }] =
    await app.db`select count(*)::int n from infra.geometry_versions`;
  assert.equal(n, 2);
  await app.snapshot();
  console.log("M02 M04 PASS", desktop.unexpected, desktop.errors);
  await writeFile(
    folder + "/map.json",
    JSON.stringify({ inside, second, n, calls: desktop.calls }, null, 2),
  );
} catch (e) {
  console.log(
    (await page.locator("body").innerText()).slice(-600),
    desktop.errors.slice(-3),
    desktop.calls.slice(-3),
  );
  await desktop.shot("map-failure");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
