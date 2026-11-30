// Synthetic production builds, loopback only. CDP counts compressed transfer
// bytes; normal browser caching is enabled throughout the cold/warm pair.
const fs = require('node:fs');
const { launch, context, park, area } = require('./browser-common.cjs');
const out = 'docs/validation/public-park/performance.json';
const sectors = ['exporural', 'industria-comercio-servicos-externo', 'espaco-automovel'];
const targets = [
  ['parque', park, '.park-scene[data-ready=true] canvas'],
  ['lista-parque', park + '?vista=lista', '.park-lists .public-map-list li button'],
  ...sectors.map((s) => ['dedicado-' + s, area(56331, s), '.public-map-canvas canvas[data-commercial-map-ready=true]']),
  ['lista-dedicada', area(56331, 'exporural'), '.public-map-list li button'],
  [
    'gestao',
    'http://127.0.0.1:56331/__dev/commercial-map-rendering?persistedStage=1&benvenutoQa=1',
    'canvas[data-commercial-map-ready=true]',
  ],
];
const pct = (a, q) => (a.length ? a.slice().sort((x, y) => x - y)[Math.ceil(q * a.length) - 1] : null);
(async () => {
  const browser = await launch();
  const report = { browser: browser.version(), latencyMs: 35, downloadMbps: 8, uploadMbps: 2, rows: [] };
  try {
    for (const mobile of [false, true])
      for (const [name, url, selector] of targets) {
        const ctx = await context(browser, mobile),
          p = await ctx.newPage();
        p.setDefaultTimeout(70000);
        if (name === 'lista-dedicada')
          await p.addInitScript(() =>
            sessionStorage.setItem(
              'public-map-navigation:' + location.pathname,
              JSON.stringify({ savedAt: Date.now(), viewMode: 'list' }),
            ),
          );
        const cdp = await ctx.newCDPSession(p);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', {
          offline: false,
          latency: 35,
          downloadThroughput: 8e6 / 8,
          uploadThroughput: 2e6 / 8,
        });
        if (mobile) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
        for (const cache of ['cold', 'warm']) {
          let bytes = 0;
          const complete = (e) => {
            bytes += e.encodedDataLength;
          };
          cdp.on('Network.loadingFinished', complete);
          const row = { name, profile: mobile ? 'celular' : 'desktop', cache };
          try {
            await p.goto(url, { waitUntil: 'commit', timeout: 90000 });
            await p.locator(selector).first().waitFor({ state: 'visible', timeout: 90000 });
            row.usableMs = Math.round(await p.evaluate(() => performance.now()));
            row.transferredBytes = bytes;
            if (!name.startsWith('lista')) {
              // Only pose the test camera after measuring the normal entry. All
              // builds use the same world coordinates and WebGL renderer for gestures.
              await p.waitForFunction(() => window.qaRoot()?.controls != null, null, { timeout: 16000 });
              await p.evaluate(() => {
                const s = window.qaRoot();
                const aspect = s.size.width / s.size.height,
                  range = aspect < 1 ? 2 : 1;
                s.camera.position.set(2 * range, 92 * range, 75 * range - 9);
                s.controls.target.set(0, 0, -9);
                s.camera.zoom = 1;
                s.camera.fov = 38;
                s.camera.clearViewOffset();
                s.camera.updateProjectionMatrix();
                s.controls.update();
                s.invalidate();
              });
              const original = await p.evaluate(() => {
                const s = window.qaRoot();
                return { position: s.camera.position.toArray(), target: s.controls.target.toArray() };
              });
              row.pose = original;
              const box = await p.locator('canvas').first().boundingBox();
              await p.evaluate(() => {
                window.qaFrames = [];
                window.qaMeasuring = true;
                let last = 0;
                const frame = (n) => {
                  if (last) qaFrames.push(n - last);
                  last = n;
                  if (qaMeasuring) requestAnimationFrame(frame);
                };
                requestAnimationFrame(frame);
              });
              const x = box.x + box.width * 0.55,
                y = box.y + box.height * 0.55;
              if (mobile) {
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
                for (let i = 1; i <= 18; i++) {
                  await cdp.send('Input.dispatchTouchEvent', {
                    type: 'touchMove',
                    touchPoints: [{ x: x + i * 2, y: y + i }],
                  });
                  await p.waitForTimeout(22);
                }
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
              } else {
                await p.mouse.move(x, y);
                await p.mouse.down();
                for (let i = 1; i <= 18; i++) {
                  await p.mouse.move(x + i * 2, y + i);
                  await p.waitForTimeout(22);
                }
                await p.mouse.up();
              }
              await p.mouse.wheel(0, -85);
              await p.waitForTimeout(600);
              const sample = await p.evaluate(() => {
                window.qaMeasuring = false;
                const state = window.qaRoot(),
                  gl = state.gl,
                  ctx = gl.getContext(),
                  dbg = ctx.getExtension('WEBGL_debug_renderer_info');
                return {
                  frames: qaFrames.filter((n) => n > 0),
                  geometries: gl.info.memory.geometries,
                  textures: gl.info.memory.textures,
                  drawCalls: gl.info.render.calls,
                  triangles: gl.info.render.triangles,
                  losses: window.__commercialMapRuntimeDiagnostics?.contextLost ?? 0,
                  gpu: dbg ? ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER),
                };
              });
              row.frameP95Ms = Math.round(pct(sample.frames, 0.95) * 10) / 10;
              row.frames = sample.frames.length;
              delete sample.frames;
              Object.assign(row, sample);
            }
          } catch (e) {
            row.error = String(e.message).split('\n')[0].slice(0, 155);
          }
          cdp.off('Network.loadingFinished', complete);
          report.rows.push(row);
          fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
          console.log(name, row.profile, cache, row.usableMs, row.transferredBytes, row.frameP95Ms, row.error || '');
        }
        await ctx.close();
      }
  } finally {
    await browser.close();
  }
  if (report.rows.some((row) => row.error)) process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
