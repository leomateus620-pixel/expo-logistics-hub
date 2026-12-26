// Warm and revisit all three private sheets in one signed-in browser session.
// Every infrastructure response, including the external technical update, uses PostgreSQL.
import assert from "node:assert/strict";
import { chromium, browserSession, origin, start } from "./browser-db.mjs";
import { contact } from "./service.mjs";
import { registerSource } from "./networks.mjs";

const base = origin + "/comissoes/infraestrutura";
const app = await start(process.env.T + "/registered.json");
const browser = await chromium.launch({ channel: "chrome" });

try {
  const session = await browserSession(browser, app.db, 1, {
    width: 1440,
    height: 920,
  });
  const page = session.page;
  const calls = [];
  let pulses = 0;
  page.on("response", (response) => {
    const request = response.request();
    if (!request.url().endsWith("/infra_read") || request.method() !== "POST")
      return;
    const body = request.postDataJSON();
    if (body.p_view === "revision" && response.ok()) pulses++;
    if (body.p_view !== "network_sheet") return;
    assert.equal(response.status(), 200);
    calls.push(body.p_filter.network + ":" + body.p_filter.drawing);
  });
  await page.goto(origin + "/portal");
  const parked = page.locator(
    '[data-infra-park="suspended"][inert] canvas[data-commercial-map-ready="true"]',
  );
  await parked.waitFor({ state: "attached", timeout: 75000 });
  assert.equal(await parked.isVisible(), false);
  assert.deepEqual([...calls].sort(), ["power:A0", "water:A0", "water:A2"]);
  console.log(
    "PASS Portal autorizado preparou a cena e as três plantas sem abrir a comissão.",
  );
  // Direct reload is a new document. Exercise menu navigation from a cold dashboard too.
  calls.length = 0;
  await page.goto(base + "/dashboard");
  const timeout = Date.now() + 45000;
  while (calls.length < 3 && Date.now() < timeout)
    await new Promise((resolve) => setTimeout(resolve, 100));
  const warm = ["power:A0", "water:A0", "water:A2"].sort();
  assert.deepEqual(
    [...calls].sort(),
    warm,
    "Three sheets must already be available at the dashboard",
  );
  assert.equal(await page.locator(".if-h-atlas").count(), 0);
  // Ordinary updates to the last-sync timestamp are not plan revisions.
  const afterWarm = pulses;
  await app.admin.cmd("open", { ...contact, location_hint: "TESTE-1" });
  const pulseDeadline = Date.now() + 18000;
  while (pulses < afterWarm + 2 && Date.now() < pulseDeadline)
    await new Promise((resolve) => setTimeout(resolve, 100));
  assert(
    pulses >= afterWarm + 2,
    "Did not observe two authorized revision checks",
  );
  assert.deepEqual(
    [...calls].sort(),
    warm,
    "A health poll refetched a technical sheet",
  );
  const go = (name) =>
    page.getByRole("link", { name, exact: true }).first().click();
  const water = async () => {
    await go("Água e hidrantes");
    const sheet = page.locator(".if-h-atlas");
    await sheet.getByRole("button", { name: "A0", exact: true }).click();
    await sheet.locator('g[data-code="hydrant-01"]').waitFor();
    await sheet.getByRole("button", { name: "A2", exact: true }).click();
    await sheet.locator('g[data-code="tap-001"]').waitFor();
  };
  const power = async () => {
    await go("Energia e pontos");
    await page
      .getByRole("button", { name: "Rede elétrica", exact: true })
      .click();
    await page
      .locator('.if-h-atlas g[data-code="transformer-ref-002"]')
      .waitFor();
  };
  await water();
  await power();
  await water();
  await power();
  assert.deepEqual(
    [...calls].sort(),
    warm,
    "Opening and revisiting the same edition fetched a sheet again",
  );

  const a = app.admin;
  const source = "transformer-ref-002";
  const host = "pole-ref-190";
  const original = await page
    .locator('.if-h-atlas [data-code="' + source + '"]')
    .getAttribute("transform");
  const pole = await registerSource(a, host);
  const equipment = await registerSource(a, source);
  const revision = (await a.read("base_revision")).data;
  await a.cmd("mount", {
    node_id: equipment.id,
    version: equipment.version,
    base_revision: revision,
    mode: "pole",
    pole_id: pole.id,
    height_m: 4,
    offset_m: 1,
    orientation_deg: 90,
    support: "Suporte de homologação",
    precision_note: "Medição de ensaio",
    reason: "Revisão externa de ensaio",
    confirmed: true,
  });
  await page.waitForFunction(
    ({ source, host, original }) => {
      const position = (id) =>
        document
          .querySelector('.if-h-atlas [data-code="' + id + '"]')
          ?.getAttribute("transform");
      return (
        !!position(source) &&
        position(source) !== original &&
        position(source) === position(host)
      );
    },
    { source, host, original },
    { timeout: 20000 },
  );
  assert(calls.filter((k) => k === "power:A0").length > 1);
  assert.equal(calls.filter((k) => k.startsWith("water:")).length, 2);
  // A new active revision invalidates the old technical placement even though
  // the commission has not written a new request or edited a technical record.
  await app.db`update public.map_projects set active_version=active_version+1
    where id=(select project_id from infra.contexts where id=${app.c})`;
  await page.waitForFunction(
    ({ source, original }) =>
      document
        .querySelector('.if-h-atlas [data-code="' + source + '"]')
        ?.getAttribute("transform") === original,
    { source, original },
    { timeout: 45000 },
  );
  // Warm queries stay outside the portal's persisted React Query cache.
  const leaked = await page.evaluate(() =>
    Object.entries(localStorage).some(
      ([key, value]) =>
        !key.includes("auth-token") &&
        (value.includes("pole-ref-190") || value.includes("hydrant-01")),
    ),
  );
  assert.equal(leaked, false);
  // This is the disposable test organization's active membership. The browser
  // still holds its session token, so only the live server-side guard can revoke it.
  const revoked = page.waitForResponse(
    (response) => {
      const request = response.request();
      return (
        request.method() === "POST" &&
        request.url().endsWith("/infra_read") &&
        request.postDataJSON().p_view === "revision" &&
        response.status() === 403
      );
    },
    { timeout: 18000 },
  );
  await app.db`update public.org_members set is_active=false where org_id=fake(102) and user_id=fake(1)`;
  await revoked;
  await page.locator(".if-h-atlas").waitFor({ state: "detached" });
  await page.goBack();
  await page.waitForFunction(() => !document.querySelector(".if-h-atlas"));
  assert.equal(await page.locator('g[data-code="hydrant-01"]').count(), 0);
  await session.ctx.close();
  console.log(
    "PASS três plantas aquecidas no painel, quatro aberturas sem nova transferência e atualização de montagem em outra sessão, expiração da montagem após revisão da base e descarte após revogação.",
  );
} finally {
  await browser.close();
  await app.close();
}
