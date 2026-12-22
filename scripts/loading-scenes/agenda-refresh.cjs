// Run with Playwright against a local preview. Never touch a real session or event.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { install } = require('../internal-ground/fixture.cjs');

const origin = process.env.PREVIEW_URL || 'http://127.0.0.1:8080';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) throw Error('Local preview required');

async function verify(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block', locale: 'pt-BR' });
  const org = '00000000-0000-4000-8000-000000000102';
  const event = {
    id: '00000000-0000-4000-8000-000000000108', org_id: org, source_key: 'review',
    title: 'Encontro de teste', start_date: '2026-12-24', source_year: 2026, status: 'planejado',
  };
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  const fixture = await install(context, {
    org_members: [{ org_id: org, role: 'operador', organizations: { id: org, nome: 'QA' } }],
    user_capabilities: ['restricted_scope', 'cronograma_eventos_access', 'cronograma_scoped_access']
      .map(capability => ({ capability })),
  });
  let reads = 0;
  const initial = Promise.withResolvers();
  const refreshing = Promise.withResolvers();
  const updated = Promise.withResolvers();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.route('**/functions/v1/google-calendar-oauth', route =>
    route.fulfill({ json: { connected: false } }));
  await page.route('**/rest/v1/rpc/cronograma_agenda_permissions', route => route.fulfill({
    json: { global_write: false, managed_commission_ids: [], writable_event_ids: [], deletable_event_ids: [] },
  }));
  await page.route('**/rest/v1/cronograma_evento_tombstones?*', route =>
    route.fulfill({ json: [], headers: { 'access-control-expose-headers': 'content-range', 'content-range': '*/0' } }));
  await page.route('**/rest/v1/cronograma_eventos_full?*', async route => {
    const first = ++reads === 1;
    if (first) await initial.promise;
    else {
      refreshing.resolve();
      await updated.promise;
    }
    await route.fulfill({
      json: [first ? event : { ...event, title: 'Encontro atualizado' }],
      headers: { 'access-control-expose-headers': 'content-range', 'content-range': '0-0/1' },
    });
  });
  try {
    await page.clock.install();
    await page.goto(origin + '/cronograma-eventos');
    const loading = page.locator('[data-wait="events"]');
    await loading.waitFor({ state: 'visible' });
    assert(await page.locator('.cronograma-module-back').isVisible());
    initial.resolve();
    const entry = page.getByText(event.title, { exact: true }).first();
    await entry.waitFor();
    await page.clock.fastForward(31_000);
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
    await Promise.race([refreshing.promise, page.waitForTimeout(5000)]);
    assert(reads > 1, 'The test must actually start a refetch');
    assert(await entry.isVisible(), 'Existing event disappeared during the background request');
    assert.equal(await loading.count(), 0);
    updated.resolve();
    await page.getByText('Encontro atualizado', { exact: true }).first().waitFor();
    assert.deepEqual(fixture.mutations, []);
  } finally {
    initial.resolve();
    updated.resolve();
    await context.close();
    fixture.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true });
  try {
    await verify(browser);
    console.log('Agenda preserves navigation and events during a background refresh.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
