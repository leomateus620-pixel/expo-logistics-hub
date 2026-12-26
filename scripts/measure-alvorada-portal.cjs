// Full production preview, separate from measure-alvorada-orbit.mjs (isolated card).
// node scripts/measure-alvorada-portal.cjs <port> <review-inventory.json> [--baseline]
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { install } = require('./internal-ground/fixture.cjs');

const [, , port, inventory] = process.argv;
const baseline = process.argv.includes('--baseline');
assert(/^\d+$/.test(port) && +port > 0 && +port < 65536, 'Use a local preview port');
const tables = JSON.parse(readFileSync(inventory, 'utf8'));
const profiles = [
  { name: 'desktop', width: 1469, height: 775, cpu: 2, dpr: 2 },
  { name: 'mobile', width: 390, height: 844, cpu: 4, dpr: 3 },
];

function observe() {
  // The internal-ground fixture does not model infrastructure or the daily greeting.
  const request = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const path = new URL(input instanceof Request ? input.url : input, location.href).pathname;
    if (path === '/rest/v1/rpc/infra_context') return Response.json([]);
    if (path === '/functions/v1/fenasoja-ai' && init?.body) {
      const { command, turnId } = JSON.parse(init.body);
      if (command?.kind === 'daily' && command.step === 'prepare') {
        return Response.json({
          version: 2, turnId, status: 'empty', asOf: new Date().toISOString(),
          text: 'Sem avisos.', source: 'FENASOJA', actions: [],
        });
      }
    }
    return request(input, init);
  };
  performance.setResourceTimingBufferSize(2000);
  const probe = window.portalOrbit = { frames: [], tasks: [], releasedAt: null };
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      probe.tasks.push({
        start: entry.startTime,
        ms: entry.duration,
        scripts: entry.scripts.map(script => script.sourceURL.split('/').pop()),
      });
    }
  }).observe({ type: 'long-animation-frame' });
  function sample() {
    const time = performance.now();
    const elapsed = Number(document.querySelector('.alvorada-intro canvas')?.dataset.elapsed);
    // The authored clock clamps long frames. Time the callbacks themselves and
    // only count frames on which the WebGL scene actually advanced.
    if (Number.isFinite(elapsed) && elapsed !== probe.frames.at(-1)?.elapsed) {
      probe.frames.push({ elapsed, time });
    }
    if (document.querySelector('.alvorada-intro')?.dataset.renderer === 'released') {
      probe.releasedAt = time;
    } else requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}

async function measure({ name, width, height, cpu, dpr }) {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],
  });
  const mobile = name === 'mobile';
  const context = await browser.newContext({
    viewport: { width, height }, locale: 'pt-BR', deviceScaleFactor: dpr,
    isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
  });
  const fixture = await install(context, tables, { network: true });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const client = await context.newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await client.send('Network.emulateNetworkConditions', {
      offline: false, latency: 65, downloadThroughput: 1_700_000, uploadThroughput: 1_200_000,
      connectionType: 'cellular4g',
    });
    await page.addInitScript(observe);
    for (const run of ['cold', 'reload']) {
      if (run === 'cold') await page.goto('http://127.0.0.1:' + port + '/portal');
      else await page.reload();
      await page.waitForFunction(() => window.portalOrbit.releasedAt, null, { timeout: 60000 });
      await page.waitForFunction(() => performance.getEntriesByType('resource')
        .some(entry => /\/CommercialMapCanvas-.*\.js$/.test(entry.name)));
      await page.waitForFunction(() => document.querySelector('[data-testid="portal-history"]')?.dataset.running === 'true');
      const { frames, tasks, releasedAt, mapStart } = await page.evaluate(() => ({
        ...window.portalOrbit,
        mapStart: performance.getEntriesByType('resource')
          .filter(entry => /\/CommercialMap(Page|Canvas)-.*\.js$/.test(entry.name))
          .reduce((first, entry) => Math.min(first, entry.startTime), Infinity),
      }));
      assert(frames.length > 1 && frames.at(-1).elapsed >= 5.8, 'The full WebGL journey must reach dawn');
      // Read layout only after the timed run, with the carousel in motion.
      const badgeOffset = await page.getByTestId('portal-history').evaluate((host, stacked) => {
        const center = selector => {
          const box = host.querySelector(selector).getBoundingClientRect();
          return stacked ? box.x + box.width / 2 : box.y + box.height / 2;
        };
        return center('.fenasoja-brand__edition') - center('.fenasoja-brand__wordmark');
      }, mobile);
      const gaps = frames.slice(1).map((frame, i) => frame.time - frames[i].time).sort((a, b) => a - b);
      const first = frames[0].time;
      console.log(JSON.stringify({
        name, run, chrome: browser.version(), firstMs: first,
        maxMs: gaps.at(-1), p95Ms: gaps[Math.ceil(gaps.length * 0.95) - 1],
        longFrames: tasks.filter(task => task.start >= first && task.start < frames.at(-1).time),
        mapStart, releasedAt, badgeOffset,
      }));
      if (!baseline) {
        assert(mapStart >= releasedAt, 'Premature map preparation');
        assert(Math.abs(badgeOffset) <= 1, 'Misaligned 2028 badge');
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(fixture.mutations, []);
    }
  } finally {
    await browser.close();
    fixture.close();
  }
}

(async () => {
  for (const profile of profiles) await measure(profile);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
