// Screen reader emulation over the live, authenticated web UI. The library is
// loaded only into Playwright's ephemeral page, never into the app bundle.
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import {
  chromium,
  browserSession,
  start,
  origin,
  folder,
} from "./browser-db.mjs";
const require = createRequire(import.meta.url);
const library = await readFile(
  require.resolve("@guidepup/virtual-screen-reader/browser.js"),
  "utf8",
);
const app = await start();
const browser = await chromium.launch({ channel: "chrome" });
const report = [];
try {
  for (const width of [1366, 375]) {
    const s = await browserSession(browser, app.db, 1, { width, height: 812 });
    const p = s.page;
    const button = (name) => p.getByRole("button", { name, exact: true });
    await p.goto(origin + "/comissoes/infraestrutura/equipes");
    await p.locator("article.if-crew").first().waitFor({ timeout: 18000 });
    await p.evaluate(async (source) => {
      const src = URL.createObjectURL(
        new Blob([source], { type: "text/javascript" }),
      );
      try {
        window.testReader = (await import(src)).virtual;
      } finally {
        URL.revokeObjectURL(src);
      }
    }, library);
    async function examine(locator, label, patterns) {
      await locator.waitFor();
      const words = await locator.evaluate(async (container) => {
        const reader = window.testReader;
        await reader.start({ container });
        try {
          // Traversal of a subtree wraps back to its first item.
          const first = await reader.lastSpokenPhrase();
          for (let i = 0; i < 440; i++) {
            if ((await reader.lastSpokenPhrase()) === "end of document") break;
            await reader.next();
            if (i > 1 && (await reader.lastSpokenPhrase()) === first) break;
          }
          return await reader.spokenPhraseLog();
        } finally {
          await reader.stop();
        }
      });
      const text = words.join(" / ");
      report.push({ width, label, words });
      console.log(width, label, words.length, text.slice(0, 480));
      for (const bit of patterns) assert.match(text, bit);
      assert(words.length < 440, "Leitura sem conclusão");
    }
    await examine(p.locator(".infra").first(), "equipes", [
      /Equipes de campo/,
      /Buscar equipe, pessoa ou especialidade/,
      /Filtros de período e setor/,
      /Nova equipe/,
      /Elétrica/,
    ]);
    const filters = button("Filtros de período e setor");
    await filters.focus();
    await p.keyboard.press("Enter");
    const dialog = p.getByRole("dialog");
    await examine(dialog, "filtros", [
      /Filtrar equipes/,
      /Especialidade/,
      /Aplicar filtros/,
    ]);
    await p.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    // Radix restores focus when its focus scope is disposed, after the dialog
    // has left the accessibility tree. Require actual focus, not just removal.
    await p.waitForFunction(
      () => document.activeElement?.matches("button.if-filter"),
      null,
      { timeout: 1500 },
    );
    assert(await filters.evaluate((el) => el === document.activeElement));
    if (width === 375) await button("Abrir menu").click();
    const sidebar = p.locator(".commission-sidebar:visible").first();
    await sidebar.locator(".if-sidebar-sync").waitFor();
    await examine(sidebar, "menu", [
      /Edição da feira/,
      /Google Agenda/,
      /Notificações no celular/,
      /Equipes de campo/,
      /Mapa da Infraestrutura/,
      /Relatórios/,
    ]);
    assert.deepEqual(s.unexpected, []);
    assert.deepEqual(s.errors, []);
    await s.ctx.close();
  }
  await app.snapshot();
  console.log("PASS N05 virtual screen reader, keyboard and focus restoration");
} finally {
  await writeFile(
    folder + "/leitura-virtual.json",
    JSON.stringify(report, null, 2),
  );
  await browser.close();
  await app.close();
}
