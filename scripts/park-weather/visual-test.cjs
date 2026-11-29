// Run against the repository's loopback commercial-timeline preview.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = 'docs/validation/park-weather';
const sql = fs.readFileSync('supabase/migrations/20261129223000_park_weather.sql', 'utf8');
const rain = [...sql.matchAll(/\('(2026-10-[\d :]+)\+00',(\d+(?:\.\d+)?|\.\d+|null)\)/g)].map((m) => ({
  endedAt: new Date(m[1].replace(' ', 'T') + ':00Z').toISOString(),
  mm: m[2] === 'null' ? null : Number(m[2]),
}));
assert.equal(rain.length, 216);
const start = Math.floor(Date.now() / 3600000) * 3600000;
function run(at, delta) {
  return {
    source: 'MET Norway',
    model: 'ECMWF',
    sourceTime: new Date(at - 60 * 60000).toISOString(),
    capturedAt: new Date(at).toISOString(),
    hours: Array.from({ length: 48 }, (_, i) => ({
      start: at + i * 3600000,
      mm: i === 4 ? null : Math.max(0, Math.round(9 * Math.sin(i / 3)) + delta),
      chance: 30 + (i % 50),
      temp: 24 + (i % 6),
      humidity: 82,
      feels: 26,
      wind: 3.1,
      gust: null,
      symbol: 'lightrain',
    })),
  };
}
const first = run(start, 0),
  second = run(start - 3600000, 2);
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    for (const mode of ['desktop', 'mobile', 'no-webgl']) {
      const mobile = mode === 'mobile',
        page = await browser.newPage({
          viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 840 },
          hasTouch: mobile,
        });
      page.on('pageerror', (e) => console.log(mode, e.message));
      let unavailable = false,
        reads = 0,
        externalWeather = 0;
      page.on('request', (r) => {
        if (/api\.met\.no|inmet\.gov\.br/.test(r.url())) externalWeather++;
      });
      if (mode === 'no-webgl')
        await page.addInitScript(() => {
          const orig = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, ...args) {
            return type.startsWith('webgl') ? null : orig.call(this, type, ...args);
          };
        });
      await page.route('**/__park_weather_fixture', async (route) => {
        const q = route.request().postDataJSON() || {};
        reads++;
        const data =
          q.p_view === 'rain'
            ? { through: rain.at(-1).endedAt, rows: rain }
            : q.p_view === 'history'
              ? [first.capturedAt, second.capturedAt]
              : q.p_view === 'run' && q.p_at === second.capturedAt
                ? second
                : first;
        await route.fulfill({
          status: unavailable ? 503 : 200,
          json: unavailable ? { message: 'fixture unavailable' } : data,
        });
      });
      const route = 'http://127.0.0.1:4287/scripts/commercial-timeline/?seller&weather-qa';
      await page.goto(route);
      const btn = (name) => page.getByRole('button', { name, exact: true });
      await btn('Tempo no Parque').waitFor({ timeout: 90000 });
      if (mode !== 'no-webgl')
        await page.waitForFunction(
          () => document.querySelector('canvas')?.dataset.commercialMapReady === 'true',
          null,
          { timeout: 90000 },
        );
      await page.locator('.commercial-map-boot').waitFor({ state: 'hidden', timeout: 120000 });
      const capture = async (name) =>
        page.screenshot({ path: out + '/' + mode + '-' + name + '.jpg', quality: 78 });
      const measure = () =>
        page.evaluate(() => ({
          canvases: document.querySelectorAll('canvas').length,
          pose: window.timelineCameraPose?.(),
          canvasSame: document.querySelector('canvas') === window.parkCanvas,
        }));
      await page.evaluate(() => (window.parkCanvas = document.querySelector('canvas')));
      const before = await measure();
      assert.equal(reads, 0);
      await capture('fechado');
      await btn('Tempo no Parque').click();
      await page
        .getByText('Previsão para agora')
        .waitFor({ timeout: 10000 })
        .catch(async (e) => {
          console.log(mode, reads, (await page.locator('body').innerText()).slice(-1700));
          throw e;
        });
      await btn('Chuva').click();
      await page.getByText('Precipitação prevista', { exact: true }).waitFor();
      await capture('chuva');
      const requestCount = reads;
      const bar = page.locator('.pw-chart button').nth(2);
      if (mobile) await bar.tap();
      else await bar.press('ArrowRight');
      await page.getByLabel('Período').selectOption('6');
      assert.equal(reads, requestCount);
      await btn('Histórico').click();
      await page.getByLabel('Comparar com').selectOption(second.capturedAt);
      await page.getByText(/Outra rodada ·/).waitFor();
      await btn('Chuva registrada').click();
      await page.getByText('Acumulado diário', { exact: false }).waitFor();
      await page.locator('.pw-days button').nth(3).click();
      await capture('historico');
      await btn('Fechar Tempo no Parque').click();
      assert(await btn('Tempo no Parque').evaluate((el) => el === document.activeElement));
      const after = await measure();
      assert(after.canvasSame);
      assert.deepEqual(before.pose, after.pose);
      if (mode === 'desktop') {
        await btn('Gestão').click();
        await btn('Lista e tabela').click();
        await btn('Tempo no Parque').click();
        await btn('Tempo').click();
        await page.getByText('Previsão para agora').waitFor();
        await btn('Fechar Tempo no Parque').click();
      }
      assert.equal(externalWeather, 0);
      unavailable = true;
      await page.reload();
      await btn('Tempo no Parque').click({ timeout: 90000 });
      await page.getByText(/Previsão indisponível/).waitFor();
      await capture('indisponivel');
      console.log(JSON.stringify({ mode, before, after, reads, externalWeather }));
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
