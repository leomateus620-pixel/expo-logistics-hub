// Same trajectory through the real Canvas, including adaptive quality and post.
const { setup, pose, views, enter, snapshot } = require('./ultra-views.cjs');
const fs = require('node:fs');
const assert = require('node:assert/strict');

async function orbit({ height, frames, mode }) {
  const root = window.reviewRoot();
  const { gl, scene } = root;
  const ctx = gl.getContext();
  const ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
  const history = [], queries = [], gpu = [];
  const raf = () => new Promise(resolve => requestAnimationFrame(resolve));
  const initial = window.take;
  const previous = scene.onAfterRender;
  let i = -8, last, query, finish, disjoint = false;
  const done = new Promise(resolve => { finish = resolve; });
  const check = () => {
    if (!ext) return;
    disjoint ||= ctx.getParameter(ext.GPU_DISJOINT_EXT);
    while (queries.length && ctx.getQueryParameter(queries[0], ctx.QUERY_RESULT_AVAILABLE)) {
      const q = queries.shift();
      gpu.push(ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6);
      ctx.deleteQuery(q);
    }
  };
  const stop = root.internal.subscribe({ current: () => {
    if (i > frames) return;
    const a = Math.max(0, i) * 2 * Math.PI / frames;
    const north = a + 29.804 * Math.PI / 180;
    const cos = Math.cos(north), sin = Math.sin(north);
    const tilt = height > 30 ? -.24 : height > 1 ? -.14 : .05;
    window.take = mode === 'arc'
      ? { position: [9 + 5 * Math.sin(a), 8.8, 31 - 5 * Math.sin(a)], target: [-9,.8,12] }
      : { position: [14.18, height, 26.55], target: [14.18 + 12*cos, height + 12*tilt, 26.55 + 12*sin] };
    check();
    if (ext && i >= 0 && i % 4 === 0) {
      query = ctx.createQuery();
      ctx.beginQuery(ext.TIME_ELAPSED_EXT, query);
    }
  } }, -.5, scene.__r3f.root);
  scene.onAfterRender = function(...args) {
    previous.call(this,...args);
    if (i > frames) return;
    if (query) {
      ctx.endQuery(ext.TIME_ELAPSED_EXT);
      queries.push(query);
      query = null;
    }
    const now = performance.now();
    if (i > 0) history.push([now-last, gl.info.render.calls, gl.info.render.triangles,
      gl.getPixelRatio(), gl.info.programs.length, gl.info.memory.geometries,
      JSON.parse(gl.domElement.dataset.ultraMetrics || '{}').sunPasses || 0]);
    last = now;
    i++;
    if (i > frames) finish();
    else root.invalidate();
  };
  root.invalidate();
  try {
    await done;
    for (let k = 0; k < 25 && queries.length; k++) { await raf(); check(); }
  } finally {
    stop();
    scene.onAfterRender = previous;
    queries.forEach(q => ctx.deleteQuery(q));
    window.take = initial;
    root.invalidate();
  }
  const summary = values => {
    if (!values.length) return null;
    const arr = [...values].sort((a,b)=>a-b);
    const pct = q => +arr[Math.ceil(arr.length*q)-1].toFixed(3);
    return { n: arr.length, p50:pct(.5), p95:pct(.95), p99:pct(.99), max:pct(1) };
  };
  const ms = history.map(h => h[0]);
  return { height, mode, intervalMs:summary(ms), gpuMs:disjoint ? null : summary(gpu),
    over50:ms.filter(v=>v>50).length, over100:ms.filter(v=>v>100).length,
    fps: +(ms.length*1000/ms.reduce((a,b)=>a+b,0)).toFixed(2),
    calls:summary(history.map(h=>h[1])), triangles:summary(history.map(h=>h[2])),
    shadowRefreshes:history.at(-1)[6]-history[0][6],
    dpr:[...new Set(history.map(h=>h[3]))], disjoint, history, gpu };
}

async function main() {
  const [port, inventory, out, profile] = process.argv.slice(2);
  fs.mkdirSync(out, {recursive:true});
  const viewport = {width: Number(process.env.WIDTH || 1366),height:Number(process.env.HEIGHT || 768)};
  const { page, browser, close, errors } = await setup(port, inventory, {viewport});
  const report = { profile, browser:browser.version(), viewport, samples:[], errors };
  try {
    await pose(page, views[0]);
    if (profile === 'ultra') await enter(page);
    report.before = await snapshot(page);
    for (const height of (process.env.SWEEPS || 'arc,.299,16,86').split(',')) {
      const args = { height: height==='arc'?8.8:Number(height), frames:Number(process.env.FRAMES || 360),
        mode:height==='arc'?'arc':'panorama' };
      const sample = await page.evaluate(orbit, args);
      report.samples.push(sample);
      console.log(profile, height, JSON.stringify({...sample, history:undefined, gpu:undefined}));
    }
    await page.waitForTimeout(1800);
    report.after = await snapshot(page);
    await page.waitForTimeout(1600);
    report.idle = await snapshot(page);
    assert.deepEqual(errors, []);
  } finally {
    fs.writeFileSync(out + '/motion-' + profile + '.json', JSON.stringify(report,null,2));
    await close();
  }
}
if (require.main===module) main().catch(e => { console.error(e); process.exitCode=1; });
module.exports = { orbit };
