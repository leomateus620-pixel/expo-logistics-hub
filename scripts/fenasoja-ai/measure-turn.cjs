// Timing with real WebAudio frames, HTTP and PostgreSQL, but synthetic Scribe and device TTS.
// The callback marks scheduling of the approved utterance, not audible output on real hardware.
const { open, launch, folder } = require('./browser.cjs');
const { setup, cmd, waitFor, pause } = require('./voice-browser.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const report = [];
const measure = (values) =>
  [0.5, 0.95].map((q) => +values.sort((a, b) => a - b)[Math.ceil(values.length * q) - 1].toFixed(1));
const batches = Number(process.argv[2] || 5);
async function batch(browser, width, index) {
  const events = [];
  const f = setup(1);
  const app = await open(browser, {
    ...f,
    width,
    height: 825,
    options: width < 500 ? { isMobile: true, hasTouch: true } : {},
  });
  const { page, context, panel } = app;
  page.on('response', (r) => {
    if (!r.url().endsWith('functions/v1/fenasoja-ai')) return;
    const metrics = r.headers()['server-timing'];
    if (metrics)
      events.push({
        kind: r.request().postDataJSON().command.kind,
        ...Object.fromEntries(
          [...metrics.matchAll(/(\w+);dur=([\d.]+)/g)].map(([, key, val]) => [key, Number(val)]),
        ),
      });
  });
  const now = () => page.evaluate(() => performance.now());
  try {
    await app.ready();
    await cmd(app, 'Conversar por voz').click();
    await page.evaluate(() => {
      const shell = document.querySelector('[data-fenasoja-ai]');
      shell.addEventListener('click', () => (window.qa.click = performance.now()), {
        once: true,
        capture: true,
      });
      const observer = new MutationObserver(() => {
        if (!shell.textContent.includes('Conectando')) return;
        requestAnimationFrame(() => (window.qa.paint = performance.now()));
        observer.disconnect();
      });
      observer.observe(shell, { childList: true, subtree: true });
    });
    await cmd(app, 'Ativar microfone').click();
    await waitFor(() => f.samples.length > 3, 'no mic');
    const started = Date.now();
    const localFeedback = await page.evaluate(() => qa.paint - qa.click);
    assert.ok(Number.isFinite(localFeedback));
    for (const [i, phrase] of ['O que eu tenho hoje?', 'E amanhã?'].entries()) {
      events.length = 0;
      await page.evaluate(() => qa.sound(320));
      await pause(320);
      const end = await page.evaluate(() => qa.soundStart + 320);
      f.changes.send(phrase.slice(0, 6), false);
      await pause(700);
      const commit = await now();
      f.changes.send(phrase);
      await page.waitForFunction((i) => qa.plays.length === i + 1, i, { timeout: 6500, polling: 20 });
      const { first, interrupt } = await page.evaluate(
        (i) => ({ first: qa.plays[i].at, interrupt: i ? qa.cancels.at(-1) - qa.soundStart : undefined }),
        i,
      );
      const api = events.filter((x) => ['say', 'check'].includes(x.kind));
      assert.equal(api.filter((x) => x.kind === 'say').length, 1);
      assert.ok(api.some((x) => x.kind === 'check'));
      assert.match(await panel.innerText(), i ? /sete da noite/ : /dois compromissos/);
      const sum = (k) => api.reduce((n, m) => n + m[k], 0);
      const box = {
        width,
        index,
        first: i === 0,
        localFeedback,
        interrupt,
        finalDelay: commit - end,
        callback: first - end,
        afterCommit: first - commit,
        db: sum('db'),
        tools: sum('tool'),
        logic: sum('logic'),
      };
      assert.ok(!i || Number.isFinite(interrupt));
      report.push(box);
      fs.writeFileSync(path.join(folder, 'turns.json'), JSON.stringify(report, null, 2));
    }
    assert.deepEqual(app.errors, []);
    console.log('OK', width, index);
    return started;
  } finally {
    await context.close();
  }
}
(async () => {
  const b = await launch();
  try {
    let last;
    for (let i = 0; i < batches; i++)
      for (const width of [1280, 390]) {
        if (last) await pause(Math.max(0, 11000 + last - Date.now()));
        last = await batch(b, width, i);
      }
    for (const width of [1280, 390])
      for (const first of [true, false]) {
        const rows = report.filter((x) => x.width === width && x.first === first);
        console.log(
          JSON.stringify({
            width,
            first,
            ...Object.fromEntries(
              ['localFeedback', 'interrupt', 'finalDelay', 'callback', 'afterCommit', 'db', 'tools', 'logic']
                .filter((k) => rows.every((x) => Number.isFinite(x[k])))
                .map((k) => [k, measure(rows.map((x) => x[k]))]),
            ),
          }),
        );
      }
  } finally {
    await b.close();
  }
})();
