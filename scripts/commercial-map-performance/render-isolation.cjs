// Opt-in direct WebGL experiment in the loopback fixture with a synthetic session.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { installLoopbackSession } = require('../internal-ground/fixture.cjs');
const [port, output] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !output) throw Error('Supply a loopback QA port and an output JSON path');

async function experiment(hatchOnly) {
  const qa = window.__benvenutoQa;
  const root = qa.root.getState(), { gl, camera, scene } = root;
  const context = gl.getContext();
  const ext = context.getExtension('EXT_disjoint_timer_query_webgl2');
  const gpu = context.getExtension('WEBGL_debug_renderer_info');
  const raf = () => new Promise(resolve => requestAnimationFrame(resolve));
  const trees = [], hatches = new Map(), lights = [];
  scene.traverseVisible(object => {
    if (object.name.startsWith('camada-arvores-') || object.name === 'vegetation-pilot-trees'
      || object.name === 'vegetacao-ambiental-acessos' || object.userData.exteriorTrees) trees.push(object);
    const mask = object.geometry?.getAttribute('externalLotStatus');
    if (mask && !hatches.has(mask) && mask.array.some((n, i) => i % 2 === 0 && n > 0)) {
      hatches.set(mask, mask.array.slice());
    }
    if (object.isLight && object.castShadow && object.shadow) lights.push(object.shadow);
  });
  const initial = {
    auto: gl.info.autoReset, shadowAuto: gl.shadowMap.autoUpdate, loop: root.frameloop,
    camera: camera.position.clone(), rotation: camera.quaternion.clone(), target: gl.getRenderTarget(),
  };
  const summary = a => {
    if (!a.length) return null;
    a.sort((x, y) => x - y);
    const at = q => Number(a[Math.ceil(q * a.length) - 1].toFixed(3));
    return { n: a.length, p50: at(.5), p95: at(.95), max: at(1) };
  };
  const cases = ['full'];
  if (trees.length && !hatchOnly) cases.push('tree-batches-hidden');
  if (hatches.size) cases.push('hatch-mask-cleared');
  if (lights.length && gl.shadowMap.enabled && !hatchOnly) cases.push('shadow-refresh');
  if (hatchOnly && !hatches.size) throw Error('Missing active commercial hatch');
  const report = { method: 'Isolated direct WebGL draws, short repeated arc, static daylight. R3F callbacks and compositor excluded.',
    hatchOnly, sharedGpu: hatchOnly,
    pose: { target: [-9, .8, 12], position: [9, 8.8, 31] }, treeBatches: trees.length,
    hatchBuffers: hatches.size, shadowLights: lights.length, gpuTimerAvailable: !!ext,
    gpu: gpu ? context.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : context.getParameter(context.RENDERER),
    tier: JSON.parse(gl.domElement.dataset.commercialMapExecution).tier,
    appearance: qa.map.getState().appearance,
    fixture: { entities: qa.data.entities.length, lots: qa.data.lots.length },
    glResources: { textures: gl.info.memory.textures, geometries: gl.info.memory.geometries,
      programs: gl.info.programs.length, shadowMap: gl.shadowMap.enabled },
    dpr: gl.getPixelRatio(), buffer: [gl.domElement.width, gl.domElement.height], blocks: [] };
  // Identify which material owns the dark crown and roof in the reference
  // images. This is a QA ray only: presentation meshes normally reject picking.
  const inspectingCamera = camera.clone();
  inspectingCamera.aspect = 1366 / 704; inspectingCamera.fov = 38; inspectingCamera.zoom = 1;
  inspectingCamera.clearViewOffset(); inspectingCamera.updateProjectionMatrix();
  const casting = new root.raycaster.constructor();
  const samples = [
    { name: 'crown', position: [-49, 10.1, -32], target: [1, 1.4, 0], pixel: [305,688] },
    { name: 'roof', position: [9, 8.8, 31], target: [-9,.8,12], pixel: [284,527] },
  ];
  report.sampleOwners = samples.map(sample => {
    inspectingCamera.position.fromArray(sample.position); inspectingCamera.lookAt(...sample.target); inspectingCamera.updateMatrixWorld();
    const [x, y] = sample.pixel;
    casting.setFromCamera(root.pointer.clone().set(2 * x / 1366 - 1, 1 - 2 * (y - 64) / 704), inspectingCamera);
    const hits = [];
    scene.traverseVisible(mesh => {
      if (mesh.isMesh && mesh.geometry?.getAttribute('position')) Object.getPrototypeOf(mesh).raycast.call(mesh, casting, hits);
    });
    const hit = hits.sort((a, b) => a.distance - b.distance)[0];
    const ancestry = [];
    for (let object = hit?.object; object; object = object.parent) if (object.name) ancestry.push(object.name);
    return { name: sample.name, ancestry };
  });
  const pendingQueries = new Set();
  try {
    root.setFrameloop('never'); gl.info.autoReset = false; gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(null);
    // Establish the same static map for all groups before timing.
    lights.forEach(s => { s.needsUpdate = true; }); gl.shadowMap.needsUpdate = true;
    gl.render(scene, camera);
    for (let block = 0; block < 3; block++) {
      for (const mode of block % 2 ? cases.toReversed() : cases) {
        for (const tree of trees) tree.visible = mode !== 'tree-batches-hidden';
        for (const [attribute, saved] of hatches) {
          attribute.array.set(saved);
          if (mode === 'hatch-mask-cleared') {
            for (let i = 0; i < attribute.array.length; i += 2) attribute.array[i] = 0;
          }
          attribute.clearUpdateRanges(); attribute.needsUpdate = true;
        }
        const cpu = [], intervals = [], gpu = [], calls = [], triangles = [], queries = [];
        let last, disjoint = false;
        for (let i = -4; i < 32; i++) {
          const now = await raf();
          const phase = Math.max(i, 0) / 31 * .18, c = Math.cos(phase), s = Math.sin(phase);
          camera.position.set(-9 + 18 * c + 19 * s, 8.8, 12 - 18 * s + 19 * c);
          camera.lookAt(-9, .8, 12); camera.updateMatrixWorld();
          if (mode === 'shadow-refresh') {
            gl.shadowMap.needsUpdate = true; lights.forEach(light => { light.needsUpdate = true; });
          }
          const query = ext && i >= 0 && i % 4 === 0 ? context.createQuery() : null;
          if (query) { pendingQueries.add(query); context.beginQuery(ext.TIME_ELAPSED_EXT, query); }
          gl.info.reset();
          const started = performance.now();
          gl.render(scene, camera);
          const elapsed = performance.now() - started;
          if (query) { context.endQuery(ext.TIME_ELAPSED_EXT); queries.push(query); }
          if (i >= 0) {
            cpu.push(elapsed); intervals.push(now - last);
            calls.push(gl.info.render.calls); triangles.push(gl.info.render.triangles);
          }
          last = now;
        }
        for (let i = 0; i < 16 && queries.length; i++) {
          await raf();
          if (context.getParameter(ext.GPU_DISJOINT_EXT)) { disjoint = true; break; }
          for (let j = queries.length - 1; j >= 0; j--) {
            const query = queries[j];
            if (!context.getQueryParameter(query, context.QUERY_RESULT_AVAILABLE)) continue;
            gpu.push(context.getQueryParameter(query, context.QUERY_RESULT) / 1e6);
            queries.splice(j, 1); pendingQueries.delete(query); context.deleteQuery(query);
          }
        }
        for (const q of queries) { pendingQueries.delete(q); context.deleteQuery(q); }
        report.blocks.push({ block, mode, cpuMs: summary(cpu), gpuMs: !disjoint ? summary(gpu) : null,
          intervalMs: summary(intervals), drawCalls: summary(calls), triangles: summary(triangles), disjoint });
      }
    }
    if (hatchOnly) {
      report.frames = {};
      camera.position.set(9, 8.8, 31); camera.lookAt(-9, .8, 12); camera.updateMatrixWorld();
      for (const name of ['visible', 'cleared']) {
        for (const [attribute, original] of hatches) {
          attribute.array.set(original);
          if (name === 'cleared') for (let i = 0; i < attribute.array.length; i += 2) attribute.array[i] = 0;
          attribute.clearUpdateRanges(); attribute.needsUpdate = true;
        }
        gl.render(scene, camera);
        report.frames[name] = gl.domElement.toDataURL('image/png').split(',')[1];
      }
    }
    if (context.isContextLost()) throw Error('Context lost');
    return report;
  } finally {
    pendingQueries.forEach(q => context.deleteQuery(q));
    trees.forEach(tree => { tree.visible = true; });
    for (const [attribute, saved] of hatches) { attribute.array.set(saved); attribute.needsUpdate = true; }
    camera.position.copy(initial.camera); camera.quaternion.copy(initial.rotation); camera.updateMatrixWorld();
    gl.info.autoReset = initial.auto; gl.setRenderTarget(initial.target);
    gl.shadowMap.autoUpdate = initial.shadowAuto; gl.shadowMap.needsUpdate = true;
    lights.forEach(light => { light.needsUpdate = true; });
    root.setFrameloop(initial.loop); root.invalidate();
  }
}

