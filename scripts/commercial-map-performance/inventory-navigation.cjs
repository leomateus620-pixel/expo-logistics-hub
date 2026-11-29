// Run against the loopback-only commercial-timeline production fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const [port, profile, output] = process.argv.slice(2);
const settings = {
  retina: { width: 1440, height: 900, dpr: 2, cpu: 1 },
  constrained: { width: 1280, height: 720, dpr: 1, cpu: 4 },
  touch: { width: 390, height: 844, dpr: 2, cpu: 4 },
}[profile];
assert(settings && /^\d+$/.test(port) && output);
const touch = profile === 'touch';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function measure(browser) {
  const { width, height, dpr, cpu } = settings;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    isMobile: touch,
    hasTouch: touch,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const errors = [],
    workers = [];
  let stage = 'opening';
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('worker', (worker) => {
    if (worker.url().includes('hydrologyPreparation.worker')) workers.push(stage);
  });
  await page.goto('http://127.0.0.1:' + port + '/scripts/commercial-timeline/index.html');
  await page.waitForFunction(
    () => document.querySelector('canvas')?.dataset.commercialMapReady === 'true',
    undefined,
    { timeout: 180000 },
  );
  // Count any optional work which finishes before the measured gestures separately.
  await page.waitForFunction(
    () => document.querySelector('canvas')?.dataset.commercialMapHydration === 'complete',
    undefined,
    { timeout: 180000 },
  );
  const dimensions = await page.evaluate(() => {
    if (document.hidden) throw Error('Visible tab required for frame samples');
    const c = document.querySelector('canvas'),
      gl = c.getContext('webgl2');
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    window.sampledCanvas = c;
    window.frameSamples = [];
    let last = performance.now();
    function observe(t) {
      window.frameSamples.push(t - last);
      last = t;
      requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
    return {
      canvas: [c.width, c.height],
      gpu: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
    };
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const all = [];
  const began = Date.now();
  for (stage of ['inventory', 'replay', 'return']) {
    if (stage === 'replay') {
      await button('Linha do tempo comercial').click();
      await button('Reproduzir').click();
      await button('Pausar').click();
    } else if (stage === 'return') {
      await button('Sair da linha do tempo').click();
    }
    if (process.env.MAP_VIDEO && stage === 'inventory') {
      await page.screencast.start({ path: process.env.MAP_VIDEO, size: { width: 960, height: 600 } });
    }
    const box = await page.locator('canvas').first().boundingBox();
    const x = Math.round(box.x + box.width * 0.6),
      y = Math.round(box.y + box.height * 0.3);
    await page.evaluate(() => {
      window.frameSamples.length = 0;
    });
    const before = await page.evaluate(() => ({
      pose: window.timelineCameraPose(),
      presented: JSON.parse(window.sampledCanvas.dataset.commercialMapRenderHealth).presentedFrames,
    }));
    const started = Date.now();
    let refreshes = 0,
      steps = 0;
    const period = Number(process.env.MAP_SAMPLE_MS || 30000);
    if (touch)
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    else {
      await page.mouse.move(x, y);
      await page.mouse.down({ button: stage === 'return' ? 'right' : 'left' });
    }
    while (Date.now() - started < period || refreshes < 4) {
      const t = (Date.now() - started) / 1000;
      const point = { x: x + Math.round(28 * Math.sin(t)), y: y + Math.round(9 * Math.sin(t * 2)) };
      if (touch) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
      else await page.mouse.move(point.x, point.y);
      if (refreshes < 4 && refreshes < Math.floor(t / (period / 5000))) {
        await page.evaluate(() => window.refreshFixtureLot());
        refreshes++;
      }
      steps++;
      await wait(65);
    }
    if (touch) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else {
      await page.mouse.up({ button: stage === 'return' ? 'right' : 'left' });
      await page.mouse.wheel(0, -45);
    }
    if (process.env.MAP_VIDEO && stage === 'inventory') await page.screencast.stop();
    const { samples, after, presented } = await page.evaluate(() => ({
      samples: window.frameSamples.slice(1),
      after: window.timelineCameraPose(),
      presented: JSON.parse(window.sampledCanvas.dataset.commercialMapRenderHealth).presentedFrames,
    }));
    assert.notDeepEqual(before.pose, after, 'camera must respond to the gesture');
    assert(presented > before.presented, 'renderer must submit new frames');
    let streak = 0,
      longest = 0;
    for (const ms of samples) {
      streak = ms > 250 ? streak + 1 : 0;
      longest = Math.max(streak, longest);
    }
    samples.sort((a, b) => a - b);
    const percentile = (p) => Math.round(samples[Math.ceil(samples.length * p) - 1] * 10) / 10;
    const result = {
      stage,
      elapsedMs: Date.now() - started,
      steps,
      refreshes,
      frames: samples.length,
      presentedFrames: presented - before.presented,
      p95: percentile(0.95),
      p99: percentile(0.99),
      max: percentile(1),
      over50: samples.filter((ms) => ms > 50).length,
      over250: samples.filter((ms) => ms > 250).length,
      consecutiveOver250: longest,
    };
    all.push(result);
    console.log(result);
  }
  const measuredMs = Date.now() - began;
  const hydro = button('Ativar modo Rede Hidrológica');
  const t = Date.now();
  await hydro.click();
  await button('Sair do modo Rede Hidrológica').waitFor();
  const hydroControlMs = Date.now() - t;
  await button('Sair do modo Rede Hidrológica').click();
  assert(await page.evaluate(() => window.sampledCanvas === document.querySelector('canvas')));
  assert.deepEqual(errors, []);
  const result = {
    profile,
    settings,
    dimensions,
    chrome: browser.version(),
    measuredMs,
    workerStarts: workers,
    stages: all,
    hydroControlMs,
    canvasPreserved: true,
    errors,
  };
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  await context.close();
  if (process.env.MAP_EXPECT_STABLE === '1') {
    assert.equal(workers.filter((phase) => phase !== 'opening').length, 0, 'duplicate hydrology work');
    assert(
      all.every((row) => row.consecutiveOver250 < 2),
      'repeated stalls over 250 ms',
    );
  }
}
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist'],
  });
  try {
    await measure(browser);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
