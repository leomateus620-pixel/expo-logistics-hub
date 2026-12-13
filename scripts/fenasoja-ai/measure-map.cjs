// Use only the repository's local management fixture and prebuilt client files.
// Read-only synthetic map. No production traffic, tokens, microphone or model requests.
const { launch } = require('./browser.cjs');
const { install } = require('../internal-ground/fixture.cjs');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [inventory, off, on, repetitions = '2'] = process.argv.slice(2);
const tables = JSON.parse(fs.readFileSync(inventory));
tables.commercial_map_user_preferences = [
  {
    quality: 'fluidity',
    appearance: 'warm-natural',
    rain_enabled: true,
    night_enabled: true,
    hydrology_enabled: true,
  },
];
const percentile = (values, share) =>
  +values
    .slice()
    .sort((a, b) => a - b)
    [Math.ceil(values.length * share) - 1].toFixed(1);
async function measure(browser, enabled) {
  const { preview } = await import('vite');
  console.log('Abertura', enabled);
  const server = await preview({
    configFile: false,
    build: { outDir: path.resolve(enabled ? on : off) },
    preview: { host: '127.0.0.1', port: 55143, strictPort: true, open: false },
  });
  const base = 'http://127.0.0.1:55143';
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    serviceWorkers: 'block',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    deviceScaleFactor: 1,
  });
  const errors = [];
  try {
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    await ctx.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(base + '/')
        ? r.continue()
        : r.abort(),
    );
    const api = await install(ctx, tables);
    await ctx.addInitScript(() => {
      const inspector = (window.__THREE_DEVTOOLS__ = new EventTarget());
      const scenes = [];
      inspector.addEventListener('observe', (e) => {
        if (e.detail.isScene) scenes.push(new WeakRef(e.detail));
      });
      window.qaRoot = () =>
        scenes
          .map((w) => w.deref()?.__r3f?.root?.getState())
          .find((s) => s?.controls && s.gl.domElement.isConnected);
      const native = HTMLCanvasElement.prototype.getContext;
      const contexts = new WeakSet();
      window.qaGL = { total: 0, assistant: 0, draws: 0 };
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        const result = native.call(this, kind, ...args);
        if (result && !contexts.has(result)) {
          contexts.add(result);
          if (kind.includes('webgl')) {
            window.qaGL.total++;
            if (this.closest('[data-fenasoja-ai]')) window.qaGL.assistant++;
          } else if (kind === '2d' && this.closest('[data-fenasoja-ai]')) {
            const clear = result.clearRect;
            result.clearRect = function (...args) {
              window.qaGL.draws++;
              return clear.apply(this, args);
            };
          }
        }
        return result;
      };
      const observer = new MutationObserver(() => {
        if (
          document.querySelector('canvas[data-commercial-map-ready=true]') &&
          !document.querySelector('[data-map-boot]')
        ) {
          window.qaLoaded = performance.now();
          observer.disconnect();
        }
      });
      observer.observe(document, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-commercial-map-ready'],
      });
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.name + ' ' + e.message.slice(0, 95)));
    await page.goto(base + '/mapa-comercial', { waitUntil: 'commit' });
    try {
      await page.waitForFunction(() => window.qaRoot() && window.qaLoaded, null, { timeout: 90000 });
      await page.waitForFunction(
        () =>
          document.querySelector('canvas[data-commercial-map-ready=true]')?.dataset.commercialMapHydration ===
          'complete',
        null,
        { timeout: 60000 },
      );
    } catch (e) {
      console.log(
        'boot',
        errors,
        await page.evaluate(() => [
          window.qaGL,
          !!window.qaRoot(),
          window.qaLoaded,
          location.pathname,
          document.body.innerText.slice(0, 240),
        ]),
      );
      throw e;
    }
    console.log('Mapa hidratado', enabled);
    if (enabled) await page.locator('[data-fenasoja-ai][data-mode=compact]').waitFor({ timeout: 10000 });
    const result = await page.evaluate(async () => {
      const root = window.qaRoot(),
        gl = root.gl;
      const times = [],
        draws = [],
        initialDraws = window.qaGL.draws;
      const ctx = gl.getContext(),
        ext = ctx.getExtension('WEBGL_debug_renderer_info');
      const renderer = ext && ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      let last = gl.info.render.frame;
      await new Promise((done, reject) => {
        const fail = setTimeout(() => reject(Error('Incomplete map frames')), 90000);
        function step(t) {
          if (last !== gl.info.render.frame) {
            last = gl.info.render.frame;
            times.push(t);
            draws.push(gl.info.render.calls);
          }
          if (times.length >= 125) {
            clearTimeout(fail);
            done();
            return;
          }
          root.invalidate();
          requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
      return {
        renderer,
        controls: !!document.querySelector('[data-fenasoja-ai]'),
        loaded: Math.round(window.qaLoaded),
        gl: window.qaGL.total,
        extra: window.qaGL.assistant,
        repaints: window.qaGL.draws - initialDraws,
        frames: times.slice(5).map((v, i) => v - times[i + 4]),
        buffer: [ctx.drawingBufferWidth, ctx.drawingBufferHeight],
        calls: draws.slice(5),
      };
    });
    assert.equal(result.controls, enabled);
    assert.equal(result.extra, 0);
    assert.equal(result.repaints, 0);
    assert.equal(result.frames.length, 120);
    assert.deepEqual(errors, []);
    assert.deepEqual(api.mutations, []);
    assert.ok(!api.mocked.some((r) => r.path.endsWith('/fenasoja-ai')));
    const { frames, calls, ...other } = result;
    const record = {
      ...other,
      calls: percentile(calls, 0.5),
      p50: percentile(frames, 0.5),
      p95: percentile(frames, 0.95),
    };
    console.log(JSON.stringify(record));
    return result;
  } finally {
    await ctx.close();
    await server.close();
  }
}
(async () => {
  const browser = await launch(
    'chrome',
    process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
  );
  try {
    const samples = [];
    for (let i = 0; i < Number(repetitions); i++) {
      for (const flag of i % 2 ? [true, false] : [false, true]) samples.push(await measure(browser, flag));
    }
    for (const enabled of [false, true]) {
      const group = samples.filter((s) => s.controls === enabled);
      const frames = group.flatMap((s) => s.frames);
      console.log(
        JSON.stringify({
          enabled,
          n: frames.length,
          ready: percentile(
            group.map((x) => x.loaded),
            0.5,
          ),
          fps: +((1000 * frames.length) / frames.reduce((a, b) => a + b)).toFixed(2),
          p50: percentile(frames, 0.5),
          p95: percentile(frames, 0.95),
        }),
      );
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
