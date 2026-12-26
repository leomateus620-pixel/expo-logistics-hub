import assert from "node:assert/strict";
import { browserSession, chromium, origin, start } from "./browser-db.mjs";
import { installPrivatePlan } from "./local-db.mjs";
import { inspect } from "./map-inspect.mjs";

// Reproduce a deployed schema before and after the private A0 import, with the
// same authenticated tab open throughout. The app calls real RPCs in both states.
const app = await start(process.env.T + "/registered.json", undefined, {
  installPlan: false,
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const { page, errors } = await browserSession(browser, app.db, 1);
  const ready = await inspect(page);
  await page.goto(
    origin +
      "/comissoes/infraestrutura/mapa-da-infraestrutura?edicao=2028&origem=hidraulica",
  );
  const empty = page.getByText("A planta das redes ainda não foi carregada", {
    exact: false,
  });
  await empty.waitFor({ timeout: 60_000 });
  await ready();
  const scene = await page.evaluate(() => window.root().scene.uuid);
  assert.equal(await installPrivatePlan(app.db), "registered");
  assert.equal(await installPrivatePlan(app.db), "preserved");
  // React Query treats returning to a visible document as regaining focus.
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange")),
  );
  await empty.waitFor({ state: "detached" });
  await page
    .getByRole("button", { name: "Rede elétrica", exact: true })
    .click();
  await page.waitForFunction(
    () =>
      window.root()?.scene.getObjectByName("postes-infraestrutura-eletrica")
        ?.count === 406,
  );
  assert.equal(await page.evaluate(() => window.root().scene.uuid), scene);
  assert.deepEqual(errors, []);
  console.log(
    "PASS instalação privada, reimportação idempotente e recuperação do atlas na cena aberta.",
  );
} finally {
  await browser.close();
  await app.close();
}
