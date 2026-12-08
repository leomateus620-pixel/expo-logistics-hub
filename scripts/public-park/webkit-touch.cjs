// A mobile WebKit context on macOS. Uses the public route with unsaved synthetic data.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { context } = require('./browser-common.cjs');
const [port, fixtureFile, output] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !fixtureFile || !output)
  throw Error('Expected preview port, fixture JSON and report path');

const { tapAuthorizedLot } = require('./review-touch.cjs');

async function main() {
  const browser = await webkit.launch({ headless: true });
  const ctx = await context(browser, true),
    page = await ctx.newPage();
  const report = {
    engine: browser.version(),
    environment: 'Playwright WebKit mobile emulation on Mac M5; local production, synthetic anonymous RPC',
    errors: [],
    views: [],
  };
  const ready = () => page.locator('.park-scene[data-ready=true] canvas').waitFor({ timeout: 50000 });
  const fixture = JSON.parse(fs.readFileSync(fixtureFile));
  page.on('pageerror', (e) => report.errors.push(e.name));
  try {
    await page.goto('http://127.0.0.1:' + port + '/parque-completo', { waitUntil: 'commit' });
    await ready();
    report.exteriorTap = (await tapAuthorizedLot(page, fixture, null)).matched;
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(viewport);
      await page.waitForFunction(
        ({ width, height }) =>
          innerWidth === width && innerHeight === height && window.qaRoot()?.size.width === width,
        viewport,
      );
      const view = await page.evaluate(() => {
        const state = window.qaRoot();
        return {
          viewport: [innerWidth, innerHeight],
          contentWidth: document.documentElement.scrollWidth,
          canvas: [state.size.width, state.size.height],
          dpr: state.gl.getPixelRatio(),
          health: JSON.parse(state.gl.domElement.dataset.commercialMapRenderHealth),
        };
      });
      assert.equal(view.contentWidth, viewport.width);
      report.views.push(view);
    }
    await page.getByRole('button', { name: 'Pavilhões', exact: true }).tap();
    await page.locator('[data-directory-entry="pavilhao-13"]').tap();
    await page.waitForURL((url) => url.searchParams.get('area') === 'pavilhao-13');
    await ready();
    report.interiorTap = (await tapAuthorizedLot(page, fixture, 'pavilhao-13')).matched;
    await page.getByRole('button', { name: 'Voltar ao parque' }).tap();
    await ready();
    report.back = true;
    assert.deepEqual(report.errors, []);
  } catch (e) {
    report.failure = e.message.split('\n')[0];
    report.lastState = await page.evaluate(() => {
      const scene = document.querySelector('.park-scene');
      const canvas = scene?.querySelector('canvas');
      return {
        ready: scene?.dataset.ready ?? null,
        canvas: Boolean(canvas),
        health: JSON.parse(canvas?.dataset.commercialMapRenderHealth ?? 'null'),
        list: Boolean(document.querySelector('.public-map-list')),
      };
    }).catch(() => null);
    throw e;
  } finally {
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
