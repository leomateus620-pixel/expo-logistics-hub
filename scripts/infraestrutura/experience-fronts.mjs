import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import {
  browserSession,
  chromium,
  webkit,
  origin,
  start,
  folder,
} from "./browser-db.mjs";
import { prepare } from "./room-data.mjs";
const require = createRequire(import.meta.url);
const app = await start(
  process.env.INFRA_NAV_INVENTORY ?? process.env.T + "/registered.json",
);
const url = origin + "/comissoes/infraestrutura/";
const report = [];
const engine =
  process.env.INFRA_LAYOUT_ENGINE === "webkit" ? "webkit" : "chrome";
const chrome = engine === "chrome";
const browser = chrome
  ? await chromium.launch({ channel: "chrome" })
  : await webkit.launch();
const s = await browserSession(browser, app.db, 1, {
  width: 1366,
  height: 800,
});
const p = s.page;
p.setDefaultTimeout(20000);
async function checks(name, width) {
  const height =
    width <= 390 ? 812 : width < 900 ? 1024 : width === 1920 ? 1080 : 900;
  await p.setViewportSize({ width, height });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(135);
  const check = await p.evaluate(() => {
    const shown = [
      ...document.querySelectorAll(
        ".infra :is(button,input,a,summary,select,textarea)",
      ),
    ].filter(
      (x) =>
        x.getBoundingClientRect().width && x.getBoundingClientRect().height,
    );
    const clipped = shown.filter(
      (x) =>
        x.getBoundingClientRect().left < -1 ||
        x.getBoundingClientRect().right > innerWidth + 1,
    );
    const out =
      document.documentElement.scrollWidth > innerWidth
        ? [...document.querySelectorAll("body *")]
            .map((x) => [
              x.tagName,
              String(x.className).slice(0, 60),
              x.getBoundingClientRect().right,
              x.scrollWidth - x.clientWidth,
              x.getBoundingClientRect().left + x.scrollWidth,
            ])
            .filter((a) => a[2] > innerWidth + 0.5 || a[4] > innerWidth + 0.5)
            .slice(-12)
        : [];
    return {
      out,
      overflow: document.documentElement.scrollWidth - innerWidth,
      clipped: clipped.map((x) => x.innerText || x.ariaLabel || x.tagName),
    };
  });
  if ([1366, 375].includes(width)) {
    if (!(await p.evaluate(() => window.axe != null)))
      await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    check.axe = await p.evaluate(async () => {
      const result = await window.axe.run(document.querySelector(".infra"), {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
      return result.violations.map((x) => [
        x.id,
        x.nodes.slice(0, 4).map((y) => [y.target, y.failureSummary]),
      ]);
    });
    await s.shot(engine + "-" + name + "-" + width);
  }
  report.push({ name, width, ...check });
  if (check.clipped.length || check.overflow || check.axe?.length)
    console.log(name, width, JSON.stringify(check).slice(0, 850));
}
try {
  const { front } = await prepare(app);
  for (const [key, path, loaded] of [
    ["painel", "dashboard?foco=obras", ".if-front-entry"],
    ["carteira", "obras", ".if-wk"],
    ["avanco", "avanco-fisico", ".if-wk"],
    ["ficha", "obras/" + front.id, ".if-front-readout"],
  ]) {
    await p.goto(url + path);
    await p.locator(loaded).first().waitFor();
    await p.waitForFunction(
      () => !document.querySelector(".infra [aria-busy=true]"),
    );
    const main = await p.locator(".infra").innerText();
    assert(main.includes("73%"), main.slice(0, 120));
    assert(main.includes("270"), main.slice(0, 120));
    for (const width of chrome
      ? [1366, 1024, 1920, 768, 390, 375, 360, 320]
      : [375, 768, 1366])
      await checks(key, width);
    console.log("PASS", key);
  }
  if (chrome) {
    await p.goto(url + "dashboard?foco=obras");
    await p.locator(".if-front-entry").filter({ hasText: "Pintura" }).click();
    await p.getByRole("link", { name: /Voltar · Painel/ }).click();
    await p.locator(".if-front-entry").first().waitFor();
    await p.locator(".if-front-entry").filter({ hasText: "Pintura" }).click();
    await p
      .getByRole("link", { name: "Localizar no mapa", exact: true })
      .click();
    await p.locator(".if-park-sheet").getByText("Checklist da obra").waitFor();
    await p.getByRole("link", { name: "Voltar à origem" }).click();
    await p.locator(".if-front-readout").waitFor();
    assert.equal(
      new URL(p.url()).pathname,
      "/comissoes/infraestrutura/obras/" + front.id,
    );
    await p.goto(url + "energia?estado=food");
    const map = p.locator(".if-e-map").first();
    await map.waitFor();
    await map.click();
    await p.locator(".if-park-sheet").waitFor();
    await p.getByRole("link", { name: "Voltar à origem" }).click();
    await map.waitFor();
    assert.equal(new URL(p.url()).searchParams.get("estado"), "food");
    assert(!new URL(p.url()).searchParams.get("id"));
    console.log(
      "PASS dashboard → work → map → work / food group → map → group",
    );
  }
  await app.snapshot();
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.unexpected, []);
  assert.equal(
    report.filter((x) => x.clipped.length || x.overflow || x.axe?.length)
      .length,
    0,
  );
  console.log("PASS", report.length, "checks");
} catch (e) {
  console.log(
    "Page",
    (
      await p
        .locator(".infra")
        .innerText({ timeout: 1000 })
        .catch(() => "-")
    ).slice(0, 360),
    s.errors.slice(-2),
  );
  await s.shot(engine + "-falha");
  throw e;
} finally {
  await writeFile(
    folder + "/" + engine + "-fronts.json",
    JSON.stringify(
      { report, errors: s.errors, network: s.calls, unexpected: s.unexpected },
      null,
      2,
    ),
  );
  await browser.close();
  await app.close();
}
