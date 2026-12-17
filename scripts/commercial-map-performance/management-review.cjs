// Production build, ordinary /mapa-comercial admission, local synthetic PostgREST rows.
// Rendering and user-input timings use the browser clock. No production credentials or requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { install } = require('../internal-ground/fixture.cjs');
const { views } = require('./park-appearance.cjs');
const [port, inventory, output] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !output) throw Error('Expected loopback port, inventory JSON and output directory');
const tables = JSON.parse(fs.readFileSync(inventory));
// Read-only synthetic account. Leave the adaptive controller in charge of
// resolving Fluidez and Detalhe, including the actual framebuffer and tier.
const preference = process.env.MAP_REVIEW_QUALITY;
const selectionProbe = process.env.MAP_REVIEW_SELECTION === '1';
if(selectionProbe) assert(preference && !process.env.MAP_REVIEW_PORTAL);
if (preference) {
  assert(['auto', 'fluidity', 'detail'].includes(preference));
  tables.commercial_map_user_preferences = [{
    quality: preference, appearance: 'warm-natural', rain_enabled: true, night_enabled: true, hydrology_enabled: true,
  }];
}
const capture = process.env.MAP_REVIEW_CAPTURE === '1';
const slowNetwork = process.env.MAP_REVIEW_NETWORK === '8mbps';
const warm = process.env.MAP_REVIEW_REOPEN === '1';
const portal = process.env.MAP_REVIEW_PORTAL;
const paired = process.env.MAP_REVIEW_PAIR === '1';
if (paired && (portal || warm || capture || process.env.MAP_REVIEW_PROFILE || process.env.MAP_REVIEW_VIDEO)) {
  throw Error('Use paired timings separately from other scenarios and captures');
}
if (portal && !['immediate', 'prewarmed'].includes(portal)) throw Error('Unexpected Portal scenario');

