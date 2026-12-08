// Explicit live read-only test. Use "published" or a loopback preview.cjs port.
// Only result flags, RPC names/status codes and the public entry asset are saved.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const [target, output] = process.argv.slice(2);
const published = target === 'published';
if ((!published && !/^\d+$/.test(target)) || !output)
  throw Error('Expected "published" or a local port and a report filename');
async function main() {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--no-proxy-server', ...(published ? [] : ['--host-resolver-rules=MAP mapafenasoja.com 127.0.0.1'])],
  });
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    locale: 'pt-BR',
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  const url = published
    ? 'https://mapafenasoja.com/parque-completo'
    : 'http://mapafenasoja.com:' + target + '/parque-completo';
  const report = {
    entry: url,
    backend: 'live anonymous publication RPCs',
    observedAt: new Date().toISOString(),
    rpc: {},
    errors: [],
  };
  page.on('pageerror', (e) => report.errors.push(e.name));
  await page.route('**/rest/v1/rpc/public_park_track', (route) =>
    route.fulfill({
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      },
    }),
  );
  page.on('response', (r) => {
    const u = new URL(r.url());
    if (!u.pathname.includes('/rpc/public_park_')) return;
    const name = u.pathname.split('/').pop();
    if (name !== 'public_park_track') report.rpc[name] = [...new Set([...(report.rpc[name] || []), r.status()])];
  });
  const ready = () => page.locator('.park-scene[data-ready=true] canvas').waitFor({ timeout: 65000 });
  async function sheet() {
    await page.locator('.park-scene').focus();
    await page.keyboard.press('Enter');
    await page.locator('.public-map-details').waitFor({ timeout: 20000 });
    await page.getByRole('button', { name: 'Fechar ficha do lote' }).click();
  }
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    report.entryAsset = await page.locator('script[type=module][src]').first().getAttribute('src');
    await ready();
    await sheet();
    report.exteriorDetail = true;
    await page.reload({ waitUntil: 'commit' });
    await ready();
    report.reload = true;
    await page.goto(url + '?area=pavilhao-13', { waitUntil: 'commit' });
    await ready();
    await sheet();
    report.interiorDetail = true;
    await page.getByRole('button', { name: 'Voltar ao parque' }).click();
    await ready();
    report.back = true;
    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    await page.locator('.public-map-list li button').first().waitFor();
    report.exteriorListCount = await page.locator('.public-map-list li button').count();
    assert.deepEqual(report.errors, []);
  } finally {
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.name + ': ' + e.message.split('\n')[0]);
  process.exitCode = 1;
});