async function captureSectors(page) {
  const directory = output.replace(/\.json$/, '') + '-sectors';
  fs.mkdirSync(directory, { recursive: true });
  const rows = [];
  for (const [id, offset] of [
    ['CALCADA-ARVOREDO', [-7, 3.6, 9]], ['A1', [8, 5, 8]],
    ['RUA-LESTE-EXPORURAL', [-9, 5, 12]], ['Q-D-01', [4, 6, 8]],
    ['Q-O-01', [6, 6, 9]], ['D1', [5, 4, 7]],
  ]) {
    const requested = await page.evaluate(({ id, offset }) => {
      const qa = window.__benvenutoQa;
      const entity = qa.data.entities.find(e => e.publicIdentifier === id);
      const ring = entity?.geometry?.coordinates[0];
      if (!ring?.length) throw Error('Missing fixture geometry for ' + id);
      const midpoint = i => (Math.min(...ring.map(p => p[i])) + Math.max(...ring.map(p => p[i]))) / 2;
      const target = [midpoint(0), .3, midpoint(1)];
      const position = target.map((v, i) => v + offset[i]);
      window.dispatchEvent(new CustomEvent('territory-qa', { detail: { target, position } }));
      return { target, position };
    }, { id, offset });
    await page.waitForTimeout(500);
    const observed = await page.evaluate(() => {
      const { camera, controls, gl } = window.__benvenutoQa.root.getState();
      return { position: camera.position.toArray(), target: controls.target.toArray(), dpr: gl.getPixelRatio(),
        buffer: [gl.domElement.width, gl.domElement.height], calls: gl.info.render.calls, triangles: gl.info.render.triangles,
        tier: JSON.parse(gl.domElement.dataset.commercialMapExecution).tier,
        health: JSON.parse(gl.domElement.dataset.commercialMapRenderHealth).status };
    });
    if (observed.health !== 'ready' || observed.position.some((v, i) => Math.abs(v - requested.position[i]) > .01)) {
      throw Error('Unstable control pose in ' + id + ': ' + JSON.stringify(observed));
    }
    await page.screenshot({ path: path.join(directory, id + '.jpg'), quality: 90 });
    rows.push({ id, ...observed });
  }
  return rows;
}

