// Run the anonymous route against preview.cjs with the SAME sanitized fixture on both ports.
// Example: node scripts/public-park/render-review.cjs 56331 /tmp/public-base
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, context } = require('./browser-common.cjs');
const { configure, measureEntry } = require('./review-entry.cjs');
const { views } = require('../commercial-map-performance/park-appearance.cjs');
const [port, output] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !output) throw Error('Expected fixture port and output directory');
fs.mkdirSync(output, { recursive: true });
const url = 'http://mapafenasoja.com:' + port + '/parque-completo';

async function run() {
  const browser = await launch();
  const ctx = await context(browser);
  const page = await ctx.newPage();
  const report = {
    browser: browser.version(),
    route: '/parque-completo',
    environment: 'local production build, synthetic anonymous RPC',
    views: [],
    errors: [],
  };
  const write = () => fs.writeFileSync(path.join(output, 'public.json'), JSON.stringify(report, null, 2) + '\n');
  const capture = (name) => page.screenshot({ path: path.join(output, name + '.jpg'), type: 'jpeg', quality: 91 });
  const ready = () => page.locator('.park-scene[data-ready=true] canvas').waitFor({ timeout: 90000 });
  try {
    page.on('pageerror', (e) => report.errors.push(e.name));
    await configure(page, ctx);
    report.entry = await measureEntry(page, url);
    write();
    await page.waitForFunction(
      () => document.querySelector('canvas')?.dataset.commercialMapHydration === 'complete',
      null,
      { timeout: 90000 },
    );
    await page.evaluate(() => {
      const canvas = document.querySelector('.park-scene canvas');
      canvas.dispatchEvent(new CustomEvent('commercial-map-quality-test', { detail: { tier: 'HIGH' } }));
    });
    await page.waitForTimeout(1100);
    // The execution diagnostics sample on a one-second window. Wait for the
    // committed budget, on the renderer before pairing poses.
    await page.waitForFunction(() => {
      const root = window.qaRoot();
      root.invalidate();
      const d = root.gl.domElement.dataset;
      const execution = JSON.parse(d.commercialMapExecution || '{}');
      return execution.tier === 'HIGH' && execution.sceneTier === 'HIGH' && execution.effectTier === 'HIGH';
    });
    for (const v of views.filter((v) => ['01-geral', '03-horizonte', '05-pavilhoes'].includes(v.name))) {
      await page.evaluate(({ target, position }) => {
        const s = window.qaRoot();
        s.controls.reset?.();
        s.controls.target.fromArray(target);
        s.camera.position.fromArray(position);
        s.camera.zoom = 1;
        s.camera.fov = 38;
        s.camera.clearViewOffset();
        s.camera.updateProjectionMatrix();
        s.controls.update();
        s.invalidate();
      }, v);
      await page.waitForTimeout(550);
      report.views.push(
        await page.evaluate((name) => {
          const { camera, controls, gl } = window.qaRoot(),
            d = gl.domElement.dataset;
          return {
            name,
            position: camera.position.toArray(),
            target: controls.target.toArray(),
            fov: camera.fov,
            quality: JSON.parse(d.commercialMapExecution),
            health: JSON.parse(d.commercialMapRenderHealth),
            visiblePins: document.querySelectorAll('[data-park-entrance]:not([data-fit=hidden])').length,
            calls: gl.info.render.calls,
            triangles: gl.info.render.triangles,
            textures: gl.info.memory.textures,
            geometries: gl.info.memory.geometries,
            programs: gl.info.programs.length,
          };
        }, v.name),
      );
      await capture(v.name);
      write();
    }
    assert.deepEqual(report.errors, []);
    if (process.env.PARK_VIDEO === '1')
      await page.screencast.start({
        path: path.join(output, 'percurso-publico.webm'),
        size: { width: 960, height: 540 },
      });
    const stage = page.locator('.park-scene');
    await stage.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.locator('.public-map-details').waitFor();
    await capture('ficha');
    await page.getByRole('button', { name: 'Fechar ficha do lote' }).click();
    await page.getByRole('button', { name: 'Pavilhões', exact: true }).click();
    await page.locator('[data-directory-entry="pavilhao-13"]').click();
    await page.waitForURL((u) => u.searchParams.get('area') === 'pavilhao-13');
    await ready();
    await page.waitForTimeout(300);
    await capture('pavilhao-13');
    await stage.focus();
    await page.keyboard.press('Enter');
    await page.locator('.public-map-details').waitFor();
    await page.getByRole('button', { name: 'Fechar ficha do lote' }).click();
    assert.equal(new URL(page.url()).searchParams.get('area'), 'pavilhao-13');
    await page.getByRole('button', { name: 'Voltar ao parque' }).click();
    await ready();
    if (process.env.PARK_VIDEO === '1') await page.screencast.stop();
    report.returnPose = await page.evaluate(() => ({
      position: window.qaRoot().camera.position.toArray(),
      target: window.qaRoot().controls.target.toArray(),
    }));
    const areas = page.getByRole('button', { name: 'Áreas', exact: true });
    if ((await areas.isVisible()) && (await areas.getAttribute('aria-expanded')) === 'false') await areas.click();
    await page.locator('#park-areas').getByRole('button', { name: 'Exporural', exact: true }).click();
    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    await page.locator('.public-map-list li button').first().waitFor();
    assert.equal(await page.locator('canvas').count(), 0);
    report.detailInteriorReturnList = true;
    assert.deepEqual(report.errors, []);
  } finally {
    write();
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
