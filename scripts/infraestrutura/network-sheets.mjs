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
import { mount, registerSource } from "./networks.mjs";

const app = await start(process.env.T + "/registered.json");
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
  assert.equal(hydraulic.photo_parcel, null);
  assert.deepEqual(hydraulic.routes, originalWater.routes);
  assert.deepEqual(
    hydraulic.points,
    originalWater.points.filter((p) => p.network !== "power"),
  );
  assert(hydraulic.frame.length > 0);
  assert(
    hydraulic.frame.every((p) => Object.keys(p).sort().join() === "rings,type"),
  );
  const previous = originalWater.points.filter((p) => p.kind === "transformer");
  assert.equal(previous.length, 20);
  assert.equal(previous.filter((p) => !p.support).length, 5);
  const before = (await a.read("network_sheet", power)).data;
  const declared = before.points.filter((p) => p.kind === "transformer");
  const dual = [
    "002",
    "003",
    "004",
    "005",
    "006",
    "007",
    "013",
    "014",
    "015",
    "016",
    "017",
    "019",
    "020",
  ];
  assert.deepEqual(
    declared.map((p) => p.code).sort(),
    dual.map((n) => "transformer-ref-" + n),
  );
  for (const p of declared) {
    assert.deepEqual(p.xz, previous.find((row) => row.code === p.code).xz);
    assert.equal(p.support, undefined);
    assert(
      hydraulic.points.some(
        (h) => h.code === p.co_located_hydrant && h.kind === "hydrant",
      ),
    );
  }
  assert.equal(before.mounts.length, 0);
  assert.equal(
    declared.filter((p) => !previous.find((row) => row.code === p.code).support)
      .length,
    2,
  );
  const archive = (
    await a.read("network_sheet", { ...power, historical: true })
  ).data;
  assert.equal(archive.points.length, 7);
  assert(
    archive.points.every((p) => !declared.some((item) => item.code === p.code)),
  );
  assert(
    archive.points.every(
      (p) =>
        p.historical &&
        !p.support &&
        p.xz.join(",") ===
          previous.find((item) => item.code === p.code).xz.join(","),
    ),
  );
  assert.equal(archive.photo_parcel, null);
  assert.equal(
    (await a.read("networks", { source: "plan", kind: "transformer" })).data
      .total,
    13,
  );
  const ordinarySource = (
    await a.read("networks", {
      source: "plan",
      source_id: "transformer-ref-020",
    })
  ).data.rows[0];
  assert.equal(ordinarySource.co_located_hydrant, "hydrant-13");
  assert.equal(ordinarySource.historical, false);
  assert.equal(ordinarySource.display_support, null);
  assert.equal(
    (
      await a.read("network_sheet", {
        ...power,
        source_id: "transformer-ref-001",
      })
    ).data.historical,
    true,
  );
  await mount(a);
  const electric = (await a.read("network_sheet", power)).data;
  assert.deepEqual(electric.mounts.map((x) => x.mount.mode).sort(), [
    "facade",
    "ground",
    "pole",
  ]);
  assert.equal(electric.points.filter((p) => p.kind === "pole").length, 406);
  assert.equal(
    electric.points.filter((p) => p.kind === "transformer").length,
    13,
  );
  assert.equal(
    (
      await a.read("networks", {
        source: "plan",
        network: "power",
        kind: "transformer",
      })
    ).data.total,
    13,
  );
  const past = (
    await a.read("networks", {
      source: "plan",
      network: "power",
      historical: true,
      limit: 100,
    })
  ).data;
  assert.equal(past.total, 7);
  assert(
    past.rows.every(
      (p) =>
        p.historical &&
        p.cad_layer.includes("HIDR") &&
        !p.display_support &&
        !p.label.includes("Transformador"),
    ),
  );
  assert(electric.photo_parcel?.length >= 3);
  assert.deepEqual(electric.routes, []);
  assert.equal(
    electric.points.filter(
      (p) => p.kind === "transformer" && p.co_located_hydrant,
    ).length,
    13,
  );
  // The next plan release invalidates measurements, not the commission's source
  // identification. Roll the simulation back so the browser sees the approved mounts.
  const restored = new Error("rollback temporary revision");
  await assert.rejects(
    app.db.begin(async (tx) => {
      await tx`update public.map_projects set active_version=active_version+1
      where id=(select project_id from infra.contexts where id=${app.c})`;
      const [stale] =
        await tx`select infra.network_sheet(${app.c},${tx.json(power)}) as sheet`;
      assert.equal(stale.sheet.mounts.length, 0);
      assert(
        stale.sheet.points.some(
          (p) =>
            p.code === "transformer-ref-002" &&
            p.co_located_hydrant === "hydrant-01",
        ),
      );
      assert.equal(
        stale.sheet.points.filter((p) => p.kind === "transformer").length,
        13,
      );
      throw restored;
    }),
    (error) => error === restored,
  );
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
        assert.equal(
          await card
            .locator('[data-code="exporural-r34-transformer-assembly"]')
            .count(),
          1,
        );
        await card
          .getByRole("button", {
            name: "Localizar transformador da Exporural no mapa 3D",
          })
          .waitFor();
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
      if (network === "power") {
        await page
          .getByRole("button", { name: "Referências antigas", exact: true })
          .click();
        const history = page.getByRole("region", {
          name: "Planta A3 · histórico",
          exact: true,
        });
        await history
          .locator("g[data-code] use[href$=legacy]")
          .first()
          .waitFor();
        assert.equal(
          await history.locator('g[data-code^="transformer-ref-"]').count(),
          7,
        );
        await session.shot("planta-power-historico-" + viewport.width);
        const results = page.locator(".if-h-results");
        await results
          .getByRole("heading", { name: /Referências antigas/ })
          .waitFor();
        const first = results.locator("article").first();
        const target = new URL(
          await first.getByRole("link", { name: /Mapa/ }).getAttribute("href"),
          origin,
        );
        assert.equal(target.searchParams.get("camada"), "legacy");
        await page
          .getByRole("button", { name: "Planta original", exact: true })
          .click();
        await card.getByRole("button", { name: "Expandir planta" }).waitFor();
        await card
          .getByRole("button", {
            name: "Localizar transformador da Exporural no mapa 3D",
          })
          .click();
        await page.waitForURL(/mapa-da-infraestrutura/);
        assert.equal(
          new URL(page.url()).searchParams.get("fonte"),
          "exporural-r34-transformer-assembly",
        );
      }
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
  // One individually documented exception must keep its hydraulic origin.
  const exception = await registerSource(a, "transformer-ref-001");
  await a.cmd("mount", {
    node_id: exception.id,
    version: exception.version,
    mode: "ground",
    confirmed: true,
    base_revision: (await a.read("base_revision")).data,
    precision_note: "Equipamento identificado no ensaio isolado",
    reason: "Verificação técnica de homologação",
    field_x: 1,
    field_z: 2,
  });
  const changed = (await a.read("network_sheet", power)).data;
  assert.equal(
    changed.points.filter((p) => p.kind === "transformer").length,
    14,
  );
  assert(
    changed.mounts.some(
      (p) => p.code === "transformer-ref-001" && p.mount.mode === "ground",
    ),
  );
  assert.equal(
    (await a.read("network_sheet", { ...power, historical: true })).data.points
      .length,
    6,
  );
  const checked = (await a.read("networks", { id: exception.id })).data.source;
  assert.equal(checked.historical, false);
  assert.equal(checked.mount_reviewed, true);
  assert.equal(checked.co_located_hydrant, null);
  assert(checked.cad_layer.includes("HIDR"));
  assert(!checked.display_support);
} finally {
  await browser.close();
  await app.close();
}
