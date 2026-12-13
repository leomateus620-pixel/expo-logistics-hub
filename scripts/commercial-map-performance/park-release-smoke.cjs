// Run against an uninstrumented production build using the same loopback fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch, context } = require('../public-park/browser-common.cjs');
const { install } = require('../internal-ground/fixture.cjs');
const [port, inventory] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !inventory) throw Error('Expected loopback port and management fixture');
(async () => {
  const browser = await launch();
  try {
    for (const published of [false, true]) {
      const ctx = await context(browser);
      const fixture = published ? null : await install(ctx, JSON.parse(fs.readFileSync(inventory)), { network: true });
      try {
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text().slice(0, 160));
        });
        await page.goto(
          'http://' +
            (published ? 'mapafenasoja.com' : '127.0.0.1') +
            ':' +
            port +
            (published ? '/parque-completo' : '/mapa-comercial'),
        );
        await page.waitForFunction(
          (publicRoute) =>
            window.qaRoot() &&
            (publicRoute
              ? document.querySelector('.park-scene[data-ready=true] canvas')
              : document.querySelector('canvas[data-commercial-map-ready=true]') &&
                !document.querySelector('[data-map-boot]')),
          published,
          { timeout: 90000 },
        );
        const pose = await page.evaluate(() => qaRoot().camera.matrixWorld.toArray());
        await page.mouse.move(785, 467);
        await page.mouse.down();
        await page.mouse.move(880, 445, { steps: 8 });
        await page.mouse.up();
        await page.waitForFunction(
          (prev) => qaRoot().camera.matrixWorld.elements.some((n, i) => Math.abs(prev[i] - n) > 1e-3),
          pose,
        );
        const clock = page.locator('[data-commercial-map-control="light-clock"]:visible');
        assert.equal(await clock.count(), published ? 0 : 1);
        if (published) {
          assert(await page.evaluate(() => !qaRoot().scene.getObjectByName('camada-iluminacao-noturna')));
          await page.locator('.park-scene').focus();
          await page.keyboard.press('Enter');
          await page.locator('.public-map-details').waitFor();
        } else {
          await clock.click();
          await page.waitForFunction(() => qaRoot().scene.getObjectByName('CommercialMapPhysicalSunriseSky')
            .material.uniforms.twilight.value.x === 1);
          assert.equal(await clock.getAttribute('data-light'), 'dawn');
          const input = page.locator('[data-commercial-map-search]:visible').first();
          if (!(await input.isVisible()))
            await page.locator('[data-commercial-map-shell-search-trigger]:visible').first().click();
          await input.fill('Q-D-01');
          await input.press('Enter');
          await page
            .getByRole('listbox')
            .getByRole('option', { name: /, Q-D-01\./i })
            .first()
            .click();
          // The lazy details panel has a temporary heading while its chunk resolves.
          await page.locator('.commercial-map-details-panel:visible h2').filter({ hasText: /Lote 0?1.*Quadra D/i })
            .first().waitFor({ timeout: 10000 });
          assert.equal(await clock.getAttribute('data-light'), 'dawn');
        }
        const state = await page.evaluate(() => ({
          diagnostics: !!window.__commercialMapPerformance,
          canvas: document.querySelectorAll('canvas').length,
          lost: qaRoot().gl.getContext().isContextLost(),
        }));
        console.log({ published, ...state, errors });
        assert.deepEqual(errors, []);
        assert.equal(state.canvas, 1);
        assert(!state.lost);
      } finally {
        await ctx.close();
        fixture?.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