async function run() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const fixture = await install(ctx, tables, { network: true });
  await ctx.addInitScript(() => {
    localStorage.setItem('commercial-map:appearance', 'warm-natural');
    const inspector = window.__THREE_DEVTOOLS__ = new EventTarget();
    const scenes = [];
    inspector.addEventListener('observe', e => { if (e.detail.isScene) scenes.push(new WeakRef(e.detail)); });
    window.reviewRoot = () => scenes.map(item => item.deref()?.__r3f?.root?.getState()).find(s => s?.controls && s.gl.domElement.isConnected);
    window.reviewTimes = {};
    performance.setResourceTimingBufferSize(2000);
    const observer = new MutationObserver(() => {
      const times = window.reviewTimes;
      if (!times.shell && document.querySelector('.commercial-map-shell, [data-map-boot]')) times.shell = performance.now();
      if (!times.loaderClosed && document.querySelector('canvas[data-commercial-map-ready=true]') && !document.querySelector('[data-map-boot]')) times.loaderClosed = performance.now();
      const heading = document.querySelector('.commercial-map-details-panel h2');
      if (times.click && !times.sheet && /Lote 0?1.*Quadra D/i.test(heading?.textContent || '')) {
        times.sheet = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => { times.sheetFrame = performance.now(); }));
      }
    });
    observer.observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-commercial-map-ready'] });
  });
  if (portal || warm) await ctx.addInitScript(() => performance.setResourceTimingBufferSize(2000));
  if (portal) await ctx.addInitScript(() => {
    if (!PerformanceObserver.supportedEntryTypes.includes('longtask')) return;
    window.portalLongTasks = [];
    new PerformanceObserver(list => {
      for (const task of list.getEntries()) window.portalLongTasks.push([task.startTime, task.duration]);
    }).observe({ type: 'longtask', buffered: true });
  });
  const page = await ctx.newPage();
  const report = { browser: browser.version(), environment: 'local integrated, synthetic session and synthetic PostgREST',
    network: slowNetwork ? '8 Mb/s down, 2 Mb/s up, 35 ms (app and fixture API)' : 'loopback',
    viewport: [1366, 768], reopen: warm, poses: [], errors: [] };
  const cdp = await ctx.newCDPSession(page);
  if (slowNetwork) await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: 1000000, uploadThroughput: 250000, latency: 35 });
  page.on('pageerror', error => report.errors.push(error.message));
  const trace = process.env.MAP_REVIEW_PROFILE === '1';
  const traceEvents = [];
  if (trace) {
    cdp.on('Tracing.dataCollected', ({ value }) => {
      // Keep pipeline events and durations. Drop event args, including URLs,
      // request headers and screenshots, from the shareable trace.
      for (const { name, cat, ts, dur, ph, pid, tid } of value) {
        if (name.startsWith('commercial-map:') || ['RunTask','ParseHTML','EvaluateScript','Layout','Paint',
          'DrawFrame','Commit','SubmitCompositorFrame','Display::DrawAndSwap','Display::FrameDisplayed',
          'FramePresented','SwapBuffers','PipelineReporter','RasterTask','FunctionCall','V8.CompileCode','UpdateLayoutTree','GPUTask'].includes(name)) {
          traceEvents.push({ name, cat, ts, dur, ph, pid, tid });
        }
      }
    });
    await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline.frame,blink.user_timing,toplevel,cc,gpu,viz,benchmark', transferMode: 'ReportEvents' });
  }
  const ready = () => page.waitForFunction(() => window.reviewRoot() && window.reviewTimes.loaderClosed);
  const canvas = page.locator('.commercial-map-canvas canvas');
  try {
    const origin = 'http://127.0.0.1:' + port;
    if (portal) {
      if (portal === 'immediate') await ctx.addInitScript(() => {
        Object.defineProperty(navigator.connection, 'saveData', { get: () => true });
      });
      await page.goto(origin + '/portal', { waitUntil: 'commit' });
      const link = page.locator('.portal-primary-entry__control[href="/mapa-comercial"]').first();
      await link.waitFor();
      const linkVisible = await page.evaluate(() => performance.now());
      if (portal === 'prewarmed') {
        await page.waitForFunction(() => performance.getEntriesByName('portal-prewarm:complete').length > 0, null, { timeout: 90000 }).catch(async error => {
          const stages = await page.evaluate(() => (window.__commercialMapPrewarm?.events ?? []).map(e => e.name));
          throw Error('Portal prewarm did not finish: ' + JSON.stringify(stages), { cause: error });
        });
      }
      report.portal = await page.evaluate(({ scenario, linkVisible }) => ({
        scenario, linkVisible, canvases: document.querySelectorAll('canvas').length,
        mapCanvases: document.querySelectorAll('.commercial-map-canvas canvas').length,
        prewarmEvents: performance.getEntriesByType('mark')
          .filter(mark => /^portal-prewarm:(start|complete|(modules|data|cpu|assets)(:start|:failed)?)$/.test(mark.name))
          .map(({ name, startTime }) => ({ name, at: startTime })),
        completedResources: performance.getEntriesByType('resource').length,
      }), { scenario: portal, linkVisible });
      await link.evaluate(el => el.addEventListener('click', () => {
        window.reviewTimes.portalClick = performance.now();
      }, { once: true }));
      await link.click();
      await page.waitForURL('**/mapa-comercial');
      report.portal.longTasksBeforeClick = await page.evaluate(() => window.portalLongTasks?.filter(([start]) => start < window.reviewTimes.portalClick));
    } else {
      await page.goto(origin + (selectionProbe ? '/mapa-comercial?externalLotPresentationQa=1' : preference ? '/mapa-comercial' : '/mapa-comercial?qualityQa=HIGH'), { waitUntil: 'commit' });
    }
    await ready();
    if (warm) {
      await page.waitForFunction(() => document.querySelector('canvas[data-commercial-map-ready]')?.dataset.commercialMapHydration === 'complete');
      report.beforeReload = await page.evaluate(() => ({
        closed: window.reviewTimes.loaderClosed, hydrated: performance.getEntriesByName('commercial-map:secondary-hydration-complete').at(-1)?.startTime,
        mapCanvases: document.querySelectorAll('.commercial-map-canvas canvas').length,
        completedRequests: performance.getEntriesByType('resource').length,
        transferBytes: performance.getEntriesByType('resource').reduce((total, r) => total + r.transferSize, 0),
      }));
      await page.reload({ waitUntil: 'commit' }); await ready();
    }
    await measure();
    if (paired) {
      fs.writeFileSync(path.join(output, 'cold.json'), JSON.stringify(report));
      report.reopen = true;
      await page.reload({ waitUntil: 'commit' });
      await ready();
      await measure();
    }
  } catch (error) {
    report.failure = error.message;
    report.screenText = (await page.locator('body').innerText()).slice(0, 1200);
    throw error;
  } finally {
    report.fixtureRequests = [...new Set(fixture.mocked.map(r => r.path.split('/').pop()))];
    report.rejected = fixture.mutations;
    fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(report, null, 2));
    await browser.close();
    fixture.close();
  }

  async function measure() {
    if (trace) await page.evaluate(() => { window.reviewTrace = true; });
    const box = await canvas.boundingBox();
    report.scene = box;
    const x = box.x + box.width * .8, y = box.y + box.height * .6;
    await page.mouse.move(x, y);
    await page.evaluate(() => {
      const root = window.reviewRoot(), prev = root.camera.matrixWorld.clone(), frame = root.gl.info.render.frame;
      root.gl.domElement.addEventListener('pointerdown', () => {
        window.reviewTimes.pointer = performance.now();
        if (window.reviewTrace) performance.mark('commercial-map:review-pointer');
        function sample() {
          if (root.gl.info.render.frame > frame && !root.camera.matrixWorld.equals(prev)) {
            if (window.reviewTrace) performance.mark('commercial-map:review-matrix-drawn');
            requestAnimationFrame(() => {
              if (window.reviewTrace) performance.mark('commercial-map:review-response');
              const d = root.gl.domElement.dataset;
              window.reviewTimes.gestureFrame = performance.now();
              window.reviewTimes.matrixDelta = Math.max(...prev.elements.map((x, i) => Math.abs(x - root.camera.matrixWorld.elements[i])));
              window.reviewTimes.valid = d.commercialMapEssentialReady === 'true' && root.controls.enabled &&
                root.gl.info.render.calls > 0 && JSON.parse(d.commercialMapRenderHealth).status === 'ready';
            });
          } else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      }, { once: true });
    });
    if (process.env.MAP_REVIEW_VIDEO === '1') await page.screencast.start({ path: path.join(output, 'percurso.webm'), size: { width: 960, height: 540 } });
    await page.mouse.down(); await page.mouse.move(x + 24, y + 9, { steps: 4 }); await page.mouse.up();
    await page.waitForFunction(() => window.reviewTimes.gestureFrame);
    // Use the cadastral centroid in the actual camera immediately after the first gesture.
    const entity = tables.map_entities.find(e => e.public_identifier === 'Q-D-01');
    const ring = tables.map_entity_geometries.find(g => g.entity_id === entity.id).geometry.coordinates[0];
    const corners = ring.slice(0, -1);
    const center = [0, 1].map(i => corners.reduce((n, p) => n + p[i], 0) / corners.length);
    const point = await page.evaluate(({center, entityId, selectionProbe}) => {
      const { camera, gl, scene } = window.reviewRoot();
      const v = camera.position.clone().set(center[0], .16, center[1]).project(camera);
      const r = gl.domElement.getBoundingClientRect();
      gl.domElement.addEventListener('pointerdown', () => { window.reviewTimes.click = performance.now(); }, { once: true });
      if (selectionProbe) {
        // Read the real surface (the frame only exists for sold or open lots).
        // The temporary lift is .035 on hover and .055 on selection.
        let surface;
        scene.traverseVisible(node => {
          if (node.userData.externalLotPresentationBatch?.[entityId] !== undefined) surface = node;
        });
        if (!surface) throw Error('Missing diagnostic mapping for Q-D-01');
        const id = surface.userData.externalLotPresentationBatch[entityId];
        const matrix = surface.matrix.clone();
        const previous = surface.onAfterRender;
        gl.domElement.addEventListener('click', () => {
          window.reviewTimes.nativeClick = performance.now();
          surface.onAfterRender = function(...args) {
            previous.apply(this, args);
            surface.getMatrixAt(id, matrix);
            if (args[2] !== camera || Math.abs(matrix.elements[13]-.055) > .00001) return;
            window.reviewTimes.selectedFrame = performance.now();
            surface.onAfterRender = previous;
          };
        }, { once: true, capture: true });
      }
      return [r.left + (v.x + 1) * r.width / 2, r.top + (1 - v.y) * r.height / 2];
    }, {center, entityId:entity.id, selectionProbe});
    await page.mouse.click(...point);
    const card = page.locator('.commercial-map-details-panel:visible');
    await page.waitForFunction(() => !!window.reviewTimes.sheetFrame);
    if (selectionProbe) await page.waitForFunction(() => window.reviewTimes.selectedFrame, null, { timeout: 5000 });
    report.selected = await card.locator('h2').first().innerText();
    assert.match(report.selected, /Lote 0?1.*Quadra D/i);
    await card.getByText(/1\.000,00/).first().waitFor();
    report.priceFrame = await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now()))));
    await card.getByRole('button', { name: /Fechar/ }).last().click();
    await page.waitForFunction(() => document.querySelector('canvas[data-commercial-map-ready]')?.dataset.commercialMapHydration === 'complete', null, { timeout: 90000 });
    const state = () => page.evaluate(() => {
      const { gl, camera, controls } = window.reviewRoot(), d = gl.domElement.dataset;
      return { position: camera.position.toArray(), target: controls.target.toArray(), fov: camera.fov,
        dpr: gl.getPixelRatio(), buffer: [gl.domElement.width, gl.domElement.height], runtime: window.__commercialMapRuntimeDiagnostics.capture(),
        health: JSON.parse(d.commercialMapRenderHealth), execution: JSON.parse(d.commercialMapExecution) };
    });
    if (trace) {
      const complete = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
      await cdp.send('Tracing.end'); await complete;
      fs.writeFileSync(path.join(output, 'timeline.json.gz'), require('node:zlib').gzipSync(JSON.stringify({ traceEvents })));
      report.reactCommits = await page.evaluate(() => window.__commercialMapRuntimeDiagnostics.reactCommits);
    }
    report.final = await state();
    assert.equal(report.final.health.status, 'ready');
    assert.equal(report.final.health.contextLosses, 0);
    Object.assign(report, await page.evaluate(() => ({ times: window.reviewTimes,
      marks: Object.fromEntries(performance.getEntriesByType('mark').filter(m => m.name.startsWith('commercial-map:'))
        .map(m => [m.name.slice('commercial-map:'.length), m.startTime])),
      boot: window.__commercialMapPerformance,
      resources: performance.getEntriesByType('resource').filter(r => new URL(r.name).hostname === '127.0.0.1')
        .map(r => [new URL(r.name).pathname, r.startTime, r.responseEnd, r.encodedBodySize, r.transferSize]) })));
    assert.equal(report.times.valid, true);
    assert(report.times.matrixDelta > 0);
    // Fixed 90-presented-frame orbit from the same pose; sample only frame changes.
    report.orbit = await page.evaluate(async () => {
      const s = window.reviewRoot(), { gl, camera, controls } = s;
      controls.reset(); controls.target.set(-9, .8, 12); camera.position.set(9, 8.8, 31);
      controls.update(); s.invalidate();
      const times = [], frames = [];
      let frame = gl.info.render.frame;
      return new Promise(resolve => {
        const sample = now => {
          if (gl.info.render.frame !== frame) {
            frame = gl.info.render.frame;
            times.push(now); frames.push(gl.info.render.calls);
            if (times.length === 91) {
              resolve({ intervalsMs: times.slice(1).map((n, i) => n - times[i]), calls: frames });
              return;
            }
            const angle = times.length / 180;
            camera.position.set(-9 + 18 * Math.cos(angle) - 19 * Math.sin(angle), 8.8, 12 + 18 * Math.sin(angle) + 19 * Math.cos(angle));
            controls.update();
          }
          s.invalidate(); requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
    });
    if (capture) {
      const collapse = page.getByRole('button', { name: 'Recolher painel do mapa', exact: true }).first();
      if (await collapse.isVisible()) await collapse.click();
      for (const v of views.filter(v => ['01-geral','03-horizonte','05-pavilhoes'].includes(v.name))) {
        await page.evaluate(({ target, position }) => {
          const { controls, camera, invalidate } = window.reviewRoot();
          controls.reset(); controls.target.fromArray(target); camera.position.fromArray(position);
          camera.zoom = 1; camera.fov = 38; camera.clearViewOffset(); camera.updateProjectionMatrix(); controls.update(); invalidate();
        }, v);
        await page.waitForTimeout(700);
        report.poses.push({ name: v.name, ...await state() });
        await page.screenshot({ path: path.join(output, v.name + '.jpg'), quality: 92 });
      }
    }
    if (process.env.MAP_REVIEW_VIDEO === '1') await page.screencast.stop();
    assert.deepEqual(report.errors, []);
  }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
