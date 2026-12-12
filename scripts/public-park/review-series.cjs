// node scripts/public-park/review-series.cjs 56331 56330 /tmp/public-series.json 10
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { launch, context } = require('./browser-common.cjs');
const { configure, measureEntry } = require('./review-entry.cjs');
const [before, after, output, runs = '10', first = '1'] = process.argv.slice(2);
if (![before, after, runs, first].every((n) => /^\d+$/.test(n)) || !output || Number(runs) === 0 || Number(first) === 0)
  throw Error('Expected baseline port, candidate port, JSON output and optional rounds');
async function main() {
  const mobileCpu = process.env.PARK_MOBILE_CPU === '1';
  const fixture = mobileCpu ? JSON.parse(fs.readFileSync(process.env.PARK_FIXTURE || '/tmp/park-fixture.json')) : null;
  const browser = await launch();
  const data = {
    environment: 'local production build, anonymous RPC fixture',
    viewport: mobileCpu ? [390, 844] : [1366, 768],
    cpuThrottle: mobileCpu ? 3 : 1,
    input: mobileCpu ? 'CDP two-finger pinch and single tap on authorized polygon' : 'mouse drag and Enter',
    dpr: 1,
    network: { downMbps: 8, upMbps: 2, latencyMs: 35 },
    browser: browser.version(),
    rows: [],
  };
  try {
    for (let round = Number(first); round < Number(first) + Number(runs); round++) {
      const pair = [
        ['base', before],
        ['candidate', after],
      ];
      for (const [build, port] of round % 2 ? pair : pair.reverse()) {
        const ctx = await context(browser, mobileCpu);
        try {
          const page = await ctx.newPage();
          const cdp = await configure(page, ctx, mobileCpu);
          const errors = [];
          page.on('pageerror', (e) => errors.push(e.name));
          for (const cache of ['cold', 'warm']) {
            const row = await measureEntry(page, 'http://mapafenasoja.com:' + port + '/parque-completo', mobileCpu ? cdp : undefined);
            if (mobileCpu) {
              row.touchPick = await require('./review-touch.cjs').tapAuthorizedLot(page, fixture, null, true);
            } else {
              await page.locator('.park-scene').focus();
              await page.evaluate(() => {
                document.addEventListener(
                  'keydown',
                  (e) => {
                    if (e.key === 'Enter') window.publicMilestones.detailEnter = performance.now();
                  },
                  { once: true, capture: true },
                );
                const obs = new MutationObserver(() => {
                  if (document.querySelector('.public-map-details')) {
                    requestAnimationFrame(() => {
                      window.publicMilestones.detailFrame = performance.now();
                      obs.disconnect();
                    });
                  }
                });
                obs.observe(document.body, { childList: true, subtree: true });
              });
              await page.keyboard.press('Enter');
              await page.waitForFunction(() => !!window.publicMilestones.detailFrame);
            }
            Object.assign(row.milestones, await page.evaluate(() => window.publicMilestones));
            row.detailRpc = await page.evaluate(() => {
              const request = performance.getEntriesByType('resource')
                .filter(resource => resource.name.endsWith('/__fixture/public_park_lot')).at(-1);
              return request && { startMs: request.startTime, endMs: request.responseEnd, encodedBytes: request.encodedBodySize };
            });
            assert(row.detailRpc, 'First authorized selection must fetch its separate detail');

            assert.equal(row.milestones.valid, true);
            assert(row.milestones.matrixDelta > 0);
            if (process.env.PARK_REVIEW_COMPLETE === '1') {
              await page.waitForFunction(() => window.qaRoot()?.gl.domElement.dataset.commercialMapHydration === 'complete',
                null, { timeout: 90000 });
              row.complete = await page.evaluate(() => {
                const { gl } = window.qaRoot();
                return {
                  at: performance.getEntriesByName('commercial-map:secondary-hydration-complete').at(-1)?.startTime,
                  programs: gl.info.programs.length, ...gl.info.memory, ...gl.info.render,
                  lost: gl.getContext().isContextLost(),
                };
              });
              assert(row.complete.at > 0 && !row.complete.lost);
            }
            assert.deepEqual(errors, []);
            data.rows.push({ round, build, cache, ...row });
            fs.writeFileSync(output, JSON.stringify(data, null, 2) + '\n');
            console.log(
              round,
              build,
              cache,
              Math.round(row.milestones.ready),
              Math.round(row.milestones.gestureFrame - row.milestones.firstPointer),
            );
          }
        } finally {
          await ctx.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
