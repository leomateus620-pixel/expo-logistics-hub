// Run against the isolated Vite host. Do not take screenshots in a timed run.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const base = process.argv[2] ?? 'http://127.0.0.1:4180';
const runs = Number(process.argv[3] ?? 3);
const trace = process.argv.includes('--trace');

async function measure(profile, iteration) {
  const mobile = profile !== 'desktop';
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      deviceScaleFactor: mobile ? 3 : 2, isMobile: mobile, hasTouch: mobile,
      reducedMotion: 'no-preference', locale: 'pt-BR',
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    if (profile === 'cpu4') {
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    await page.addInitScript(instrument => {
      const samples = window.orbitSamples = { frames: [], lateLinks: [] };
      if (instrument) {
        const prototype = WebGL2RenderingContext.prototype;
        const link = prototype.linkProgram;
        prototype.linkProgram = function (program) {
          const elapsed = Number(this.canvas.dataset?.elapsed);
          if (elapsed > 0) samples.lateLinks.push(elapsed);
          return link.call(this, program);
        };
      }
      function sample(raf) {
        const now = performance.now();
        const canvas = document.querySelector('.alvorada-intro canvas');
        const elapsed = Number(canvas?.dataset.elapsed);
        if (Number.isFinite(elapsed) && samples.frames.at(-1)?.elapsed !== elapsed) {
          samples.frames.push({ elapsed, raf, now });
        }
        if (!(elapsed >= 5.8) && now < 30000) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }, trace);
    await page.goto(new URL('/scripts/alvorada-host-qa.html', base).href);
    await page.waitForFunction(() => window.orbitSamples.frames.at(-1)?.elapsed >= 5.8);
    const { frames, lateLinks } = await page.evaluate(() => window.orbitSamples);
    const gaps = frames.slice(1).map((frame, i) => frame.raf - frames[i].raf).sort((a, b) => a - b);
    console.log(JSON.stringify({
      profile, iteration, chrome: browser.version(), firstMs: frames[0].now,
      p95Ms: gaps[Math.ceil(gaps.length * 0.95) - 1], maxMs: gaps.at(-1),
      lateLinks: trace ? lateLinks : undefined, errors,
    }));
    if (errors.length || lateLinks.length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

for (let i = 1; i <= runs; i++) {
  for (const profile of ['desktop', 'mobile', 'cpu4']) await measure(profile, i);
}
