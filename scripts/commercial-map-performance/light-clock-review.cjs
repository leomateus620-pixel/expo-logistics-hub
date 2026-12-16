// Production builds on loopback. Run capture, transition timings and video separately.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { install } = require('../internal-ground/fixture.cjs');
const [port, inventory, out, mode = 'shots', quality = 'detail', appearance = 'warm-natural'] = process.argv.slice(2);
assert(
  /^\d+$/.test(port) &&
    out &&
    [
      'shots',
      'photo',
      'photo-fallback',
      'panorama',
      'flight',
      'mobile',
      'webkit',
      'video',
      'cost',
      'off',
      'base',
      'check',
      'journey',
      'control',
      'fallback',
      'idle',
    ].includes(mode),
);
const mobile = ['mobile', 'webkit', 'off'].includes(mode);
const video = mode === 'video';
const base = mode === 'base' || mode === 'control';
const cost = mode === 'cost' || mode === 'control';
const poses = {
  geral: [
    [2, 123, 108],
    [0, 0, -13],
  ],
  brasilia: [
    [13.45, 4.7, 25.7],
    [2.4, 0.75, 19.8],
  ],
  fachada: [
    [8.5, 0.35, 16.05],
    [4.9, 0.72, 18.48],
  ],
  rural: [
    [19, 5.9, -42],
    [8.7, 2.35, -30.8],
  ],
  nascente: [
    [-22, 3.1, -15],
    [-9.4, 5.35, -24.85],
  ],
  poente: [
    [19, 4.8, -42],
    [6.4, 6.15, -32.15],
  ],
};
const selectable = '[data-commercial-map-control="light-clock"]:visible';
const tables = JSON.parse(fs.readFileSync(inventory));
tables.commercial_map_user_preferences = [
  {
    quality: quality === 'ultra-realistic' ? 'detail' : quality,
    appearance, rain_enabled: true, night_enabled: mode !== 'off', hydrology_enabled: true,
  },
];
if (mode === 'journey')
  tables.commercial_lots.find((l) => l.public_identifier === 'Q-D-04').cession_id =
    '00000000-0000-4000-8000-000000000711';
