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
// Local QA. Compare the same cameras in the control, alignment-only and full
// builds. The colour study operates on raw frames, before any board resizing.
function exposureSet(dir) {
  const records = ['a', 'b', 'c'].map(id => source(dir + '/abertura-' + id, 'cold.json'));
  const times = records.map(({ marks, times, resources, errors }) => {
    assert.deepEqual(errors, []);
    assert(times.valid);
    assert(!resources.some(([url]) => url.includes('park-dusk-')));
    return {
      draw: marks['first-draw'],
      interactive: marks['first-interactive'],
      usable: times.loaderClosed,
      transferred: resources.reduce((n, row) => row[2] <= times.loaderClosed ? n + row[4] : n, 0),
      total: resources.reduce((n, row) => n + row[4], 0),
    };
  });
  return Object.fromEntries(Object.keys(times[0]).map(key => [key, summary(times.map(t => t[key]))]));
}

function clockStudy(dir, profile) {
  const { version, frames, errors, assets, opening } = source(dir + '/ciclos-' + profile);
  const start = frames[0];
  const dusk = frames.filter(f => f.name === 'dusk');
  const cold = dusk[0].change;
  assert.equal(dusk.length, 20);
  assert.equal(frames.length, 81);
  assert.deepEqual(errors, []);
  assert.deepEqual(opening, { clouds: 0, dusk: 0 });
  for (const f of frames.slice(1)) {
    for (const key of ['buffer', 'contexts', 'dpr', 'position', 'target', 'exposure', 'programs'])
      assert.deepEqual(f[key], start[key], key);
    assert.equal(f.change.links, 0);
    assert.equal(f.losses, 0);
    assert.equal(f.health, 'ready');
    assert(f.change.stable);
  }
  for (const f of dusk) {
    assert.equal(f.textures, dusk[0].textures);
    // Night draws the remaining lamp receivers for the first time in
    // cycle one. Subsequent frames must keep the warmed geometry count.
    if (f !== dusk[0]) assert.equal(f.geometries, frames[4].geometries);
  }
  return {
    version, device: start.gpu, buffer: start.buffer, dpr: start.dpr, programs: start.programs,
    textures: [start.textures, dusk[0].textures, dusk.at(-1).textures],
    geometries: [start.geometries, dusk[0].geometries, dusk.at(-1).geometries],
    draws: [start.calls, dusk[0].calls, dusk.at(-1).calls],
    opening, assets, steps: frames.length - 1, newLinks: frames.at(-1).links - start.links,
    firstFrameMs: round(cold.first), firstChangeMs: round(cold.elapsed),
    fieldReadyMs: cold.fieldReady === undefined ? null : round(cold.fieldReady),
    warmMs: summary(dusk.slice(1).map(f => f.change.elapsed)),
    intervalMs: summary(dusk.flatMap(f => f.change.intervals)),
    allIntervalMs: summary(frames.slice(1).flatMap(f => f.change.intervals)),
    heapMiB: [dusk.slice(0, 5), dusk.slice(-5)].map(group => summary(group.map(f => f.heap / 1048576))),
  };
}

