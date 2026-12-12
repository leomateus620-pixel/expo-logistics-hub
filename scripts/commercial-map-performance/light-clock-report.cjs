// Compare the native PNG captures, never the compressed review boards.
// Write only aggregate metrics, camera matrices and public test identifiers.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const [root, out] = process.argv.slice(2);
if (!out) throw Error('Expected capture and publication directories');
fs.mkdirSync(out, { recursive: true });
const source = (dir, file = 'review.json') => JSON.parse(fs.readFileSync(path.join(root, dir, file)));
const save = (name, rows) => fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(rows, null, 2) + '\n');
const round = (n, d = 2) => Number(n.toFixed(d));
function quantile(numbers, f) {
  const x = [...numbers].sort((a, b) => a - b);
  const i = (x.length - 1) * f,
    k = Math.floor(i);
  return round(x[k] + (x[Math.ceil(i)] - x[k]) * (i - k), 3);
}
const summary = (x) => ({
  n: x.length,
  p25: quantile(x, 0.25),
  median: quantile(x, 0.5),
  p75: quantile(x, 0.75),
  p90: quantile(x, 0.9),
  p95: quantile(x, 0.95),
});
const region = { left: 0, top: 144, width: 1366, height: 578 };
const roof = { left: 0, top: 440, width: 1366, height: 282 };
const raw = (file, area) =>
  sharp(path.join(root, file + '.png'))
    .removeAlpha()
    .extract(area)
    .raw()
    .toBuffer();
