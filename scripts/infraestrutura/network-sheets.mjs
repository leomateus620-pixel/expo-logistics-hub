// Test both sheets through their real routes and the local PostgreSQL gateway.
import assert from "node:assert/strict";
import {
  chromium,
  webkit,
  start,
  browserSession,
  origin,
} from "./browser-db.mjs";

import { actor } from "./local-db.mjs";
import { mount } from "./networks.mjs";

const app = await start(process.env.T + "/inventory.json");
const isWebKit = process.env.INFRA_LAYOUT_ENGINE === "webkit";
const browser = await (isWebKit
  ? webkit.launch()
  : chromium.launch({ channel: "chrome" }));
try {
  const a = app.admin;
  for (const user of [0, 3, 5]) {
    await assert.rejects(
      actor(app.db, user, app.c).read("network_sheet", {
        drawing: "A0",
        network: "water",
      }),
      { code: "42501" },
    );
  }
  const water = { network: "water", drawing: "A0" };
  const power = { network: "power", drawing: "A0" };
  const originalWater = (await a.read("atlas", { drawing: "A0" })).data;
  const hydraulic = (await a.read("network_sheet", water)).data;
  assert.deepEqual(hydraulic.routes, originalWater.routes);
  assert.deepEqual(
    hydraulic.points,
    originalWater.points.filter((p) => p.network !== "power"),
  );
  assert(hydraulic.frame.length > 0);
  assert(
    hydraulic.frame.every((p) => Object.keys(p).sort().join() === "rings,type"),
  );
  await mount(a);
  const electric = (await a.read("network_sheet", power)).data;
  assert.deepEqual(electric.mounts.map((x) => x.mount.mode).sort(), [
    "facade",
    "ground",
    "pole",
    "unconfirmed",
  ]);

  assert.equal(electric.points.filter((p) => p.kind === "pole").length, 406);
  assert.equal(
    electric.points.filter((p) => p.kind === "transformer").length,
    20,
  );
  assert.deepEqual(electric.routes, []);
  await assert.rejects(() =>
    a.read("network_sheet", { ...power, drawing: "A2" }),
  );
  for (const viewport of [
    { width: 1440, height: 920 },
    { width: 375, height: 812 },
  ]) {
    const session = await browserSession(browser, app.db, 1, viewport);
    const page = session.page;
    for (const [network, route] of [
      ["water", "hidraulica"],
      ["power", "energia?estado=net"],
    ]) {
      await page.goto(origin + "/comissoes/infraestrutura/" + route);
      const card = page.getByRole("region", {
        name: network === "power" ? "Planta A0 + A3" : "Planta A0",
        exact: true,
      });
      await card
        .getByRole("button", { name: "Expandir planta" })
        .waitFor({ timeout: 25000 });
      assert(await card.locator(".if-plan-base path").count());
      if (network === "power") {
        await card.locator("path.if-plan-wires[d^=M]").waitFor();
        const position = (code) =>
          card.locator('[data-code="' + code + '"]').getAttribute("transform");
        assert.equal(
          await position("transformer-ref-002"),
          await position("pole-ref-190"),
        );
        const extent = await card
          .locator("path.if-plan-wires")
          .getAttribute("d");
        assert(extent && !extent.includes("NaN"));
      }
      assert.match(
        await card.getByRole("link", { name: "Ver mapa" }).getAttribute("href"),
        new RegExp(
          "origem=" + (network === "power" ? "energia" : "hidraulica"),
        ),
      );
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      await session.shot("planta-" + network + "-" + viewport.width);
      const trigger = card.getByRole("button", { name: "Expandir planta" });
      await trigger.click();
      const dialog = page.getByRole("dialog"),
        svg = dialog.locator(".if-h-plot svg");
      await svg.waitFor();
      const base = await svg.getAttribute("viewBox");
      await dialog.getByRole("button", { name: "Aumentar zoom" }).click();
      const closer = await svg.getAttribute("viewBox");
      assert.notEqual(closer, base);
      const rect = await svg.boundingBox();
      const midX = rect.x + rect.width / 2,
        midY = rect.y + rect.height / 2;
      await page.mouse.move(midX, midY);
      await page.mouse.down();
      await page.mouse.move(midX + 34, midY + 18, { steps: 4 });
      await page.mouse.up();
      assert.notEqual(await svg.getAttribute("viewBox"), closer);
      await dialog.getByRole("button", { name: "Enquadrar planta" }).click();
      await dialog.getByRole("button", { name: "Aumentar zoom" }).click();
      const canvas = dialog.getByRole("button", { name: /Planta ampliada/ });
      await canvas.focus();
      await page.keyboard.press("Shift+ArrowLeft");
      assert.notEqual(await svg.getAttribute("viewBox"), closer);
      await session.shot("planta-" + network + "-ampliada-" + viewport.width);
      await dialog.getByRole("button", { name: "Enquadrar planta" }).click();
      assert.equal(await svg.getAttribute("viewBox"), base);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await card.locator(".if-plan-expand:focus").waitFor();
      if (network === "water") {
        await card.getByRole("button", { name: "A2", exact: true }).click();
        const extra = page.getByRole("region", {
          name: "Planta A2",
          exact: true,
        });
        await extra.getByRole("button", { name: "Expandir planta" }).waitFor();
        assert.equal(
          await extra.locator("g[data-code] polyline:nth-child(2)").count(),
          246,
        );
        assert.match(
          await extra
            .getByRole("link", { name: "Ver mapa" })
            .getAttribute("href"),
          /camada=secondary/,
        );
      }
    }
    assert.deepEqual(session.errors, []);
    console.log(
      "Plantas, ampliação, foco e navegação validados em",
      viewport.width,
      "px",
    );
    await session.ctx.close();
  }
} finally {
  await browser.close();
  await app.close();
}