async function duskStudy() {
  const colour = source('.', 'cores.json');
  const results = { reference: colour.reference, versions: {}, pairs: {}, timing: {} };
  const current = source('final/ultra');
  const keys = ['world', 'lens', 'position', 'target', 'zoom', 'offset', 'fov', 'aspect', 'viewport', 'rect',
    'buffer', 'dpr', 'tier', 'exposure', 'output', 'night', 'rain', 'twilight', 'near', 'far'];
  for (const quality of ['detail', 'fluidity', 'ultra']) {
    const match = source('controle/' + quality);
    const cameras = results.pairs[quality] = {};
    for (const dir of ['controle', 'alinhado', 'final']) {
      const folder = dir + '/' + quality;
      const study = source(folder);
      assert.deepEqual(study.errors, []);
      assert.deepEqual(study.atOpening.resources, []);
      assert.equal(study.quality, match.quality);
      assert.equal(study.appearance, match.appearance);
      assert.deepEqual(study.dawn.source, match.dawn.source);
      for (const frame of study.frames) {
        const original = match.frames.find(f => f.name === frame.name);
        assert(frame.alignment < 1e-5);
        assert.equal(frame.dusk, 1);
        for (const key of keys) {
          const context = folder + '/' + frame.name + ' ' + key;
          // The dynamic far distance can round by one ULP at park scale.
          // Both actual matrices, including the depth terms, must be exact.
          if (key === 'far') assert(Math.abs(frame.far - original.far) <= Number.EPSILON * original.far, context);
          else assert.deepEqual(frame[key], original[key], context);
        }
        if (dir === 'final') cameras[frame.name] = Object.fromEntries(keys.map(k => [k, frame[k]]));
      }
      if (quality !== 'ultra') continue;
      const { source: sun, propagation, opening, B12, C1, apex, pole, events, resources, twilight,
        weight, density, texture, field, rain, intensity } = study.frames[0];
      results.versions[dir] = {
        sun, propagation, opening, B12, C1, apex, pole, events, resources, rain, twilight,
        weight, density, texture, field, intensity,
        opposite: study.frames.find(f => f.name === 'oposto').camera,
        colours: colour.renders[folder],
      };
    }
  }
  const { A } = results.versions.final.colours;
  const target = colour.reference.A.bands;
  function error({ bands, median }) {
    assert(bands.x !== null && bands.y.every(y => y !== null));
    return { median, xPct: round(Math.abs(bands.x - target.x) * 100 / 1152, 3),
      yPct: round(Math.max(...bands.y.map((y,i) => Math.abs(y - target.y[i]))) * 100 / 1536, 3) };
  }
  results.error = { sky: error(A.sky), frame: error(A.frame) };
  for (const { median, xPct, yPct } of Object.values(results.error)) {
    assert(median <= 5 && xPct <= 5 && yPct <= 3);
  }
  for (const dir of ['controle', 'final']) {
    const collected = source(dir + '/gc').collected;
    assert.deepEqual(collected.map(item => item.cycle), [1, 5, 10, 15, 20]);
    results.timing[dir] = {
      opening: exposureSet(dir),
      detail: clockStudy(dir, 'medidos'),
      fluidity: clockStudy(dir, 'fluidity'),
      ultra: clockStudy(dir, 'ultra'),
      afterCollection: collected.map(({ cycle, usedSize, nodes, jsEventListeners }) => ({
        cycle, heapMiB: round(usedSize / 1048576, 3), nodes, jsEventListeners,
      })),
    };
  }
  if (fs.existsSync(path.join(root, 'controle-energia/ciclos-medidos/review.json'))) {
    const { emptyFrameIntervals } = source('controle-energia/ciclos-medidos');
    assert.equal(emptyFrameIntervals.length, 120);
    results.emptyPage = summary(emptyFrameIntervals);
    results.repeatControl = clockStudy('controle-energia', 'medidos');
  }
  const { width, height } = current.channels;
  results.field = { ...current.channels, estimatedMipmappedMiB: round(width * height * 4 * 4 / 3 / 1048576) };
  results.wrap = await diff('final/panorama/az-0', 'final/panorama/az-360',
    { left: 0, top: 0, width: 1280, height: 350 });
  assert(results.wrap.mae < 0.1);
  results.angles = colour.angles;
  assert(results.angles['az-359-az-0'].meanAbsRGB < 2);
  results.movies = {};
  for (const name of ['percurso', 'giro']) {
    const movie = source('final/filme', name + '.json');
    const { size, fps, count, inspection, samples } = movie;
    assert.equal(inspection.decoded, count);
    const first = samples[0].world, last = samples.at(-1).world;
    const closure = Math.max(...first.map((value, i) => Math.abs(value - last[i])));
    assert(closure < 1e-10 && inspection.maxBlack < .03);
    results.movies[name] = { size, fps, count, inspection, closure };
  }
  results.baseline = { dawn: current.dawn.source, browser: current.browser, device: current.frames[0].gpu };
  results.idle = source('final/idle').parked;
  results.background = source('final/idle').background;
  assert.deepEqual(results.background.map(t => t.hidden), [true, false]);
  assert.equal(results.background[0].frames, results.background[1].frames);
  results.regressions = {};
  for (const light of ['opening', 'day', 'dawn', 'night']) {
    const file = '/idle/nascente-' + light;
    const pixels = await diff('controle' + file, 'final' + file);
    results.regressions[light] = pixels;
    assert(pixels.mae < 0.1);
  }
  results.profiles = {};
  for (const name of ['detail', 'fluidity', 'auto', 'ultra', 'classic-detail', 'classic-fluidity',
    'classic-ultra-realistic', 'fallback', 'fallback-ultra', 'p3']) {
    const { frames, errors, quality, appearance } = source('final/' + name);
    assert.deepEqual(errors, []);
    const { weight, output, drawingBuffer, displayP3, dpr, buffer } = frames[0];
    assert.equal(weight, name.startsWith('fallback') ? 0 : 1);
    const { sky, frame } = colour.renders['final/' + name].A;
    results.profiles[name] = {
      quality, appearance, weight, output, drawingBuffer, displayP3, dpr, buffer,
      sky: error(sky), frame: error(frame),
    };
  }
  results.p3 = await diff('final/detail/A-sky', 'final/p3/A-sky', { left: 0, top: 0, width: 1152, height: 1536 });
  results.flows = {};
  for (const test of ['check', 'off', 'mobile', 'webkit']) {
    const { version, frames, errors, rapidClicks, opening, duskRequests } = source('final/' + test);
    assert.deepEqual(errors, []);
    assert.equal(duskRequests, 1);
    assert.deepEqual(opening, { clouds: 0, dusk: 0 });
    assert(frames.some(frame => frame.name.endsWith('dusk')));
    results.flows[test] = {
      version, rapidClicks, opening, duskRequests,
      frames: frames.map(({ name, buffer, light }) => ({ name, buffer, light })),
    };
  }
  for (const name of ['detail', 'ultra']) {
    const weather = source('final/clima-' + name, 'weather.json');
    const touch = source('final/gesto-' + name, 'touch.json');
    assert.deepEqual(weather.errors, []);
    assert.deepEqual(touch.errors, []);
    assert.equal(touch.lotDuring.title, touch.lot.title);
    assert(!weather.failure && !touch.failure);
    results.flows[name] = {
      weather: weather.captures.length, lot: touch.lot.title,
      lotDuring: touch.lotDuring.title,
      food: touch.food.map(p => p.label), touch: touch.inputs, maxMotion: touch.maxMotion,
    };
  }
  const journey = source('final/journey');
  assert.deepEqual(journey.errors, []);
  results.flows.journey = { status: journey.status, interiors: journey.interiors };
  save('entardecer', results);
  console.log(results.error, results.wrap);
}

(async () => {
  if (process.argv[4] === '--dusk') return duskStudy();
  if (!process.env.CLOCK_TIMING_ONLY) await visual();
  if (fs.existsSync(path.join(root, 'continuity', 'desktop.json'))) flows();
  if (!process.env.CLOCK_VISUAL_ONLY && fs.existsSync(path.join(root, 'pairs'))) timing();
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
