// Run on the disposable AI_QA_DAILY=1 preview. No external requests or personal data.
const { launch, open, base, folder } = require('./browser.cjs');
const { setup, cmd, waitFor } = require('./voice-browser.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

async function journey(browser) {
  const visit = async (label, width, sid, voiceOn) => {
    const f = setup(1);
    const options = { timezoneId: 'Asia/Tokyo', recordVideo: { dir: folder, size: { width, height: 820 } } };
    const app = await open(browser, {
      ...f,
      width,
      height: 820,
      sid,
      settings: { greeting: voiceOn, handsFree: true },
      options,
    });
    const finish = async () => {
      const video = app.page.video();
      await app.context.close();
      await video.saveAs(path.join(folder, label + '.webm'));
    };
    await app.ready();
    const { page, panel } = app;
    assert.deepEqual(app.errors, []);
    assert.equal(await page.evaluate(() => window.qa.opens), 0);
    assert.equal(
      await panel.evaluate(
        (p) => p.scrollWidth <= p.offsetWidth && document.body.scrollWidth <= window.innerWidth,
      ),
      true,
    );
    const plays = () => page.evaluate(() => window.qa.plays.length);
    console.log(
      label,
      f.calls.map((c) => c.step || c.kind),
    );
    if (label === 'segundo-acesso') {
      assert.equal(await panel.getAttribute('data-mode'), 'compact');
      assert.equal(await plays(), 0);
      await app.snap(label, true);
      await panel.locator('.fa-launch').click();
      await cmd(app, 'Resumo de hoje').click();
      await cmd(app, 'Ver compromisso').waitFor({ timeout: 4000 });
      assert.doesNotMatch(await panel.innerText(), /café/);
      await app.snap('manual');
    } else {
      await cmd(app, 'Ver compromisso').waitFor({ timeout: 4000 });
      assert.equal(await panel.getAttribute('data-mode'), 'welcome');
      const text = await panel.innerText();
      if (label === 'primeiro-acesso') {
        assert.match(text, /Fer!/);
        assert.match(text, /café/);
        await waitFor(() => plays().then((n) => n === 1), 'fala única');
        assert.doesNotMatch(
          await page.evaluate(() => window.qa.plays[0].text),
          /planejamento|15:00|Casa Fenasoja/,
        );
        await app.snap(label, true);
        await app.snap(label + '-card');
        await cmd(app, 'Conversar').click();
        assert.equal(await page.evaluate(() => window.speechSynthesis.speaking), false);
        await app.ask('E amanhã?');
        await panel.locator('[data-card=agenda]').waitFor({ timeout: 4000 });
        assert.match(await panel.innerText(), /coordenação/i);
        await app.snap('amanha');
      } else {
        assert.doesNotMatch(text, /café/);
        assert.match(text, /Visita técnica ao parque/);
        assert.equal(await plays(), 0);
        await app.snap(label, true);
        await app.snap(label + '-card');
        await cmd(app, 'Ver compromisso').click();
        await page.waitForURL(/cronograma-eventos\?event=[a-f0-9-]{36}/, { timeout: 6000 });
        await page.getByText('Visita técnica ao parque', { exact: true }).first().waitFor({ timeout: 8500 });
        await page.waitForTimeout(1300);
        await page.screenshot({ path: path.join(folder, 'compromisso.png') });
      }
    }
    await finish();
  };
  await visit('primeiro-acesso', 1280, 906, true);
  await visit('segundo-acesso', 390, 907, true);
  const result = await fetch(base + '/qa/next', { method: 'POST' });
  assert.equal(await result.json(), true);
  await visit('dia-seguinte', 390, 908, false);
}
// The server has committed consumption. An end-to-end deadline must not
// discard a valid response in flight just because preparation was slow.
async function slow(browser) {
  const f = setup(1);
  const app = await open(browser, {
    ...f,
    settings: { greeting: true },
    route: async (r) => {
      await f.route(r);
      if (!r.request().url().endsWith('/functions/v1/fenasoja-ai')) return;
      const { step } = r.request().postDataJSON().command;
      if (!['prepare', 'consume'].includes(step)) return;
      const response = await r.fetch();
      await new Promise((resolve) => setTimeout(resolve, 3100));
      await r.fulfill({ response }).catch(() => {});
      return true;
    },
  });
  try {
    await app.ready();
    await cmd(app, 'Ver compromisso').waitFor({ timeout: 9800 });
    await waitFor(() => f.calls.some((c) => c.step === 'audio'), 'no playback');
    for (const step of ['prepare', 'consume', 'presented', 'audio'])
      assert.equal(f.calls.filter((c) => c.step === step).length, 1);
    assert.deepEqual(await app.page.evaluate(() => [qa.opens, qa.plays.length]), [0, 1]);
    console.log('OK • 2 × 3100 ms, uma apresentação, uma locução e zero capturas');
  } finally {
    await app.context.close();
  }
}
async function measure(browser, n) {
  const samples = [];
  const baseline = process.argv.includes('--baseline');
  for (let i = 0; i < n; i++) {
    const f = setup(1);
    const a = await open(browser, {
      ...f,
      settings: { greeting: true },
      sid: 920 + i,
      voice: async (page) => {
        await f.voice(page);
        await page.addInitScript(() => {
          const m = (window.timing = { frames: [] });
          let last;
          const frame = (time) => {
            if (last && m.frames.length < 30) m.frames.push(time - last);
            last = time;
            if (m.frames.length < 30) requestAnimationFrame(frame);
          };
          const observer = new MutationObserver(() => {
            const el = document.querySelector('[data-fenasoja-ai]');
            if (!el) return;
            if (!m.ready) m.ready = performance.now();
            if (el.dataset.mode === 'welcome' && /Fer[!,]|Leonardo!/.test(el.innerText)) {
              m.useful = performance.now();
              requestAnimationFrame(frame);
              observer.disconnect();
            }
          });
          observer.observe(document, {
            subtree: true,
            childList: true,
            attributes: true,
            characterData: true,
          });
        });
      },
    });
    try {
      await a.ready();
      await a.page
        .waitForFunction(
          () => window.timing.useful && window.qa.plays.length && window.timing.frames.length === 30,
          undefined,
          { timeout: 5500 },
        )
        .catch(async (e) => {
          console.log(
            i,
            f.calls.map((c) => c.step || c.kind),
            await a.page.evaluate(() => [timing.useful, qa.plays.length, timing.frames.length]),
            await a.panel.getAttribute('data-mode'),
          );
          throw e;
        });
      const metrics = await a.page.evaluate(() => {
        const m = window.timing;
        const button = document.querySelector('[data-mode=welcome] button[aria-label*="Recolher"]');
        const start = performance.now();
        button.click();
        return new Promise((resolve) =>
          requestAnimationFrame(() =>
            resolve({
              ready: m.ready,
              useful: m.useful - m.ready,
              audio: window.qa.plays[0].at - m.ready,
              input: performance.now() - start,
              frames: m.frames,
            }),
          ),
        );
      });
      samples.push(metrics);
    } finally {
      await a.context.close();
    }
    if (!baseline) assert.equal(await (await fetch(base + '/qa/next', { method: 'POST' })).json(), true);
  }
  const out = {};
  for (const k of Object.keys(samples[0])) {
    const v = samples.flatMap((o) => o[k]).sort((a, b) => a - b);
    out[k] = [0.5, 0.95].map((q) => Math.round(v[Math.ceil(q * v.length) - 1] * 10) / 10);
  }
  console.log(n, out);
  fs.writeFileSync(
    path.join(folder, baseline ? 'before.json' : 'after.json'),
    JSON.stringify({ n, out, samples }),
  );
}
(async () => {
  const browser = await launch('chrome', ['--autoplay-policy=no-user-gesture-required']);
  try {
    if (process.argv[2] === '--measure') await measure(browser, Number(process.argv[3] || 10));
    else if (process.argv[2] === '--slow') await slow(browser);
    else await journey(browser);
  } finally {
    await browser.close();
  }
})();
