// Loopback-only. Input hits the actual markers, Q-D-01 and the live light clock.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setup, enter, pose } = require('./ultra-views.cjs');
const { demo, food } = require('./ultra-commerce.cjs');
const { ready, lot, gesture } = require('./ultra-functional.cjs');

async function main() {
  const [port, inventory, out, profile = 'detail'] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const { page, errors, fixture, tables, close } = await setup(port, inventory, {
    prepareTables: demo,
    hasTouch: true,
    reducedMotion: 'no-preference',
  });
  const result = { profile, errors };
  const clock = page.locator('[data-commercial-map-control="light-clock"]:visible');
  const step = async (target) => {
    await clock.tap();
    assert.equal(await clock.getAttribute('data-light'), target);
  };
  const settle = async (target) =>
    page.waitForFunction(
      (target) => {
        const { twilight, nightBlend } = window.sky;
        return (
          nightBlend.value === Number(target === 'night') &&
          (target === 'night' ||
            (twilight.value.x === Number(target !== 'day') && twilight.value.y === Number(target === 'dusk')))
        );
      },
      target,
      { timeout: 10000 },
    );
  const clickThrough = async (...targets) => {
    for (const t of targets) {
      await step(t);
      await settle(t);
    }
  };
  try {
    if (profile === 'ultra') await enter(page);
    await ready(page);
    await page.evaluate(() => {
      const { scene, gl } = window.reviewRoot();
      window.sky = scene.getObjectByName('CommercialMapPhysicalSunriseSky').material.uniforms;
      window.inputs = [];
      gl.domElement.addEventListener(
        'pointerdown',
        (e) => {
          const t = sky.twilight.value;
          window.inputs.push({
            type: e.pointerType,
            dusk: t.x * t.y,
            detail: sky.duskDetail.value,
            dpr: gl.getPixelRatio(),
          });
        },
        true,
      );
    });
    await clickThrough('dawn', 'day');
    // Hold the data response until the analytic fallback is the only sky.
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.route('**/park-dusk-*.webp', async (route) => {
      await gate;
      await route.continue();
    });
    try {
      await step('dusk');
      result.gesture = await gesture(page, true);
      await settle('dusk');
      result.waiting = await page.evaluate(() => [sky.duskDetail.value, ...sky.sunPosition.value.toArray()]);
      assert.equal(result.waiting[0], 0);
      await page.screenshot({ path: path.join(out, 'analitico.png') });
      await page.evaluate(() => {
        const { gl, camera } = window.reviewRoot();
        window.record = [];
        const start = performance.now();
        function observe() {
          const level = sky.duskDetail.value;
          window.record.push([
            performance.now() - start,
            level,
            ...sky.sunPosition.value.toArray(),
            gl.toneMappingExposure,
            gl.getPixelRatio(),
            ...camera.position.toArray(),
          ]);
          if (level < 1 && performance.now() - start < 6000) requestAnimationFrame(observe);
        }
        requestAnimationFrame(observe);
      });
    } finally {
      release();
    }
    await page.waitForFunction(() => window.record.at(-1)?.[1] === 1, null, { timeout: 8000 });
    result.loading = await page.evaluate(() => window.record);
    assert(result.loading.some(([, v]) => v > 0 && v < 1));
    result.maxMotion = 0;
    result.loading.forEach((sample, i) => {
      assert(sample[1] >= (result.loading[i - 1]?.[1] ?? 0));
      assert.deepEqual(sample.slice(2, 7), result.loading[0].slice(2, 7));
      // The preceding touch gesture finishes with sub-pixel orbit damping.
      const delta = Math.hypot(...sample.slice(7).map((v, j) => v - result.loading[0][7 + j]));
      result.maxMotion = Math.max(result.maxMotion, delta);
      assert(delta < 1e-5);
    });
    await page.screenshot({ path: path.join(out, 'detalhe.png') });
    await pose(page, ['I', [7.85, 14, 14.1], [7.85, 0.1, 13.76]]);
    result.lot = await lot(page, tables, out, true);
    assert.equal(await page.evaluate(() => window.inputs.at(-1).dusk), 1);
    const during = path.join(out, 'during');
    fs.mkdirSync(during, { recursive: true });
    await clickThrough('night', 'dawn', 'day');
    await step('dusk');
    await page.waitForFunction(() => sky.twilight.value.y === 1 && sky.twilight.value.x > 0.065);
    result.lotDuring = await lot(page, tables, during, true);
    assert.equal(result.lotDuring.title, result.lot.title);
    const weight = await page.evaluate(() => window.inputs.at(-1).dusk);
    assert(weight > 0 && weight < 1);
    await settle('dusk');
    await clickThrough('night', 'dawn', 'day');
    result.food = await food(page, tables, out, true, async (i) => {
      if (!i) {
        await step('dusk');
        await page.waitForFunction(() => sky.twilight.value.y === 1 && sky.twilight.value.x > 0.065);
      } else await settle('dusk');
    });
    result.inputs = await page.evaluate(() => window.inputs);
    assert(result.inputs.length >= 6);
    assert(result.inputs.every((e) => e.type === 'touch'));
    const points = result.inputs.slice(-3);
    assert(points[0].dusk > 0 && points[0].dusk < 1);
    assert(points[1].dusk === 1 && points[2].dusk === 1);
    assert.equal(await clock.getAttribute('data-light'), 'dusk');
    await settle('dusk');
    assert.deepEqual(errors, []);
    assert.deepEqual(fixture.mutations, []);
    console.log(
      result.lot.title,
      result.inputs,
      result.food.map((p) => p.label),
    );
  } catch (error) {
    result.failure = String(error);
    result.inputs = await page.evaluate(() => window.inputs);
    await page.screenshot({ path: path.join(out, 'failure.png') });
    throw error;
  } finally {
    fs.writeFileSync(path.join(out, 'touch.json'), JSON.stringify(result, null, 2) + '\n');
    await close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
