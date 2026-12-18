// Requires the local Nitro preview + synthetic RPC server used by e2e.cjs.
const assert = require('node:assert/strict');
const { launch, context } = require('./browser-common.cjs');
if (!process.env.PARK_PREVIEW_PORT) throw Error('Use a local preview');

(async () => {
  const browser = await launch();
  try {
    const ctx = await context(browser);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const url = (slug, token = 'synthetic-one') => 'https://mapafenasoja.com/areas/' + slug + '/' + token;
    const ready = () =>
      page.waitForFunction(() => {
        const s = window.qaRoot();
        return (
          s?.controls.enabled &&
          s.frameloop === 'demand' &&
          s.gl.domElement.dataset.commercialMapReady === 'true' &&
          !document.querySelector('.public-map-stage') &&
          s.gl.domElement.checkVisibility({ visibilityProperty: true })
        );
      });
    const mode = (name) => page.getByRole('button', { name, exact: true }).click();
    const item = page.locator('.public-map-list li button').first();
    await page.addInitScript(() => {
      const native = HTMLCanvasElement.prototype.getContext;
      window.probes = 0;
      HTMLCanvasElement.prototype.getContext = function (name, ...args) {
        if (name.startsWith('webgl')) window.probes++;
        return native.call(this, name, ...args);
      };
    });
    const scopes = ['espaco-automovel', 'exporural', 'industria-comercio-servicos-externo', 'pavilhao-8'];
    for (const slug of scopes) {
      await page.goto(url(slug) + '?vista=lista');
      await item.waitFor();
      assert.equal(await page.evaluate(() => window.probes), 0);
      await item.click();
      await page.locator('.public-map-details').waitFor();
      await mode('Mapa');
      await ready();
      await page.waitForTimeout(600);
      await page.evaluate(() => {
        window.original = window.qaRoot().gl.domElement;
      });
      await mode('Lista');
      await item.waitFor();
      await page.waitForFunction(() => window.qaRoot().frameloop === 'never');
      const frame = await page.evaluate(() => window.qaRoot().gl.info.render.frame);
      await page.waitForTimeout(220);
      assert.equal(await page.evaluate(() => window.qaRoot().gl.info.render.frame), frame);
      await mode('Mapa');
      await ready();
      assert(await page.evaluate(() => window.original === window.qaRoot().gl.domElement));
      assert.equal(await page.locator('.public-map-details').count(), 1);
      assert(!(await page.evaluate(() => JSON.stringify(sessionStorage).includes('synthetic-one'))));
      console.log('OK', slug);
    }
    await page.goto(url('pavilhao-8', 'synthetic-two'));
    await ready();
    assert.equal(await page.locator('.public-map-details').count(), 0);
    await page.route('**/__fixture/public_map_scope_revision', (route) =>
      route.fulfill({ status: 403, json: { message: 'PUBLIC_MAP_LINK_INVALID' } }),
    );
    await mode('Lista');
    await page.getByText('Link indisponível').waitFor();
    assert.equal(await page.locator('canvas,.public-map-details,.public-map-list').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
