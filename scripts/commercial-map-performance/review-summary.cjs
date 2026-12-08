// Summarize management-review runs. Store counts, stage timings and request paths only.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const [rawDirectory, inventory, output] = process.argv.slice(2);
function median(list) {
  const sorted = [...list].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}
function percentile(list, fraction) {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * fraction) - 1];
}
const round = n => Math.round(n * 10) / 10;
const results = [];
for (const run of fs.readdirSync(rawDirectory).sort()) {
  const file = path.join(rawDirectory, run, 'result.json');
  if (!fs.existsSync(file)) continue;
  const r = JSON.parse(fs.readFileSync(file));
  if (r.failure || r.errors.length || r.rejected.length) throw Error('Incomplete or invalid run ' + run);
  const m = r.marks, t = r.times, summary = r.boot.summary;
  // A retry replaces performance.mark, while the boot summary retains the
  // first critical-scene:end. Record both to disambiguate the 23% interval.
  const firstCriticalEnd = m['critical-scene:start'] + summary.sceneMs;
  const resources = r.resources.filter(x => x[1] < t.gestureFrame);
  const completed = resources.filter(x => x[2] <= t.gestureFrame);
  const longTasks = r.boot.longTasks.filter(x => x.at < t.gestureFrame);
  const intervals = r.orbit.intervalsMs;
  results.push({ run, browser: r.browser, gpu: r.final.runtime.gpuRenderer, viewport: r.viewport, network: r.network,
    canvas: [r.scene.width, r.scene.height], dpr: r.final.dpr, buffer: r.final.buffer, tier: r.final.execution.tier,
    inventory: r.final.execution.inventory, contextLosses: r.final.health.contextLosses,
    metrics: {
      shell: t.shell, firstUsefulDraw: m['first-draw'], interactive: m['first-interactive'],
      loaderClosed: t.loaderClosed, firstGestureVisible: t.gestureFrame, gesture: t.gestureFrame - t.pointer,
      clickToSheet: t.sheetFrame - t.click, clickToPriceObserved: r.priceFrame - t.click,
      fromDataToFirstScene: firstCriticalEnd - m['essential-data:ok'], scene: summary.sceneMs,
      data: summary.dataMs, module: summary.moduleMs, rendererModule: summary.rendererModuleMs,
      webgl: summary.webglContextMs, compile: summary.shaderDirectMs, upload: summary.textureUploadMs,
      afterReadyToHydrated: m['secondary-hydration-complete'] - t.loaderClosed,
      long50: longTasks.filter(v => v.duration > 50).length, long100: longTasks.filter(v => v.duration > 100).length,
      maxTask: Math.max(0, ...longTasks.map(v => v.duration)), orbitP50: percentile(intervals, .5), orbitP95: percentile(intervals, .95),
      orbitMax: Math.max(...intervals), orbitOver50: intervals.filter(x => x > 50).length,
      ...(completed.every(x => Number.isFinite(x[4])) ? { completedTransferBytes: completed.reduce((n, x) => n + x[4], 0) } : {}),
      completedEncodedBytes: completed.reduce((n, x) => n + x[3], 0), completedRequests: completed.length,
      ...Object.fromEntries(['calls','triangles','programs','geometries','textures'].map(k => [k,r.final.runtime[k]])),
    }, retiredProgramRecovered: !!m['essential-scene:automatic-recovery'],
    timeline: Object.fromEntries(Object.entries(m).filter(([name]) => /^(module-|route-|essential-data|critical-scene|webgl-context|inventory-transformation|renderer-module|compile-direct|texture-upload|essential-scene|commercial-map-ready|first-|controls-created|secondary-hydration|b12-worker|program-retired)/.test(name))),
    backend: resources.filter(([name]) => /\/(rest|auth)\/v1\//.test(name)).map(([name,start,end,bytes]) => [name.split('/').pop(),round(start),round(end),bytes]),
  });
}
const comparisons = {};
for (const build of ['base','final']) {
  const rows = results.filter(r => r.run.endsWith('-' + build));
  if (!rows.length) throw Error('Missing runs for ' + build);
  comparisons[build] = { n: rows.length, metrics: Object.fromEntries(Object.keys(rows[0].metrics).map(key => {
    const vals = rows.map(row => row.metrics[key]);
    if (vals.some(v => !Number.isFinite(v))) throw Error('Missing metric ' + key);
    return [key, { median: round(median(vals)), p25: round(percentile(vals,.25)), p75: round(percentile(vals,.75)),
      min: round(Math.min(...vals)), max: round(Math.max(...vals)) }];
  })) };
}
const paired = {};
for (const key of ['scene', 'fromDataToFirstScene', 'firstGestureVisible', 'gesture', 'clickToSheet', 'afterReadyToHydrated']) {
  const deltas = results.filter(row => row.run.endsWith('-base')).map(base => {
    const candidate = results.find(row => row.run === base.run.replace(/-base$/, '-final'));
    if (!candidate) throw Error('Missing paired candidate for ' + base.run);
    return candidate.metrics[key] - base.metrics[key];
  });
  paired[key] = { candidateFaster: deltas.filter(value => value < 0).length, n: deltas.length,
    medianDifferenceMs: round(median(deltas)), p25: round(percentile(deltas, .25)), p75: round(percentile(deltas, .75)) };
}
fs.writeFileSync(output, JSON.stringify({ fixtureSHA256: createHash('sha256').update(fs.readFileSync(inventory)).digest('hex'),
  revisions: { base: '4b971b9a', final: process.env.REVIEW_REVISION }, comparisons, paired, runs: results }, null, 2) + '\n');
