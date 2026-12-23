import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  browserSession,
  origin,
  folder,
  start,
} from "./browser-db.mjs";
import { prepare } from "./room-data.mjs";
const route = [
  "dashboard",
  "mapa-da-infraestrutura",
  "demandas",
  "equipes",
  "obras",
  "materiais",
  "fornecedores",
  "avanco-fisico",
  "energia",
  "hidraulica",
  "seguranca-do-trabalho",
  "oficios",
  "anexos",
  "relatorios",
];
const chosen = process.env.INFRA_MENUS?.split(",") ?? route;
const app = await start(
  process.env.INFRA_NAV_INVENTORY || process.env.T + "/inventory.json",
);
const browser = await chromium.launch({ channel: "chrome" });
const users = await Promise.all(
  [
    { width: 1440, height: 920 },
    { width: 390, height: 844 },
  ].map((size) => browserSession(browser, app.db, 1, size)),
);
async function shoot(session, k, mobile) {
  const p = session.page;
  await p.goto(origin + "/comissoes/infraestrutura/" + k + "?edicao=2028");
  if (k === "mapa-da-infraestrutura") {
    await p.waitForFunction(
      () =>
        document.querySelector("canvas[data-commercial-map-ready=true]") &&
        !document.querySelector("[data-map-boot]"),
      null,
      { timeout: 95000 },
    );
    await p.waitForTimeout(2700);
  } else {
    await p.locator(".infra h1").first().waitFor({ timeout: 15000 });
    await p.waitForFunction(
      () => !document.querySelector(".infra [aria-busy=true]"),
    );
    await p.waitForTimeout(540);
  }
  await p.evaluate(() => document.fonts.ready);
  if (k === "dashboard" && process.env.INFRA_ROOM_PEAK === "1") {
    const count = await p
      .locator('.infra a[data-state="unassigned"] b')
      .innerText();
    const toggle = p.getByRole("button", { name: "Por serviço", exact: true });
    if (mobile) {
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      await toggle.click();
    }
    await p.locator(".if-ready-footer nav").waitFor();
    const services = await p
      .locator(".if-ready-footer a strong")
      .allTextContents();
    assert(services.length > 3, "pico com mais de três serviços na fila");
    assert.equal(
      services.reduce((sum, n) => sum + Number(n), 0),
      Number(count),
      "todas as demandas sem equipe devem aparecer no total por serviço",
    );
    assert.equal(await p.locator(".if-next-line").count(), 3);
    if (mobile) {
      await session.shot("m-servicos");
      await toggle.click();
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      await p.evaluate(() => window.scrollTo(0, 0));
    }
  }
  await session.shot((mobile ? "m-" : "") + k);
  if (k === "equipes" && process.env.INFRA_FINDER)
    await (await import("./experience-header.mjs")).header(session, mobile);
  console.log(
    k,
    mobile ? "mobile" : "desk",
    await p
      .locator(".infra h1")
      .first()
      .innerText({ timeout: 200 })
      .catch(() => ""),
    session.errors.length,
  );
}
try {
  await prepare(app);
  if (process.env.INFRA_ROOM_PEAK === "1")
    await (await import("./experience-room.mjs")).rush(app);
  for (const k of route.filter(
    (k) => chosen.includes(k) && k !== "mapa-da-infraestrutura",
  ))
    await Promise.all(
      users.map((s, i) =>
        shoot(s, k, i).catch(async (e) => {
          console.error(
            k,
            e.message.slice(0, 150),
            (await s.page.locator("body").innerText()).slice(-500),
            s.errors.slice(-2),
            s.unexpected.slice(-2),
          );
          process.exitCode = 1;
        }),
      ),
    );
  if (chosen.includes("mapa-da-infraestrutura"))
    for (const [i, u] of users.entries())
      await shoot(u, "mapa-da-infraestrutura", i);
  await app.snapshot();
  await writeFile(
    folder + "/menus.json",
    JSON.stringify(
      users.map((s) => ({
        calls: s.calls,
        errors: s.errors,
        unexpected: s.unexpected,
      })),
      null,
      2,
    ),
  );
} finally {
  await browser.close();
  await app.close();
}