async function diff(first, second, area = region) {
  const [a, b] = await Promise.all([raw(first, area), raw(second, area)]);
  let count = 0,
    sum = 0,
    above = 0,
    max = 0;
  for (let i = 0; i < a.length; i += 3) {
    const r = Math.abs(a[i] - b[i]),
      g = Math.abs(a[i + 1] - b[i + 1]),
      bl = Math.abs(a[i + 2] - b[i + 2]);
    const d = Math.max(r, g, bl);
    if (d > 0) count++;
    if (d > 3) above++;
    max = Math.max(max, d);
    sum += r + g + bl;
  }
  return {
    identicalPercent: round(100 * (1 - (3 * count) / a.length), 5),
    above3Percent: round((300 * above) / a.length, 5),
    mae: round(sum / a.length, 5),
    max,
  };
}
async function visual() {
  const candidate = source('shots'),
    cameras = {},
    pixels = [],
    roofPixels = [];
  for (const pose in candidate.poses) {
    const { position, target, fov, zoom, exposure, dpr, buffer } = candidate.frames.find(
      (f) => f.name === pose + '-day',
    );
    cameras[pose] = { position, target, fov, zoom, exposure, dpr, buffer };
  }
  for (const [name, folder] of [
    ['warm-natural', 'shots'],
    ['classic', 'classic'],
  ]) {
    const dest = source(folder);
    assert.equal(dest.requests, 1);
    assert.deepEqual(dest.errors, []);
    const ref = 'ref-' + name;
    for (const row of source(ref).frames) {
      const match = dest.frames.find((f) => f.name === row.name);
      for (const key of ['position', 'target', 'buffer', 'fov', 'zoom', 'exposure', 'path', 'dpr', 'shadow'])
        assert.deepEqual(row[key], match[key]);
      pixels.push({
        appearance: name,
        frame: row.name,
        ...(await diff(ref + '/' + row.name, folder + '/' + row.name)),
      });
    }
    const day = folder + '/brasilia-day';
    roofPixels.push({ appearance: name, comparedTo: 'base', ...(await diff(day, ref + '/brasilia-day', roof)) });
    roofPixels.push({
      appearance: name,
      comparedTo: 'return',
      ...(await diff(day, folder + '/brasilia-return', roof)),
    });
    for (const pose of ['geral', 'brasilia']) {
      pixels.push({
        appearance: name,
        frame: pose + '-return',
        ...(await diff(folder + '/' + pose + '-day', folder + '/' + pose + '-return')),
      });
    }
  }
  const sun = candidate.frames
    .filter((f) => f.name.startsWith('brasilia-'))
    .map(({ name, sun, solar, night, key, lamps, density }) => ({ name, sun, solar, night, key, lamps, density }));
  save('imagem', {
    region,
    roof,
    roofPixels,
    cameras,
    sun,
    maxDirectionDelta: Math.max(...candidate.frames.map((f) => f.alignment)),
    pixels,
  });
}
function timing() {
  const timings = {};
  for (const quality of ['fluidity', 'detail']) {
    const series = (timings[quality] = { navigation: [], cycles: {} });
    for (const [name, folder] of [
      ['base', 'control/' + quality],
      ['candidate', 'cost-' + quality],
    ]) {
      const result = source(folder);
      assert.deepEqual(result.errors, []);
      const d = result.frames[0];
      series.cycles[name] = {
        browser: result.version,
        device: d.gpu,
        buffer: d.buffer,
        dpr: d.dpr,
        path: d.path,
        exposure: d.exposure,
        shadow: d.shadow,
        contextsIncludingProbe: d.contexts,
        mapCanvases: d.canvases,
        programs: d.programs,
        textures: d.textures,
        calls: d.calls,
        changes: result.frames.slice(1).map((f) => {
          assert.equal(f.contexts, d.contexts);
          assert.deepEqual(f.buffer, d.buffer);
          assert.equal(f.dpr, d.dpr);
          assert.equal(f.health, 'ready');
          assert.equal(f.losses, 0);
          assert.deepEqual(f.position, d.position);
          assert.deepEqual(f.target, d.target);
          const c = f.change;
          return {
            light: f.name,
            elapsedMs: round(c.elapsed),
            firstMs: round(c.first),
            newPrograms: c.links,
            stable: c.stable,
            programs: f.programs,
            textures: f.textures,
            draws: summary(c.frames),
            intervalMs: summary(c.intervals),
            afterSettlingMs: c.tail.map((x) => round(x)),
            pausesOver50: c.intervals.filter((x) => x > 50).length,
          };
        }),
      };
    }
    const idle = 'idle-' + quality;
    if (fs.existsSync(path.join(root, idle, 'review.json'))) {
      const result = source(idle);
      assert.deepEqual(result.errors, []);
      series.parked = result.parked;
    }
    for (const folder of fs
      .readdirSync(path.join(root, 'pairs'))
      .filter((x) => x.startsWith(quality + '-'))
      .sort()) {
      const [, pair, build] = folder.split('-');
      const a = source('pairs/' + folder, 'result.json');
      if (a.failure) {
        series.navigation.push({ pair: Number(pair), build, failure: a.failure.slice(0, 128) });
        continue;
      }
      assert(a.times.valid && a.times.matrixDelta > 0 && !a.errors.length && !a.final.health.contextLosses);
      assert.equal(a.final.runtime.qualityTier, quality === 'detail' ? 'HIGH' : 'LOW');
      assert(!a.resources.some((r) => r[0].includes('park-cloud-density')));
      const x = a.times;
      series.navigation.push({
        pair: Number(pair),
        build,
        ms: round(x.gestureFrame),
        response: round(x.gestureFrame - x.pointer),
        sheet: round(x.sheetFrame - x.click),
        matrixDelta: round(x.matrixDelta, 5),
        programs: a.final.runtime.programs,
        p95: quantile(a.orbit.intervalsMs, 0.95),
        draws: quantile(a.orbit.calls, 0.5),
        pausesOver50: a.orbit.intervalsMs.filter((t) => t > 50).length,
        transfer: a.resources.filter((r) => r[2] <= x.gestureFrame).reduce((n, r) => n + r[4], 0),
      });
    }
    series.summary = {};
    const successful = series.navigation.filter((x) => !x.failure);
    for (const key of ['ms', 'response', 'sheet', 'p95', 'draws', 'programs', 'transfer']) {
      const base = successful.filter((x) => x.build === 'base'),
        candidate = successful.filter((x) => x.build === 'candidate');
      const differences = base.flatMap((a) => candidate.filter((b) => b.pair === a.pair).map((b) => b[key] - a[key]));
      series.summary[key] = {
        base: summary(base.map((x) => x[key])),
        candidate: summary(candidate.map((x) => x[key])),
        pairedDelta: summary(differences),
      };
    }
    for (const [name, cycle] of Object.entries(series.cycles))
      console.log(
        quality,
        name,
        cycle.programs,
        cycle.changes.map((c) => [c.light, c.elapsedMs, c.intervalMs.p95, c.draws.median, c.newPrograms]),
      );
    console.log(quality, JSON.stringify(series.summary));
  }
  save('tempos', timings);
}
function flows() {
  const result = {};
  for (const id of ['journey', 'mobile', 'keyboard', 'off', 'webkit', 'fallback']) {
    const { version, quality, control, frames, interiors, status, requests, errors, rapidClicks } = source(id);
    assert.deepEqual(errors, []);
    result[id] = {
      version,
      quality,
      control,
      interiors,
      status,
      requests,
      rapidClicks,
      errors,
      checks: frames.map(({ name, light, solar, night, rain, lamps, density, health, losses }) => ({
        name,
        light,
        solar,
        night,
        rain,
        lamps,
        density,
        health,
        losses,
      })),
    };
  }
  const continuity = source('continuity', 'desktop.json');
  result.continuity = {
    errors: continuity.errors,
    mutations: continuity.mutations,
    cases: continuity.cases.map(({ name, ok, module, returnDelta }) => ({ name, ok, module, returnDelta })),
  };
  save('fluxos', result);
}
(async () => {
  if (!process.env.CLOCK_TIMING_ONLY) await visual();
  if (fs.existsSync(path.join(root, 'continuity', 'desktop.json'))) flows();
  if (!process.env.CLOCK_VISUAL_ONLY && fs.existsSync(path.join(root, 'pairs'))) timing();
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
