// A mobile WebKit context on macOS. Uses the public route with unsaved synthetic data.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { context } = require('./browser-common.cjs');
const [port, fixtureFile, output] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !fixtureFile || !output)
  throw Error('Expected preview port, fixture JSON and report path');

async function tapAuthorizedLot(page, fixture, scope) {
  const shapes = scope ? fixture.interiors[scope] : fixture.shapes;
  const targetIds = new Map(
    fixture.lots
      .filter((lot) => (scope ? lot.scope === scope : !lot.scope.startsWith('pavilhao-')))
      .map((lot) => [lot.entityId, lot.id]),
  );
  const candidates = shapes
    .filter((shape) => targetIds.has(shape.id) && shape.rings?.[0]?.length >= 3)
    .map((shape) => {
      const ring = shape.rings[0].slice(0, -1);
      return {
        id: targetIds.get(shape.id),
        center: [
          ring.reduce((sum, p) => sum + p[0], 0) / ring.length,
          (shape.elevation ?? 0) + (shape.height ?? 0) + 0.015,
          ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
        ],
      };
    });
  const points = await page.evaluate((centers) => {
    const { camera, gl } = window.qaRoot(),
      canvas = gl.domElement,
      box = canvas.getBoundingClientRect();
    return centers
      .flatMap(({ id, center }) => {
        const projected = camera.position.clone().fromArray(center).project(camera);
        const x = Math.round(box.left + ((projected.x + 1) * box.width) / 2);
        const y = Math.round(box.top + ((1 - projected.y) * box.height) / 2);
        return projected.z > -1 && projected.z < 1 && document.elementFromPoint(x, y) === canvas
          ? [{ x, y, id }]
          : [];
      })
      .sort(
        (a, b) =>
          Math.hypot(a.x - innerWidth / 2, a.y - innerHeight / 2) -
          Math.hypot(b.x - innerWidth / 2, b.y - innerHeight / 2),
      );
  }, candidates);
  for (const point of points.slice(0, 15)) {
    await page.touchscreen.tap(point.x, point.y);
    const detail = page.locator('.public-map-details');
    if (
      !(await detail.waitFor({ timeout: 900 }).then(
        () => true,
        () => false,
      ))
    )
      continue;
    const matches = await page.evaluate((id) => {
      const request = window.parkQA.requests.filter((r) => r.name === 'public_park_lot').at(-1);
      return request && JSON.parse(request.body)._lot === id;
    }, point.id);
    await page.getByRole('button', { name: 'Fechar ficha do lote' }).tap();
    if (matches) return true;
  }
  throw Error('Touch did not open an authorized lot in ' + (scope || 'the exterior'));
}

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
    report.exteriorTap = await tapAuthorizedLot(page, fixture, null);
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
    report.interiorTap = await tapAuthorizedLot(page, fixture, 'pavilhao-13');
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
