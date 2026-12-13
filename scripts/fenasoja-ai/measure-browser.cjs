// Two production builds targeting the disposable loopback server. No production session is accepted.
const { open, launch, base, folder } = require('./browser.cjs');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const observations = [];
const samples = +(process.argv[2] || 8);
const quantiles = (numbers) =>
  [0.5, 0.95].map((q) =>
    numbers.length ? +numbers.sort((a, b) => a - b)[Math.ceil(q * numbers.length) - 1].toFixed(1) : null,
  );
async function run(browser, enabled, width, idx) {
  const root = path.join(folder, 'perf-' + enabled);
  const scriptCount = { chunks: 0, voice: 0, scene: 0, assistant: 0, hello: 0 };
  const route = async (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== base) throw Error('Only local requests allowed');
    if (/^\/(rest|auth|functions|storage|qa)\//.test(url.pathname)) {
      if (url.pathname.endsWith('/fenasoja-ai') && r.request().postDataJSON().command.kind === 'hello')
        scriptCount.hello++;
      return;
    }
    const resource = url.pathname === '/portal' ? 'index.html' : decodeURIComponent(url.pathname).slice(1);
    const file = path.resolve(root, resource);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      await r.abort();
      return true;
    }
    if (resource.endsWith('.js')) {
      scriptCount.chunks++;
      if (/\/(input|output|recorder\.worklet)-/.test(resource)) scriptCount.voice++;
      if (/\/(three|CommercialMapPage|ShareChart)-/i.test(resource)) scriptCount.scene++;
      if (/\/Assistant-/.test(resource)) scriptCount.assistant++;
    }
    await r.fulfill({ path: file });
    return true;
  };
  const voice = (page) =>
    page.addInitScript(() => {
      const times = (window.qaTimed = {});
      function tick() {
        const hub = document.querySelector('nav.fenasoja-portal__hub');
        if (hub?.querySelector('a,button') && hub.clientWidth) times.hub ??= performance.now();
        if (document.querySelector('[data-fenasoja-ai] [data-state], [data-fenasoja-ai][data-mode=welcome]'))
          times.entry ??= performance.now();
        if (!times.hub && performance.now() < 9000) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  const { context, page, panel, errors } = await open(browser, {
    width,
    height: 825,
    route,
    voice,
    options: width < 500 ? { isMobile: true, hasTouch: true } : {},
  });
  try {
    await page.waitForFunction(() => window.qaTimed.hub > 0, null, { timeout: 8500 });
    if (enabled) await panel.locator('text=Opa, Leonardo!').first().waitFor({ timeout: 5000 });
    else {
      await page.waitForTimeout(270);
      assert.equal(await panel.count(), 0);
    }
    if (enabled)
      await page
        .getByRole('button', { name: /Recolher saudação|Minimizar assistente/ })
        .first()
        .click({ timeout: 600 })
        .catch(() => {});
    let cpu = null;
    if (idx < 4) {
      await page.waitForTimeout(770);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Performance.enable');
      const metrics = async () =>
        Object.fromEntries(
          (await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]),
        );
      const before = await metrics();
      await page.waitForTimeout(1800);
      const after = await metrics();
      cpu = (100 * (after.TaskDuration - before.TaskDuration)) / (after.Timestamp - before.Timestamp);
      await cdp.detach();
    }
    const perf = await page.evaluate(() => ({
      ...window.qaTimed,
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    }));
    assert.equal(scriptCount.voice, 0);
    assert.equal(scriptCount.hello, +enabled);
    assert.equal(scriptCount.assistant, +enabled);
    assert.deepEqual(errors, []);
    const row = { width, enabled, idx, perf, cpu, ...scriptCount };
    observations.push(row);
    fs.writeFileSync(path.join(folder, 'timing.json'), JSON.stringify(observations, null, 2));
    console.log(width, enabled, idx, Math.round(perf.hub), cpu?.toFixed(2), scriptCount.scene);
  } catch (e) {
    console.log(
      'Failure',
      scriptCount,
      errors,
      await page.evaluate(() => document.body.innerText.slice(0, 180)),
    );
    throw e;
  } finally {
    await context.close();
  }
}
(async () => {
  const b = await launch();
  try {
    for (let i = 0; i < samples; i++)
      for (const width of [1280, 390])
        for (const enabled of i % 2 ? [true, false] : [false, true]) await run(b, enabled, width, i);
    for (const width of [1280, 390])
      for (const flag of [false, true]) {
        const rows = observations.filter((x) => x.enabled === flag && x.width === width);
        console.log(
          JSON.stringify({
            width,
            flag,
            hub: quantiles(rows.map((x) => x.perf.hub)),
            fcp: quantiles(rows.map((x) => x.perf.fcp || 0)),
            cpu: quantiles(rows.map((x) => x.cpu).filter((x) => x != null)),
          }),
        );
      }
  } finally {
    await b.close();
  }
})();
