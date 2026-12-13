// Loopback only. Start preview.mts with AI_QA_WORKERS=1. No user browser or external network.
const { launch, open, base, folder } = require('./browser.cjs');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');

const dest = join(folder, 'headers');
mkdirSync(dest, { recursive: true });
const routes = [
  '/cronograma-eventos',
  '/admin/geral',
  '/equipes',
  '/comissoes/logistica/dashboard',
  '/eventos-restaurante-arena',
  '/comissoes/soja-store/dashboard',
  '/comissoes/soja-store/tarefas',
  '/comissoes/soja-store/documentos',
  '/comissoes/seguranca/dashboard',
  '/comissoes/assessoria-de-imprensa/dashboard',
  '/comissoes/logistica/agenda',
  '/comissoes/logistica/equipe',
  '/comissoes/soy-summit/centro-civico-3d',
  '/comissoes/gastronomia/dashboard',
  '/comissoes/financeiro-gerencial/dashboard?edicao=2028',
  '/comissoes/financeiro-gerencial/simulacoes?edicao=2028',
  '/comissoes/financeiro-gerencial/receitas-confirmadas?edicao=2028',
  '/comissoes/financeiro-gerencial/despesas-realizadas?edicao=2028',
  '/comissoes/financeiro-gerencial/dashboard?edicao=2026',
  '/mapa-comercial',
];

async function verify(page, route) {
  const button = page.getByRole('button', { name: 'Abrir BOT FENASOJA', exact: true });
  const mobile = 320;
  await page.setViewportSize({ width: 1360, height: 820 });
  await page.goto(base + route, { waitUntil: 'domcontentloaded' });
  await button.waitFor({ state: 'visible', timeout: 15000 });
  const widths = [1360, mobile, 390];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 820 });
    await page.waitForTimeout(620);
    const result = await button.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const header = el.closest('header');
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      const logo = header?.querySelector('.agenda-wordmark__visual')?.getBoundingClientRect();
      return {
        slot: el.parentElement.dataset.workersLauncherSlot,
        visible: !!header && el.contains(hit) && getComputedStyle(el).position !== 'fixed',
        overlap:
          !!logo &&
          logo.right > box.left &&
          logo.left < box.right &&
          logo.bottom > box.top &&
          logo.top < box.bottom,
        size: Math.min(box.width, box.height),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        count: document.querySelectorAll('[data-workers-launcher]').length,
        mascot: el.querySelector('img').getBoundingClientRect().width,
      };
    });
    console.log(route, width, JSON.stringify(result));
    const label = route.slice(1).replace(/[^a-z0-9-]+/g, '-') + '-' + width;
    await page.screenshot({ path: join(dest, label + '.png') });
    assert.equal(result.count, 1);
    assert.ok(result.visible && result.size >= 44 && result.mascot > 0);
    assert.equal(result.overlap, false);
    assert.equal(result.overflow, 0);
    if (route.includes('financeiro-gerencial') && width < 768) assert.equal(result.slot, 'mobile');
    if (route === '/comissoes/logistica/dashboard' && width === mobile) {
      await button.click();
      const prompt = page.getByRole('dialog', { name: 'Senha do BOT FENASOJA' });
      await prompt.getByLabel('Senha', { exact: true }).waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      await prompt.waitFor({ state: 'hidden' });
      await page.waitForFunction(
        () => document.activeElement?.matches('[data-workers-launcher]'),
        undefined,
        { timeout: 1800 },
      );
      assert.ok(await button.evaluate((el) => document.activeElement === el), 'focus returns to the header');
    }
  }
}

async function run() {
  const engine = process.env.AI_QA_ENGINE || 'chrome';
  // Header placement is independent of 3D. Exercise the product's WebGL fallback in headless Chromium.
  const browser = await launch(engine, engine === 'chrome' ? ['--disable-webgl'] : []);
  const failures = [];
  try {
    let active = 0,
      app;
    for (const route of routes) {
      if (process.env.AI_HEADER_MATCH && !new RegExp(process.env.AI_HEADER_MATCH).test(route)) continue;
      const actor = route.includes('/gastronomia/') ? 13 : route.includes('/financeiro-gerencial/') ? 11 : 4;
      if (actor !== active) {
        await app?.context.close();
        active = actor;
        app = await open(browser, { actor, sid: 975 + actor, width: 1360, height: 820 });
        await app.ready();
        assert.equal(await app.page.locator('[data-workers-launcher]').count(), 0);
      }
      try {
        await verify(app.page, route);
      } catch (e) {
        failures.push([route, String(e).slice(0, 170)]);
      }
    }
    await app?.context.close();
    const limited = await open(browser, { actor: 1, sid: 990, width: 390, height: 820 });
    await limited.ready();
    await limited.page.goto(base + '/cronograma-eventos');
    await limited.page.locator('[data-workers-launcher-slot="agenda"]').waitFor({ state: 'attached' });
    await limited.page.keyboard.press('Control+k');
    await limited.page.waitForTimeout(500);
    assert.equal(await limited.page.locator('[data-workers-launcher],input[type=password]').count(), 0);
    await limited.ready();
    assert.deepEqual(failures, []);
    console.log('OK • Bot restrito no cabeçalho e Fenasoja AI independente.');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
