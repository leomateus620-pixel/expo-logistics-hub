// Verify actual browser zoom and the accessibility tree, independently of DPR emulation.
// Chrome for Testing only, in a new disposable profile. No access to user tabs.
const { chromium } = require('playwright');
const { open, base } = require('./browser.cjs');
const { mkdtempSync, writeFileSync, mkdirSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

async function run() {
  const root = mkdtempSync(join(tmpdir(), 'fenasoja-zoom-'));
  const extension = join(root, 'zoom');
  mkdirSync(extension);
  writeFileSync(
    join(extension, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Zoom local de teste',
      version: '1',
      background: { service_worker: 'worker.js' },
      host_permissions: [base + '/*'],
    }),
  );
  writeFileSync(join(extension, 'worker.js'), 'chrome.runtime.onInstalled.addListener(() => {});');
  let context;
  try {
    context = await chromium.launchPersistentContext(join(root, 'profile'), {
      channel: 'chromium',
      headless: true,
      viewport: { width: 640, height: 904 },
      deviceScaleFactor: 1,
      serviceWorkers: 'allow',
      reducedMotion: 'reduce',
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
    });
    const worker =
      context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker', { timeout: 7000 }));
    const app = await open({ newContext: async () => context }, { settings: { greeting: false } });
    await app.ready();
    const { page, panel } = app;
    const dims = () => page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]);
    const before = await dims();
    const zoom = await worker.evaluate(async (origin) => {
      const tabs = await chrome.tabs.query({ url: origin + '/portal*' });
      if (tabs.length !== 1 || new URL(tabs[0].url).origin !== origin) throw Error('Somente Portal local');
      await chrome.tabs.setZoom(tabs[0].id, 2);
      return chrome.tabs.getZoom(tabs[0].id);
    }, base);
    await page.waitForTimeout(300);
    const after = await dims();
    console.log({ before, after, zoom });
    assert.equal(zoom, 2);
    assert.deepEqual(after, [320, 452, 2]);
    await app.chat();
    const field = panel.getByRole('textbox', { name: 'Mensagem para a Fenasoja AI' });
    const testLayout = async () => {
      const rect = await field.boundingBox();
      assert.ok(
        rect && rect.x >= 0 && rect.x + rect.width <= 320.5 && rect.y >= 0 && rect.y + rect.height <= 452.5,
      );
      const errors = await panel.evaluate((el) =>
        [el, ...el.querySelectorAll('.fa-header,.fa-scroll,.fa-composer,.fa-card,.fa-choices,.fa-actions')]
          .filter((node) => node.scrollWidth > node.clientWidth + 1)
          .map((node) => node.className),
      );
      assert.deepEqual(errors, []);
    };
    await app.ask('O que eu tenho hoje?');
    await testLayout();
    const cdp = await context.newCDPSession(page);
    const tree = async () => (await cdp.send('Accessibility.getFullAXTree')).nodes.filter((n) => !n.ignored);
    const has = (nodes, role, name) => nodes.some((n) => n.role.value === role && n.name?.value === name);
    const agenda = await tree();
    assert.ok(has(agenda, 'textbox', 'Mensagem para a Fenasoja AI'));
    assert.ok(has(agenda, 'button', 'Amanhã'));
    await panel.getByRole('button', { name: 'Amanhã', exact: true }).press('Enter');
    await panel
      .getByText(/sete da noite/)
      .first()
      .waitFor({ timeout: 6500 });
    await app.ask('Quero marcar uma reunião amanhã das 15h às 16h na Casa Fenasoja.');
    await app.ask('Revisão de acessibilidade');
    await testLayout();
    const draft = await tree();
    assert.ok(
      has(draft, 'button', 'Criar evento') &&
        has(draft, 'button', 'Ajustar') &&
        has(draft, 'button', 'Cancelar'),
    );
    await app.snap('QA-zoom-review');
    await panel.getByRole('button', { name: 'Cancelar', exact: true }).press('Enter');
    await panel
      .getByText(/descartei o rascunho/)
      .first()
      .waitFor({ timeout: 6500 });
    assert.deepEqual(app.errors, []);
    console.log('OK • zoom nativo de 200%, teclado, árvore de acessibilidade, Agenda e descarte');
  } finally {
    await context?.close();
    rmSync(root, { recursive: true, force: true });
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
