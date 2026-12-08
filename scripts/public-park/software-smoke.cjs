// Run one cold opening per revision. The hard limit applies from navigation through the first gesture.
const fs = require('node:fs');
const { launch, context } = require('./browser-common.cjs');
const { configure, measureEntry } = require('./review-entry.cjs');
const [base, candidate, output] = process.argv.slice(2);
if (![base, candidate].every((port) => /^\d+$/.test(port)) || !output)
  throw Error('Expected baseline port, candidate port and JSON output');
const deadlineMs = 45000;
process.env.PARK_SOFTWARE_GPU = '1';
async function smoke(label, port) {
  const browser = await launch();
  let timeout;
  let latest = {};
  try {
    const ctx = await context(browser),
      page = await ctx.newPage();
    await configure(page, ctx);
    await page.setViewportSize({ width: 800, height: 600 });
    await page.exposeFunction('softwareSmokeProgress', (data) => {
      latest = data;
    });
    await page.addInitScript(() => {
      let renderer;
      setInterval(() => {
        const state = window.qaRoot?.();
        if (!renderer && state?.gl) {
          const gl = state.gl.getContext(),
            ext = gl.getExtension('WEBGL_debug_renderer_info');
          if (ext) renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        }
        const marks = window.publicMilestones || {};
        window
          .softwareSmokeProgress({
            elapsedMs: Math.round(performance.now()),
            renderer: renderer || null,
            lastStage: window.__commercialMapPerformance?.events?.at(-1)?.name || null,
            routeReadyMs: marks.ready || null,
            firstGestureResponseMs: marks.gestureFrame || null,
            health: JSON.parse(state?.gl.domElement.dataset.commercialMapRenderHealth || 'null'),
            listFallback: Boolean(document.querySelector('.public-map-list')),
          })
          .catch(() => undefined);
      }, 400);
    });
    const run = measureEntry(page, 'http://mapafenasoja.com:' + port + '/parque-completo')
      .then((r) => ({
        status: 'completed',
        renderer: r.gpu,
        routeReadyMs: r.milestones.ready,
        firstGestureResponseMs: r.milestones.gestureFrame,
        gestureToFrameMs: r.milestones.gestureFrame - r.milestones.firstPointer,
        tier: r.tier,
        dpr: r.rendererDpr,
        buffer: r.renderBuffer,
      }))
      .catch((error) => ({ status: 'failed', error: error.message.split('\n')[0] }));
    const end = await Promise.race([
      run,
      new Promise((resolve) => {
        timeout = setTimeout(() => resolve({ status: 'deadline' }), deadlineMs);
      }),
    ]);
    const row = { label, browser: browser.version(), ...latest, ...end };
    row.softwareRendererVerified = /swiftshader/i.test(row.renderer || '');
    return row;
  } finally {
    clearTimeout(timeout);
    await browser.close();
  }
}
(async () => {
  const report = {
    environment:
      'SwiftShader smoke. Local production, synthetic anonymous snapshot. One cold browser per revision.',
    viewport: [800, 600],
    dpr: 1,
    cpuThrottle: 1,
    network: { downMbps: 8, upMbps: 2, latencyMs: 35 },
    deadlineMs,
    rows: [],
  };
  for (const [label, port] of [
    ['base', base],
    ['candidate', candidate],
  ]) {
    report.rows.push(await smoke(label, port));
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    console.log(label, report.rows.at(-1).status, report.rows.at(-1).renderer);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
