import assert from "node:assert/strict";
import { chromium, start, browserSession, origin } from "./browser-db.mjs";
import { rosterFixture } from "./field-roster.mjs";
import { uuid } from "./local-db.mjs";

const app = await start(undefined, rosterFixture);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const desk = await browserSession(browser, app.db, 1, {
    width: 1366,
    height: 850,
  });
  const page = desk.page;
  const path = origin + "/comissoes/infraestrutura/equipes";
  const create = (p) =>
    p.getByRole("button", { name: "Nova equipe", exact: true });
  await page.goto(path);
  await create(page).click();
  const modal = page.getByRole("dialog");
  const lead = modal.getByRole("combobox", {
    name: "Responsável",
    exact: true,
  });
  await lead.waitFor();
  assert.deepEqual(
    await lead
      .locator("option")
      .evaluateAll((opts) => opts.map((o) => o.value)),
    ["", uuid(302), uuid(907), uuid(310), "external"],
  );
  assert.equal(
    await modal.getByText("Voluntário 3", { exact: true }).count(),
    0,
  );
  await desk.shot("equipes-selecao-comissao");
  await lead.selectOption("external");
  await modal.locator('[name="name"]').fill("Apoio de chegada");
  await modal.locator('[name="external_lead"]').fill("Responsável de apoio");
  await modal.locator('[name="specialty"]').selectOption("all");
  await modal.locator('[name="starts_at"]').fill("2028-04-01T08:00");
  await modal.locator('[name="ends_at"]').fill("2028-04-01T12:00");
  await modal.getByRole("checkbox", { name: "Voluntária sem conta" }).check();
  await modal.getByText("Incluir apoio externo").click();
  await modal
    .locator('[name="guest_names"]')
    .fill("Apoio no pavilhão\nApoio no portão");
  await create(modal).click();
  await modal.waitFor({ state: "hidden" });
  await page.reload();
  const crew = page
    .getByRole("article")
    .filter({ hasText: "Apoio de chegada" });
  await crew.waitFor();
  assert.match(await crew.innerText(), /Responsável de apoio/);
  assert.match(await crew.innerText(), /Apoio no pavilhão/);
  assert.match(await crew.innerText(), /Voluntária sem conta/);
  await app.snapshot();

  await app.db`update commission_responsibles set active=false where commission_id in (fake(103),fake(104))`;
  const mobile = await browserSession(browser, app.db, 1);
  await mobile.page.goto(path);
  await create(mobile.page).click();
  const dialog = mobile.page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: /Responsável externo/ }).waitFor();
  assert.equal(await dialog.locator('[name="lead_choice"]').count(), 0);
  assert.equal(
    await dialog.getByText("Voluntário 3", { exact: true }).count(),
    0,
  );
  await mobile.shot("equipes-celular-sem-vinculos");
  await mobile.page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await mobile.page.waitForFunction(
    () => document.activeElement?.textContent?.trim() === "Nova equipe",
    undefined,
    { timeout: 2000 },
  );
  console.log(
    "PASS desktop commission picker, typed external lead and support saved through UI/PostgREST, reload, 375px empty commission and keyboard dismissal",
  );
} finally {
  await browser.close();
  await app.close();
}
