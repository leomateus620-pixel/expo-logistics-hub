// Measurements are independent of image/video capture. The RPC fixture server is loopback only.
async function configure(page, ctx, mobileCpu = false) {
  await page.setViewportSize(mobileCpu ? { width: 390, height: 844 } : { width: 1366, height: 768 });
  await page.addInitScript(() => {
    localStorage.setItem('commercial-map:appearance', 'warm-natural');
    performance.setResourceTimingBufferSize(2000);
    const tasks = (window.publicLongTasks = []);
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) tasks.push([e.startTime, e.duration]);
    }).observe({ entryTypes: ['longtask'] });
    const marks = (window.publicMilestones = {});
    new MutationObserver((_, observer) => {
      if (!marks.interface && document.querySelector('.park-header')) marks.interface = performance.now();
      if (!marks.ready && document.querySelector('.park-scene[data-ready=true] canvas')) {
        observer.disconnect();
        marks.ready = performance.now();
        const resource = performance.getEntriesByType('resource');
        marks.readyBytes =
          performance.getEntriesByType('navigation')[0].transferSize +
          resource.reduce((sum, r) => sum + r.transferSize, 0);
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-ready'] });
  });
  const cdp = await ctx.newCDPSession(page);
  if (mobileCpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 35,
    downloadThroughput: 1e6,
    uploadThroughput: 250000,
  });
  return cdp;
}

async function measureEntry(page, url, mobileCdp) {
  await page.goto(url, { waitUntil: 'commit' });
  // A locator visibility wait backs off up to hundreds of milliseconds. Sample
  // readiness each animation frame so input follows the actual unlock.
  await page.waitForFunction(() => Boolean(window.publicMilestones?.ready), null, {
    polling: 'raf',
    timeout: 90000,
  });
  const box = await page.locator('.park-scene canvas').boundingBox();
  const point = mobileCdp
    ? await page.evaluate((box) => {
      const canvas = document.querySelector('.park-scene canvas');
      for (const [x, y] of [[0.6, 0.62], [0.5, 0.7], [0.55, 0.45], [0.45, 0.6]]) {
        const center = { x: box.x + box.width * x, y: box.y + box.height * y };
        if ([-36, 36].every(dx => document.elementFromPoint(center.x + dx, center.y) === canvas)) return center;
      }
      throw Error('No unobscured canvas area for the two-finger gesture');
    }, box)
    : { x: box.x + box.width * 0.6, y: box.y + box.height * 0.62 };
  if (!mobileCdp) await page.mouse.move(point.x, point.y);
  await page.evaluate((touch) => {
    const state = window.qaRoot();
    document.addEventListener(
      'pointerdown',
      () => {
        window.publicMilestones.firstPointer = performance.now();
        document.addEventListener(
          'pointermove',
          () => {
            window.publicMilestones.firstMove = performance.now();
            const original = state.camera.matrixWorld.clone(), frame = state.gl.info.render.frame;
            const radius = state.camera.position.distanceTo(state.controls.target);
            function sample() {
              const changed = touch
                ? Math.abs(state.camera.position.distanceTo(state.controls.target) - radius) > 0.001
                : !original.equals(state.camera.matrixWorld);
              if (changed && state.gl.info.render.frame > frame) {
                requestAnimationFrame(() => {
                  window.publicMilestones.gestureFrame = performance.now();
                  window.publicMilestones.matrixDelta = Math.max(...original.elements.map((x, i) => Math.abs(x - state.camera.matrixWorld.elements[i])));
                  const d = state.gl.domElement.dataset;
                  window.publicMilestones.valid = d.commercialMapEssentialReady === 'true' && state.controls.enabled &&
                    state.gl.info.render.calls > 0 && JSON.parse(d.commercialMapRenderHealth).status === 'ready';
                });
              } else requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
          },
          { once: true, capture: true },
        );
      },
      { once: true, capture: true },
    );
  }, Boolean(mobileCdp));
  await page.evaluate(() => {
    const intervals = (window.gestureIntervals = []),
      deadline = performance.now() + 1100;
    function next(prev) {
      requestAnimationFrame((t) => {
        if (prev) intervals.push(t - prev);
        if (t < deadline) next(t);
      });
    }
    next(0);
  });
  if (mobileCdp) {
    await require('./review-touch.cjs').pinch(page, mobileCdp, point);
  } else {
    await page.mouse.down();
    for (let i = 1; i <= 16; i++) {
      await page.mouse.move(point.x + 3 * i, point.y + i / 2);
      await page.waitForTimeout(18);
    }
    await page.mouse.up();
  }
  await page.waitForFunction(() => !!window.publicMilestones.gestureFrame, null, { timeout: 10000 });
  await page.waitForTimeout(750);
  const entry = await page.evaluate(() => ({
    milestones: window.publicMilestones,
    rpc: performance
      .getEntriesByType('resource')
      .filter((r) => r.name.includes('/__fixture/public_park_'))
      .map((r) => ({
        name: r.name.split('/').pop(),
        startMs: r.startTime,
        endMs: r.responseEnd,
        encodedBytes: r.encodedBodySize,
      })),
    summary: window.__commercialMapPerformance?.summary,
    phases: window.__commercialMapPerformance?.events
      ?.filter((e) =>
        /critical-scene|shader|frame-presented|interactive-ready|secondary-hydration-complete/.test(e.name),
      )
      .map(({ name, at, duration }) => ({ name, at, duration })),
    gestureIntervals: window.gestureIntervals,
    throughGestureAssets: (() => {
      const staticResources = performance
        .getEntriesByType('resource')
        .filter((r) => new URL(r.name).origin === location.origin);
      const matched = (pattern) => {
        const requests = staticResources.filter((r) => pattern.test(new URL(r.name).pathname));
        return {
          requests: requests.length,
          bodyBytes: requests.reduce((n, r) => n + r.encodedBodySize, 0),
          transferBytes: requests.reduce((n, r) => n + r.transferSize, 0),
        };
      };
      return {
        b12: matched(/\/maps\/headquarters-b12\//),
        rasters: matched(/\/maps\/fenasoja-(oficial|legenda)-/),
        scripts: matched(/\/assets\/.*\.js$/),
        materials: matched(/\/maps\/materials\//),
      };
    })(),
    resourceBytesAfterGesture: performance.getEntriesByType('resource').reduce((sum, r) => sum + r.transferSize, 0),
    longTasks: window.publicLongTasks,
    tier: JSON.parse(window.qaRoot().gl.domElement.dataset.commercialMapExecution).tier,
    viewport: [innerWidth, innerHeight],
    scene: [window.qaRoot().size.width, window.qaRoot().size.height],
    rendererDpr: window.qaRoot().gl.getPixelRatio(),
    renderBuffer: [window.qaRoot().gl.domElement.width, window.qaRoot().gl.domElement.height],
    gpu: (() => {
      const c = window.qaRoot().gl.getContext();
      const e = c.getExtension('WEBGL_debug_renderer_info');
      return e && c.getParameter(e.UNMASKED_RENDERER_WEBGL);
    })(),
  }));
  return entry;
}

module.exports = { configure, measureEntry };
