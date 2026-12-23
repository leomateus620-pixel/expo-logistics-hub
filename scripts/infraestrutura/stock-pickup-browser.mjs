// Real inventory calls through isolated PostgREST. The external portal and
// messaging services stay in the browser-db test harness, never production.
import assert from "node:assert/strict";
import { browserSession, chromium, origin, start } from "./browser-db.mjs";
import { address, meter, reason, confirmed } from "./stock-setup.mjs";
import { reconciled, stockAt } from "./stock-flow.mjs";

const app = await start();
const a = app.admin;
let browser;
try {
  const first = (
    await a.cmd("depot", { ...address, code: "A", label: "Almoxarifado A" })
  ).id;
  const second = (
    await a.cmd("depot", { ...address, code: "B", label: "Depósito B" })
  ).id;
  const item_id = (await a.cmd("item", meter)).id;
  const asset_id = (
    await a.cmd("asset", {
      item_id,
      depot_id: first,
      code: "MED-01",
      serial: "ENSAIO-01",
      condition: "fit",
      ...confirmed,
    })
  ).id;
  const data = { item_id, asset_id, depot_id: first, quantity: 1, reason };
  const [{ end, later }] =
    await app.db`select (now()+interval '4 hours')::text as end,
    (now()+interval '6 hours')::text as later`;
  const reservation_id = (await a.cmd("reserve", { ...data, ends_at: end })).id;
  const booking = await a.cmd("reserve", {
    ...data,
    starts_at: end,
    ends_at: later,
  });
  const [{ location_id }] =
    await app.db`select id location_id from infra.locations where context_id=${app.c} order by id limit 1`;
  const field = await a.cmd("move", {
    ...data,
    mode: "field",
    custodian: "Conferência",
    location_id,
    reservation_id,
  });
  await a.cmd("collect", {
    id: field.id,
    depot_id: second,
    condition: "fit",
    quantity: 1,
    ...confirmed,
  });

  browser = await chromium.launch({ channel: "chrome" });
  const url =
    origin +
    "/comissoes/infraestrutura/materiais?estado=assets&tipo=ativo&id=" +
    asset_id;
  const phone = await browserSession(browser, app.db, 1);
  const action = "Transferir para retirada";
  const button = (node) =>
    node.getByRole("button", { name: action, exact: true });
  const checkWidth = async (page) => {
    const excess = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert.ok(excess <= 1, "Horizontal overflow: " + excess);
  };
  const openHolds = async (page) => {
    const label = page.locator("summary").filter({ hasText: "Reservas · 1" });
    await label.waitFor();
    if (!(await label.evaluate((node) => node.closest("details").open)))
      await label.click();
    await page.getByText("Apto · Reservado", { exact: true }).waitFor();
    await page
      .getByText("Retirada · Almoxarifado A", { exact: true })
      .waitFor();
  };
  const p = phone.page;
  await p.goto(url);
  await openHolds(p);
  await p.getByText("Agora em Depósito B", { exact: true }).waitFor();
  await checkWidth(p);
  await button(p).scrollIntoViewIfNeeded();
  await phone.shot("stock-retirada-antes-375");
  await button(p).click();
  const dialog = p.getByRole("dialog");
  await dialog
    .locator('[name="reason"]')
    .fill("Entrega no endereço de retirada");
  await dialog.locator('[name="confirmed"]').check();
  await checkWidth(p);
  await phone.shot("stock-retirada-confirmar-375");
  await button(dialog).click();
  await dialog.waitFor({ state: "hidden" });
  await button(p).waitFor({ state: "hidden" });
  await p.reload();
  await p
    .getByText("No depósito · Almoxarifado A", { exact: true })
    .first()
    .waitFor();

  const desk = await browserSession(browser, app.db, 1, {
    width: 1366,
    height: 900,
  });
  await desk.page.goto(url);
  await openHolds(desk.page);
  assert.equal(await button(desk.page).count(), 0);
  await checkWidth(desk.page);
  await desk.shot("stock-retirada-depois-1366");
  const row = await stockAt(a, item_id);
  assert.deepEqual([row.free, row.reserved], [0, 1]);
  assert.equal(row.reservations[0].id, booking.id);
  assert.equal(row.reservations[0].current_depot_id, first);
  assert.equal(row.reservations[0].needs_transfer, false);
  assert.equal(phone.calls.filter((x) => x.action === "transfer").length, 1);
  for (const session of [phone, desk]) {
    assert.deepEqual(session.errors, []);
    assert.deepEqual(session.unexpected, []);
  }
  console.log(
    "PASS mobile transfer for pickup, one committed action, reload, independent desktop session, reservation preserved",
  );
  await reconciled(app.db);
  await app.snapshot();
} finally {
  await browser?.close();
  await app.close();
}