async function main() {
  const tier = process.env.PARK_ISOLATION_TIER || 'MEDIUM';
  if (!['LOW','MEDIUM','HIGH','ULTRA'].includes(tier)) throw Error('Unknown quality tier');
  const origin = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
    page.on('pageerror', error => console.error(error.message));
    await installLoopbackSession(page.context(), origin);
    await page.addInitScript(() => localStorage.setItem('commercial-map:appearance', 'warm-natural'));
    await page.goto(origin + '/__dev/commercial-map-rendering?exporural2028=1&persistedStage=1&externalLotPresentationQa=1&externalLotsQa=1&soldLocksQa=1&benvenutoQa=1&qualityQa=' + tier);
    await page.waitForFunction(() => window.__benvenutoQa && document.querySelector('canvas')?.dataset.commercialMapHydration === 'complete', null, { timeout: 120000 }).catch(async error => {
      const state = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        return { qa: !!window.__benvenutoQa, title: document.title, body: document.body.textContent.slice(0, 160), canvas: !!canvas,
          health: canvas?.dataset.commercialMapRenderHealth, last: window.__commercialMapPerformance?.events?.slice(-8).map(e => e.name) };
      });
      throw Error('Fixture readiness: '+JSON.stringify(state), { cause: error });
    });
    await page.addStyleTag({ content: '.commercial-map-rendering-diagnostics__toolbar,.commercial-map-rendering-diagnostics__stress,.commercial-map-rendering-diagnostics__metrics,.commercial-map-district-qa{display:none!important}.commercial-map-rendering-diagnostics__viewport{position:fixed!important;inset:64px 0 0!important;width:100vw!important;height:calc(100vh - 64px)!important}' });
    await page.evaluate(tier => {
      const q = window.__benvenutoQa, root = q.root.getState();
      root.gl.domElement.dispatchEvent(new CustomEvent('commercial-map-quality-test', { detail: { tier } }));
      q.map.setState({ sunrisePhase: 'complete', sunriseStartedAt: null, nightModeActive: false, rainModeActive: false });
      root.controls.target.set(-9, .8, 12); root.camera.position.set(9, 8.8, 31); root.controls.update(); root.invalidate();
    }, tier);
    await page.waitForFunction(tier => JSON.parse(document.querySelector('canvas').dataset.commercialMapExecution).tier === tier, tier, { timeout: 15000 });
    await page.waitForTimeout(900);
    const hatchOnly = process.env.HATCH_QA === '1';
    if (hatchOnly) {
      await page.evaluate(() => {
        const { data } = window.__benvenutoQa;
        const external = data.entities.filter(e => /^Q-[A-Z]+-\d+$/.test(e.publicIdentifier));
        for (const [i, entity] of external.entries()) {
          if (i % 4 > 1) continue;
          window.dispatchEvent(new CustomEvent('commercial-map:qa-lot-status', { detail: {
            entityId: entity.id, status: i % 4 === 0 ? 'SOLD' : 'AVAILABLE',
          } }));
        }
      });
      await page.waitForFunction(() => {
        let active = false;
        window.__benvenutoQa.root.getState().scene.traverseVisible(mesh => {
          const status = mesh.geometry?.getAttribute('externalLotStatus');
          if (status && status.array.some((n, i) => i % 2 === 0 && n > 0)) active = true;
        });
        return active;
      }, null, { timeout: 10000 });
      await page.waitForTimeout(700);
    }
    const result = await page.evaluate(experiment, hatchOnly);
    if (result.frames) {
      for (const [label, png] of Object.entries(result.frames)) {
        fs.writeFileSync(output.replace(/\.json$/, '') + '-' + label + '.png', Buffer.from(png, 'base64'));
      }
      delete result.frames;
    }
    const report = { browser: browser.version(), ...result };
    fs.writeFileSync(output, JSON.stringify(report, null, 2));
    if (process.env.PARK_SKIP_SECTORS !== '1') report.sectors = await captureSectors(page);
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
