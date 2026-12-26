// Optional QA-only packages (outside the application's package graph): axe-core, pngjs, jsqr.
import {
  chromium,
  webkit,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { contact } from "./service.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url);
const useKit = process.env.INFRA_LAYOUT_ENGINE === "webkit";
const survey = process.env.INFRA_LAYOUT_ALL === "1" && !useKit;
const prefix = useKit ? "webkit-" : survey ? "survey-" : "";
const app = await start(),
  browser = await (useKit
    ? webkit.launch()
    : chromium.launch({ channel: "chrome" }));
const root = origin + "/comissoes/infraestrutura";
const sizes = useKit
  ? [
      [375, 812],
      [390, 844],
    ]
  : [
      [320, 712],
      [360, 800],
      [375, 812],
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1366, 768],
      [1920, 1080],
    ];
const view = ([width, height]) => ({ width, height });
const button = (p, name) => p.getByRole("button", { name, exact: true });
const reports = [];
let active;
async function measure(p, name, axe = false) {
  await p.evaluate(() => document.fonts.ready);
  const result = await p.evaluate(() => {
    const app =
      document.querySelector(".infra.if-modal") ??
      document.querySelector(".infra");
    const visible = (el) =>
      el.getBoundingClientRect().width && el.getBoundingClientRect().height;
    const outside = [
      ...app.querySelectorAll("button,input,select,a,textarea,summary,legend"),
    ]
      .filter(
        (el) =>
          visible(el) &&
          (el.getBoundingClientRect().left < -1 ||
            el.getBoundingClientRect().right > innerWidth + 1),
      )
      .map(
        (el) =>
          el.tagName + " " + (el.getAttribute("aria-label") || el.innerText),
      );
    const under44 = [...app.querySelectorAll("button,input,select,a,summary")]
      .filter(
        (el) =>
          visible(el) &&
          Math.round(el.getBoundingClientRect().height) < 44 &&
          !el.matches("[type=checkbox],[type=radio]"),
      )
      .map(
        (el) =>
          el.tagName + " " + (el.getAttribute("aria-label") || el.innerText),
      );
    return {
      width: innerWidth,
      height: innerHeight,
      overflow: document.documentElement.scrollWidth - innerWidth,
      outside,
      under44,
    };
  });
  if (axe) {
    if (!(await p.evaluate(() => typeof window.axe === "object")))
      await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    result.violations = await p.evaluate(async () => {
      const context =
        document.querySelector(".infra.if-modal") ??
        document.querySelector(".infra");
      const r = await window.axe.run(context, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
      return r.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        targets: v.nodes.map((n) => n.target.join(" ")),
        message: v.nodes[0].failureSummary,
      }));
    });
  }
  reports.push({ page: name, ...result });
  console.log(
    name,
    result.width,
    "overflow",
    result.overflow,
    "outside",
    result.outside.length,
    "small",
    result.under44.length,
    "axe",
    result.violations?.map((x) => x.id) ?? "—",
  );
  return result;
}
try {
  const session = await browserSession(browser, app.db, 1, view(sizes[0])),
    p = session.page;
  active = session;
  // Authorized internal sessions can prewarm WebGL. The public intake form
  // must still be free of the renderer, its workers and models.
  const three = [],
    loaders = [];
  function record(req) {
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/headquartersPreparationResource.ts")) {
      loaders.push(path);
      return;
    }
    if (
      /(?:\/three(?:\.js|\.module\.js|\.core\.js|\/)|fiber\.js|CommercialMapCanvas|commercial-map\/components\/canvas|\/Park\.tsx|\.(?:glb|gltf|ktx2)$)/i.test(
        path,
      )
    )
      three.push(path);
  }

  for (let n = 1; n <= 5; n++) {
    const a = await app.admin.cmd("open", {
      ...contact,
      service: ["energy", "water", "maintenance", "sewage", "fault"][n - 1],
      location_hint: "TESTE-" + n,
    });
    if (n <= 3) await app.admin.cmd("queue", a);
  }
  await p.goto(root);
  await p.getByText("Próximos atendimentos").waitFor();
  for (const size of sizes) {
    const width = size[0];
    await p.setViewportSize(view(size));
    await p.waitForFunction(
      () => !document.querySelector(".infra [aria-busy=true]"),
    );
    assert.equal(
      await p
        .locator('.workers-launcher-button,[aria-label="Abrir Fenasoja AI"]')
        .count(),
      0,
    );
    await p.waitForTimeout(160);
    const m = await measure(p, "dashboard", [375, 1366].includes(width));
    await session.shot(prefix + "painel-" + width);
    if (m.width === 375) {
      assert(await button(p, "Nova demanda").isVisible());
      assert((await button(p, "Nova demanda").boundingBox()).y < 580);
      await button(p, "Nova demanda").click();
      await p.getByRole("dialog").waitFor();
      await measure(p, "demanda-modal", true);
      await session.shot(prefix + "nova-demanda");
      await p.keyboard.press("Escape");
      await p.getByRole("dialog").waitFor({ state: "hidden" });
    }
  }
  if (!useKit) {
    await p.setViewportSize({ width: 1366, height: 800 });
    await button(p, "QR do formulário").focus();
    await p.keyboard.press("Enter");
    const modal = p.getByRole("dialog");
    const image = modal.locator("img");
    await image.waitFor();
    await session.shot("qr");
    const pixels = require("pngjs").PNG.sync.read(
      Buffer.from((await image.getAttribute("src")).split(",")[1], "base64"),
    );
    const code = require("jsqr")(
      new Uint8ClampedArray(pixels.data),
      pixels.width,
      pixels.height,
    );
    assert.equal(code.data, origin + "/infra/solicitar");
    await p.keyboard.press("Escape");
    await p.waitForFunction(
      () =>
        document.activeElement?.getAttribute("aria-label") ===
          "QR do formulário" ||
        document.activeElement?.innerText?.includes("QR do formulário"),
    );
    console.log("PASS local QR decode and keyboard focus return");
    await p.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    await measure(p, "dashboard-zoom-200");
    await session.shot("ampliado-200");
    await p.evaluate(() => (document.documentElement.style.fontSize = ""));
  }
  await p.goto(root + "/demandas");
  await p
    .getByText(/Fila de atendimento/)
    .first()
    .waitFor();
  await p.locator("button.if-ticket").first().waitFor();
  for (const size of sizes) {
    const width = size[0];
    await p.setViewportSize(view(size));
    await p.waitForTimeout(190);
    await measure(p, "demandas", [375, 1366].includes(width));
    if ([375, 768, 1366].includes(width))
      await session.shot(prefix + "fila-" + width);
    if (width === 375) {
      await p.locator("button.if-ticket").first().click();
      await p
        .getByRole("dialog")
        .getByRole("link", { name: "Abrir ficha completa" })
        .waitFor();
      await measure(p, "ficha-rápida", true);
      await session.shot(prefix + "ficha-rapida");
      await p.keyboard.press("Escape");
      await p.getByRole("dialog").waitFor({ state: "hidden" });
    }
  }
  assert.deepEqual(session.errors, []);
  assert.deepEqual(session.unexpected, []);
  if (
    survey ||
    process.env.INFRA_LAYOUT_FOCUS ||
    process.env.INFRA_LAYOUT_ROUTES
  ) {
    const routes =
      process.env.INFRA_LAYOUT_ROUTES?.split(",") ??
      (process.env.INFRA_LAYOUT_FOCUS
        ? [
            "equipes",
            "materiais",
            "materiais?estado=orders",
            "materiais?estado=loans",
            "materiais?estado=collection",
            "dashboard?foco=recursos",
          ]
        : [
            "dashboard?foco=obras",
            "dashboard?foco=recursos",
            "equipes",
            "obras",
            "avanco-fisico",
            "fornecedores",
            ...[
              "stock",
              "depots",
              "assets",
              "counts",
              "movements",
              "requests",
              "orders",
              "forecast",
              "loans",
              "collection",
            ].map((name) => "materiais?estado=" + name),
            ...["sites", "food", "meters", "net", "readings"].map(
              (name) => "energia?estado=" + name,
            ),
            "hidraulica",
            "hidraulica?estado=notices",
            "seguranca-do-trabalho",
            "oficios",
            "anexos",
            "relatorios",
            "relatorios?estado=history",
          ]);
    async function inspect(route) {
      await p.locator(".infra h1").first().waitFor();
      await p.waitForFunction(
        () => !document.querySelector(".infra [aria-busy=true]"),
      );
      assert.equal(
        await p.getByText("Não foi possível abrir esta área").count(),
        0,
      );
      for (const size of sizes) {
        await p.setViewportSize(view(size));
        await p.waitForTimeout(115);
        const result = await measure(
          p,
          route,
          size[0] === 375 || size[0] === 1366,
        );
        if (
          result.violations?.length ||
          result.outside.length ||
          result.overflow ||
          result.under44.length
        )
          await session.shot(
            prefix +
              "verificar-" +
              route.replace(/[^a-z0-9]+/g, "-") +
              "-" +
              size[0],
          );
      }
    }
    for (const route of routes) {
      await p.goto(root + "/" + route);
      await inspect(route);
      if (route === "seguranca-do-trabalho") {
        for (const name of ["Prestadores", "Matrizes", "Inspeções"]) {
          await p
            .locator(".if-safety-tabs")
            .getByRole("button", { name, exact: true })
            .click();
          await inspect(route + "/" + name);
        }
      }
    }
    assert.deepEqual(session.errors, []);
    assert.deepEqual(session.unexpected, []);
  }
  assert.equal(
    await p.locator("[data-infra-park=active], .if-park-actions").count(),
    0,
  );
  const guest = await browserSession(browser, app.db, 0, view([375, 812]));
  active = guest;
  const u = guest.page;
  u.on("request", record);
  await u.goto(origin + "/infra/solicitar");
  await button(u, "Ligação de energia").waitFor();
  await measure(u, "solicitar", true);
  await button(u, "Ligação de energia").click();
  await button(u, "Continuar").click();
  await measure(u, "local", true);
  await u.locator("[name=location_hint]").fill("TESTE-1");
  await button(u, "Continuar").click();
  await measure(u, "contato", true);
  assert.deepEqual(guest.errors, []);
  assert.deepEqual(guest.unexpected, []);
  console.log(
    "router worker factory",
    loaders.length,
    "actual 3D downloads",
    three,
  );
  assert.deepEqual(three, []);
  await app.snapshot();
  assert.deepEqual(
    reports
      .filter(
        (r) =>
          r.overflow ||
          r.outside.length ||
          r.under44.length ||
          r.violations?.length,
      )
      .map((r) => [r.page, r.width]),
    [],
  );
  console.log(
    "PASS layout, scoped axe, touch targets and public page without 3D",
  );
} catch (e) {
  if (active) await active.shot(prefix + "falha-layout");
  throw e;
} finally {
  await writeFile(
    folder + "/" + prefix + "layout.json",
    JSON.stringify(reports, null, 2),
  );
  await browser.close();
  await app.close();
}