fs.mkdirSync(out, { recursive: true });
const report = { mode, quality, appearance, poses, frames: [], errors: [] };
const write = () => fs.writeFileSync(out + '/review.json', JSON.stringify(report, null, 2) + '\n');
async function run() {
  if (['photo', 'photo-fallback', 'panorama', 'flight'].includes(mode)) {
    return require('./dusk-review.cjs').review({ port, inventory, out, mode, quality, appearance, poente: poses.poente });
  }
  const engine = mode === 'webkit' ? webkit : chromium;
  // Playwright's standard context forces document.visible even on a second
  // tab. For a background test, use a disposable loopback Chrome profile.
  const backgroundPort = mode === 'idle' && process.env.MAP_IDLE_CDP;
  if (backgroundPort) assert(/^\d+$/.test(backgroundPort));
  const browser = backgroundPort
    ? await chromium.connectOverCDP('http://127.0.0.1:' + backgroundPort, { noDefaults: true })
    : await engine.launch(engine === webkit ? {} : { channel: 'chrome' });
  report.version = browser.version();
  const ctx = backgroundPort ? browser.contexts()[0] : await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: mode === 'off' ? 'reduce' : 'no-preference',
  });
  const fixture = await install(ctx, tables, { network: true });
  try {
    // Record browser pacing before loading any of the scene, so a power
    // management change cannot be mistaken for a shader regression.
    if (mode === 'cost' && process.env.CLOCK_EMPTY_PROBE === '1') {
      const empty = await ctx.newPage();
      report.emptyFrameIntervals = await empty.evaluate(() => new Promise((resolve) => {
        const intervals = [];
        let last;
        function sample(now) {
          if (last !== undefined) intervals.push(now - last);
          last = now;
          if (intervals.length < 120) requestAnimationFrame(sample);
          else resolve(intervals);
        }
        requestAnimationFrame(sample);
      }));
      await empty.close();
    }
    await ctx.addInitScript((cost) => {
      const roots = [],
        observer = (window.__THREE_DEVTOOLS__ = new EventTarget());
      observer.addEventListener('observe', (e) => {
        if (e.detail.isScene) roots.push(new WeakRef(e.detail));
      });
      window.park = () =>
        roots.map((r) => r.deref()?.__r3f?.root?.getState()).find((r) => r?.controls && r.gl.domElement.isConnected);
      performance.setResourceTimingBufferSize(3000);
      window.links = 0;
      window.contexts = 0;
      if (cost) {
        const seen = new WeakSet(),
          get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (...args) {
          const result = get.apply(this, args);
          if (result instanceof WebGL2RenderingContext && !seen.has(result)) {
            seen.add(result);
            window.contexts++;
          }
          return result;
        };
        const gl = WebGL2RenderingContext.prototype,
          link = gl.linkProgram;
        gl.linkProgram = function (...args) {
          window.links++;
          return link.apply(this, args);
        };
      }
      window.sample = () => {
        const { camera, controls, scene, gl } = park(),
          dom = gl.domElement,
          ctx = gl.getContext();
        const sky = scene.getObjectByName('CommercialMapPhysicalSunriseSky').material.uniforms;
        const disk = scene.getObjectByName('CommercialMapWorldSpaceCelestialSun');
        const sun = scene.getObjectByName('CommercialMapAuthoritativeSunLight');
        const real = sun.position.clone().sub(sun.target.position).normalize();
        const dir = disk.position
          .clone()
          .sub(scene.getObjectByName('CommercialMapPhysicalSunriseSky').position)
          .normalize();
        const ext = ctx.getExtension('WEBGL_debug_renderer_info');
        const screen = JSON.parse(dom.dataset.commercialMapRenderHealth);
        const info = gl.info;
        return {
          position: camera.position.toArray(),
          target: controls.target.toArray(),
          zoom: camera.zoom,
          fov: camera.fov,
          buffer: [dom.width, dom.height],
          dpr: gl.getPixelRatio(),
          contexts: window.contexts,
          links: window.links,
          canvases: document.querySelectorAll('.commercial-map-canvas canvas').length,
          calls: info.render.calls,
          programs: info.programs.length,
          geometries: info.memory.geometries,
          textures: info.memory.textures,
          gpu: ext && ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL),
          health: screen.status,
          path: screen.path,
          losses: screen.contextLosses,
          exposure: gl.toneMappingExposure,
          sun: real.toArray(),
          alignment: Math.max(real.distanceTo(dir), real.distanceTo(sky.sunPosition.value)),
          solar: sun.intensity,
          key: sun.color.getHexString(),
          night: sky.nightBlend.value,
          rain: sky.rainBlend.value,
          density: sky.cloudFieldWeight?.value,
          twilight: sky.twilight?.value.toArray(),
          lamps: scene.getObjectByName('camada-iluminacao-noturna')?.visible,
          led: scene.getObjectByName('luminarias-led-noturnas')?.material.emissiveIntensity,
          pools: scene.getObjectByName('pocas-de-luz-noturnas-irradiancia')?.visible,
          ultra: gl.domElement.dataset.ultraState,
          field: sky.duskField?.value.name,
          detail: sky.duskDetail?.value,
          heap: performance.memory?.usedJSHeapSize,
          shadow: sun.shadow.mapSize.x,
          frame: info.render.frame,
          light: document.querySelector('[data-light]')?.dataset.light,
        };
      };
    }, cost);
    const page = await ctx.newPage();
    if (backgroundPort) {
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.bringToFront();
    }
    report.requests = 0;
    page.on('request', (r) => {
      if (r.url().includes('park-cloud-density')) report.requests++;
      if (r.url().includes('park-dusk-')) report.duskRequests = (report.duskRequests ?? 0) + 1;
    });
    if (mode === 'fallback')
      await page.route('**/park-cloud-density-*.webp', (route) =>
        route.fulfill({ status: 200, contentType: 'image/webp', body: 'invalid' }),
      );
    page.on('pageerror', (e) => report.errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || /THREE.WebGLProgram/.test(m.text())) report.errors.push(m.text().slice(0, 600));
    });
    // Pin only the controlled visual comparison. Timings exercise the account
    // preference and the live adaptive controller.
    const fixed = mode === 'base' || mode === 'shots';
    await page.goto('http://127.0.0.1:' + port + '/mapa-comercial' + (fixed ? '?qualityQa=HIGH' : ''), {
      waitUntil: 'commit',
    });
    await page.waitForFunction(
      () =>
        park()?.gl.domElement.dataset.commercialMapHydration === 'complete' &&
        !document.querySelector('[data-map-boot]'),
      null,
      { timeout: 90000 },
    );
    if (base)
      await page.waitForFunction(
        () => JSON.parse(park().gl.domElement.dataset.commercialMapSunriseDiagnostics).progress === 1,
      );
    await page.waitForTimeout(750);
    if (quality === 'ultra-realistic') {
      await page.evaluate(() => { window.reviewRoot = window.park; });
      await require('./ultra-views.cjs').enter(page);
    }
    const clock = page.locator(base ? '[data-commercial-map-control="night-mode"]:visible' : selectable);
    if (!base) assert.equal(await clock.count(), 1);
    assert.equal(report.requests, 0);
    assert.equal(report.duskRequests ?? 0, 0);
    report.opening = { clouds:report.requests, dusk:report.duskRequests ?? 0 };
    const shot = async (name) => {
      const now = await page.evaluate(() => sample());
      if (mode === 'fallback') assert.equal(now.density, 0);
      if (['shots', 'mobile'].includes(mode) && ['dawn', 'dusk'].includes(now.light)) assert.equal(now.density, 1);
      report.frames.push({ name, ...now });
      assert(now.alignment < 1e-5 && now.health === 'ready' && now.canvases === 1 && !now.losses);
      if (!video && !cost) await page.screenshot({ path: out + '/' + name + '.png' });
      write();
    };
    const pose = async (key) => {
      await page.evaluate(([p, t]) => {
        const { camera, controls, invalidate } = park();
        controls.reset();
        controls.minDistance = 0.1;
        controls.maxPolarAngle = Math.PI / 2 + 0.02;
        camera.position.fromArray(p);
        controls.target.fromArray(t);
        camera.fov = 38;
        camera.zoom = 1;
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
        controls.update();
        invalidate();
      }, poses[key]);
      await page.waitForTimeout(530);
    };
    const choose = async (expected, key) => {
      const control = clock;
      if (key) {
        await control.focus();
        await page.keyboard.press(key);
      } else if (mobile) await control.tap();
      else await control.click();
      if (!base) assert.equal(await clock.getAttribute('data-light'), expected);
    };
    const settle = async (light) => {
      await page.waitForFunction(
        (name) => {
          const u = park().scene.getObjectByName('CommercialMapPhysicalSunriseSky').material.uniforms;
          const target = name === 'dawn' || name === 'dusk';
          const settled =
            u.nightBlend.value === Number(name === 'night') &&
            (name === 'night' ||
              ((u.twilight?.value.x ?? 0) === Number(target) &&
                (!target || u.twilight.value.y === Number(name === 'dusk'))));
          // A post pass may keep running for the sales badges after the
          // lighting settles. Retain that tail separately from the transition.
          const probe = window.probe;
          if (settled && probe && !probe.done) {
            probe.elapsed = performance.now() - probe.start;
            probe.samples = probe.frames.length;
          }
          return settled;
        },
        light,
        { timeout: 12000 },
      );
      await page.waitForTimeout(150);
    };
    if (mode === 'base' || mode === 'shots' || mode === 'mobile') {
      for (const name of mode === 'base' ? ['day', 'night'] : ['day', 'dawn', 'return', 'dusk', 'night']) {
        const actual = name === 'return' ? 'day' : name;
        if (name !== 'day') {
          await choose(actual);
          await settle(actual);
        }
        for (const key of name === 'return'
          ? ['geral', 'brasilia']
          : mobile
            ? ['brasilia', 'nascente', 'poente']
            : Object.keys(poses)) {
          await pose(key);
          if (mobile && key === 'nascente') await page.waitForTimeout(420);
          await shot(key + '-' + name);
        }
      }
    } else if (video) {
      const drag = async (dx) => {
        await page.mouse.move(830, 451);
        await page.mouse.down();
        await page.mouse.move(830 + dx, 460, { steps: 54 });
        await page.mouse.up();
      };
      await pose('poente');
      await page.screencast.start({ path: out + '/cycle.webm', size: { width: 1366, height: 768 } });
      await page.waitForTimeout(600);
      for (const target of ['dawn', 'day', 'dusk', 'night', 'dawn']) {
        await choose(target);
        await settle(target);
        await page.waitForTimeout(460);
      }
      await pose('brasilia');
      const starting = await page.evaluate(() => sample().position);
      await drag(165);
      await choose('day');
      await drag(-105);
      await settle('day');
      await choose('dusk');
      await drag(-96);
      await settle('dusk');
      await page.waitForTimeout(580);
      await page.screencast.stop();
      assert.notDeepEqual(starting, await page.evaluate(() => sample().position));
    } else if (mode === 'idle') {
      report.parked = [];
      // Count actual park scene submissions. The compositor renders other
      // scenes as well, so gl.info.render.frame alone overcounts in Detalhe.
      await page.evaluate(() => {
        const scene = park().scene,
          previous = scene.onBeforeRender;
        window.submissions = 0;
        scene.onBeforeRender = function (...args) {
          window.submissions++;
          return previous.apply(this, args);
        };
      });
      for (const target of ['opening', 'dawn', 'day', 'dusk', 'night']) {
        if (target !== 'opening') {
          await choose(target);
          await settle(target);
        }
        await page.mouse.move(3, 3);
        for (const view of ['brasilia', 'nascente']) {
          await pose(view);
          await page.waitForTimeout(750);
          const read = () =>
            page.evaluate(() => {
              const { gl, scene } = park();
              const badges = scene.getObjectByName('pavilion-sales-progress-markers');
              return [
                performance.now(),
                gl.info.render.frame,
                window.submissions,
                badges?.userData.visibleIds.length ?? 0,
              ];
            });
          const [start, frame, count, markers] = await read();
          await page.waitForTimeout(1250);
          const [end, last, total] = await read();
          report.parked.push({
            target,
            view,
            markers,
            ms: Math.round(end - start),
            sceneFrames: total - count,
            passes: last - frame,
          });
          if (target === 'dusk' && view === 'nascente') {
            if (markers === 0) assert.equal(total - count, 0);
          }
          if (backgroundPort && target === 'dusk' && view === 'nascente') {
            await page.evaluate(() => {
              window.visibilityLog = [];
              document.addEventListener('visibilitychange', () => {
                visibilityLog.push({ hidden: document.hidden, frames: window.submissions, at: performance.now() });
              });
            });
            const other = await ctx.newPage();
            try {
              await other.bringToFront();
              await page.waitForTimeout(1300);
            } finally {
              await page.bringToFront();
              await other.close();
            }
            await page.waitForFunction(() => !document.hidden);
            report.background = await page.evaluate(() => window.visibilityLog);
            assert.deepEqual(report.background.map(e => e.hidden), [true, false]);
            assert.equal(report.background[1].frames, report.background[0].frames);
            assert(report.background[1].at - report.background[0].at > 1000);
          }
          await shot(view + '-' + target);
        }
      }
    } else if (cost) {
      await pose('brasilia');
      await shot('start');
      await page.evaluate(() => {
        const { gl, scene, camera } = park(),
          s = scene.getObjectByName('CommercialMapAuthoritativeSunLight');
        window.clockUniforms = scene.getObjectByName('CommercialMapPhysicalSunriseSky').material.uniforms;
        window.warmed = new Set(gl.info.programs);
        window.extra = () =>
          gl.info.programs
            .filter((k) => !warmed.has(k))
            .map((k) => {
              warmed.add(k);
              const owners = new Set();
              scene.traverse((m) => {
                if (!m.material) return;
                for (const mat of [m.material].flat())
                  if (gl.properties.get(mat).currentProgram === k)
                    owners.add(
                      [
                        mat.type,
                        mat.name,
                        m.name,
                        m.parent?.name,
                        m.parent?.parent?.name,
                        mat.color?.getHexString(),
                        m.geometry?.type,
                      ].join(':'),
                    );
              });
              return { name: k.name, owners: [...owners].slice(0, 3), key: k.cacheKey.slice(-70) };
            });
        const buffer = s.shadow.map,
          env = scene.environment,
          sky = scene.getObjectByName('CommercialMapPhysicalSunriseSky');
        window.stable = () =>
          gl === park().gl &&
          camera === park().camera &&
          scene === park().scene &&
          s === scene.getObjectByName(s.name) &&
          s.shadow.map === buffer &&
          scene.environment === env &&
          sky === scene.getObjectByName(sky.name);
      });
      // A separate run can force collections outside the measured transition.
      // Do not mix these intrusive probes into the ordinary timing series.
      const heapProbe = process.env.CLOCK_GC === '1' ? await ctx.newCDPSession(page) : null;
      const cycles = Number(process.env.CLOCK_CYCLES ?? 2);
      assert(Number.isInteger(cycles) && cycles > 0);
      for (const target of base ? ['night', 'day'] : Array(cycles).fill(['dawn', 'day', 'dusk', 'night']).flat()) {
        await clock.evaluate((el) =>
          el.addEventListener(
            'click',
            () => {
              const gl = park().gl,
                start = performance.now(),
                intervals = [],
                frames = [];
              let last = start,
                frame = gl.info.render.frame;
              window.probe = { intervals, frames, start, links: window.links };
              function sample(now) {
                if (frame !== gl.info.render.frame) {
                  frames.push(gl.info.render.calls);
                  if (!window.probe.fieldReady && window.clockUniforms?.duskDetail?.value === 1)
                    window.probe.fieldReady = performance.now() - start;
                  if (last !== start) intervals.push(now - last);
                  else window.probe.first = performance.now() - start;
                  last = now;
                  frame = gl.info.render.frame;
                }
                if (!window.probe.done) requestAnimationFrame(sample);
              }
              requestAnimationFrame(sample);
            },
            { capture: true, once: true },
          ),
        );
        await choose(target);
        await settle(target);
        const change = await page.evaluate(() => {
          const p = window.probe;
          p.done = true;
          return {
            stable: window.stable(),
            programs: window.extra(),
            elapsed: p.elapsed,
            links: window.links - p.links,
            first: p.first,
            fieldReady: p.fieldReady,
            frames: p.frames.slice(0, p.samples),
            intervals: p.intervals.slice(0, Math.max(0, p.samples - 1)),
            tail: p.intervals.slice(Math.max(0, p.samples - 1)),
          };
        });
        if (!base) {
          if (!change.stable) report.errors.push('changed resources: ' + target);
          if (change.links) report.errors.push(`linked ${change.links} on ${target}`);
        }
        await shot(target);
        report.frames.at(-1).change = change;
        const cycle = (report.frames.length - 1) / 4;
        if (heapProbe && target === 'night' && (cycle === 1 || cycle === cycles || cycle % 5 === 0)) {
          await heapProbe.send('HeapProfiler.collectGarbage');
          const memory = await heapProbe.send('Runtime.getHeapUsage');
          const dom = await heapProbe.send('Memory.getDOMCounters');
          (report.collected ??= []).push({ cycle, ...memory, ...dom });
        }
        if (report.frames.length <= 5) await page.waitForTimeout(920);
        write();
      }
      await heapProbe?.detach();
    } else if (mode === 'journey') {
      page.setDefaultTimeout(9000);
      const ctl = (key) => page.locator('[data-commercial-map-control="' + key + '"]:visible');
      const cameraStable = async () => {
        await page.waitForTimeout(500);
        await page.waitForFunction(
          () => JSON.parse(park().gl.domElement.dataset.commercialMapCameraTransition || '{}').status !== 'running',
        );
        await page.waitForTimeout(500);
      };
      const details = page.locator('.commercial-map-details-panel:visible');
      const close = async () => {
        const button = page.getByRole('button', { name: 'Fechar painel', exact: true }).last();
        if (await button.isVisible()) await button.click();
      };
      const search = async (code) => {
        await close();
        const input = page.locator('[data-commercial-map-search]:visible').first();
        if (!(await input.isVisible()))
          await page.locator('[data-commercial-map-shell-search-trigger]:visible').first().click();
        await input.fill(code);
        await input.press('Enter');
        await page
          .getByRole('listbox')
          .getByRole('option', { name: new RegExp(', ' + code + '\\.', 'i') })
          .first()
          .click();
        await details.waitFor();
        await cameraStable();
      };
      await page.evaluate(() => {
        window.original = park().gl;
        window.loaderRestarted = false;
        new MutationObserver(() => {
          if (document.querySelector('[data-map-boot]')) window.loaderRestarted = true;
        }).observe(document.body, { childList: true, subtree: true });
      });
      const start = await page.evaluate(() => sample());
      await page.mouse.move(723, 459);
      await page.mouse.down();
      await page.mouse.move(839, 460, { steps: 12 });
      await page.mouse.up();
      await page.mouse.wheel(0, -450);
      await cameraStable();
      const moved = await page.evaluate(() => sample());
      assert.notDeepEqual(moved.position, start.position);
      report.status = [];
      for (const [code, name] of [
        ['Q-D-01', 'Disponível'],
        ['Q-D-02', 'Vendido'],
        ['Q-D-04', 'Espaço cedido'],
        ['Q-D-07', 'Venda em aberto'],
        ['Q-D-11', 'Bloqueado'],
      ]) {
        await search(code);
        const pill = details.locator('.commercial-map-status-pill').first();
        const before = await page.evaluate(() => sample());
        for (const target of ['dawn', 'day', 'dusk']) {
          await choose(target);
          await settle(target);
          const now = await page.evaluate(() => sample());
          assert.deepEqual(now.position, before.position);
          assert.deepEqual(now.target, before.target);
          assert.match(await pill.innerText(), new RegExp(name + '$', 'i'));
          const title = await details.locator('h2').first().innerText();
          assert.match(title, new RegExp('Lote 0?' + Number(code.slice(-2)) + '\\b', 'i'));
          report.status.push({ code, name, target, title });
          if (target !== 'day') await shot(code + '-' + target);
        }
        await close();
        if (code !== 'Q-D-11') {
          await choose('night');
          await settle('night');
        }
      }
      await ctl('rain-mode').click();
      await page.waitForFunction(() => sample().rain === 1);
      await shot('rain');
      await ctl('rain-mode').click();
      await page.waitForFunction(() => sample().rain === 0);
      await settle('dusk');
      await ctl('hydrological-network').click();
      await page.waitForFunction(() => sample().twilight[0] === 0);
      await shot('hydro');
      assert.equal(await clock.getAttribute('aria-disabled'), 'true');
      await ctl('hydrological-network').click();
      await settle('dusk');
      const sales = page.getByRole('button', { name: 'Vendas', exact: true });
      for (const pressed of ['true', 'false']) {
        await sales.click();
        await page.waitForTimeout(450);
        assert.equal(await sales.getAttribute('aria-pressed'), pressed);
        assert.equal(await clock.getAttribute('data-light'), 'dusk');
      }
      await search('J');
      await settle('night');
      assert.equal(await clock.getAttribute('aria-disabled'), 'true');
      assert.equal(await clock.getAttribute('data-light'), 'dusk');
      await shot('local');
      await close();
      await settle('dusk');
      report.interiors = [];
      for (const code of ['B1', 'B6', 'B5']) {
        await search(code);
        const before = await page.evaluate(() => sample());
        await page.locator('[data-commercial-map-interior-trigger]:visible').first().click();
        const back = page.locator('[data-map-interior-back]:visible').first();
        await back.waitFor();
        await cameraStable();
        assert.equal(await clock.count(), 0);
        if (code === 'B5') {
          await page.locator('[data-wayfinding-target="B6"]:visible').first().click();
          await page.locator('[data-wayfinding-target="B5"]:visible').first().waitFor();
          await cameraStable();
        }
        await page.screenshot({ path: out + '/interior-' + code + '.png' });
        await back.click();
        await clock.waitFor();
        await cameraStable();
        await settle('dusk');
        const now = await page.evaluate(() => sample());
        const delta = (key) => Math.hypot(...now[key].map((v, i) => v - before[key][i]));
        report.interiors.push({ code, target: delta('target'), position: delta('position') });
        await shot('return-' + code);
        assert(delta('target') < 0.05 && delta('position') < 0.05);
        assert.equal(await clock.getAttribute('data-light'), 'dusk');
        await close();
      }
      assert(await page.evaluate(() => original === park().gl && !window.loaderRestarted));
    } else {
      report.control = await clock.boundingBox();
      if (mobile) assert(report.control.width >= 44 && report.control.height >= 44);
      const before = await page.evaluate(() => sample());
      await choose('dawn', mobile ? null : 'Enter');
      await settle('dawn');
      await shot('dawn');
      await choose('day', mobile ? null : 'Space');
      await settle('day');
      await choose('dusk');
      await settle('dusk');
      await shot('dusk');
      if (mode !== 'off') {
        await choose('night');
        await settle('night');
        await shot('night');
      } else assert((await clock.getAttribute('aria-label')).includes('Próximo: Amanhecer'));
      await choose('dawn');
      await settle('dawn');
      const after = await page.evaluate(() => sample());
      assert.deepEqual(after.target, before.target);
      assert.deepEqual(after.position, before.position);
      await clock.evaluate((el) => {
        for (let i = 0; i < 5; i++) el.click();
      });
      report.rapidClicks = 5;
      const expected = mode === 'off' ? 'dusk' : 'day';
      await settle(expected);
      await shot('rapid');
      assert.equal(await clock.getAttribute('data-light'), expected);
    }
    report.assets = await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(r=>/park-(cloud|dusk)/.test(r.name)).map(r=>({file:new URL(r.name).pathname,
        duration:r.duration,bytes:r.encodedBodySize,transferred:r.transferSize})));
    if (!base) assert.equal(report.requests, 1);
    if (cost && !base) {
      const start = report.frames[0];
      for (const f of report.frames.slice(1)) {
        assert.deepEqual(f.position,start.position);
        assert.deepEqual(f.target,start.target);
        assert.equal(f.contexts,start.contexts);
        assert.deepEqual(f.buffer,start.buffer);
        assert.equal(f.dpr,start.dpr);
        if (quality === 'ultra-realistic') assert.equal(f.ultra, 'active');
        if (f.name === 'dusk' && f.detail !== undefined) {
          assert.equal(f.detail,1);
          assert.equal(f.pools,false);
          assert(f.led>0 && f.led<3.2);
        }
      }
      assert.equal(report.duskRequests ?? 0,Number(start.detail !== undefined));
    }
    assert.deepEqual(report.errors, []);
    assert.deepEqual(fixture.mutations, []);
  } catch (error) {
    const tab = ctx.pages()[0];
    if (tab) await tab.screenshot({ path: out + '/failure.png', timeout: 2500 }).catch(() => {});
    throw error;
  } finally {
    write();
    fixture.close();
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
