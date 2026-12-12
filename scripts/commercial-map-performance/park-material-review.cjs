// Visual lab, separate from measured interactions. Extend orbit limits only for fixed eye-height poses.
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { install } = require('../internal-ground/fixture.cjs');
const [port, inventory, out] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !out) throw Error('Expected loopback port, synthetic inventory and output directory');
const video = process.env.PARK_VIDEO === '1';
const diagnostics = process.env.PARK_PASSES === '1';
const views = [
  ['geral', [2, 123, 108], [0, 0, -13]],
  ['brasilia', [13.45, 4.7, 25.7], [2.4, 0.75, 19.8]],
  ['fachada', [6.65, 0.27, 16.55], [3.5, 0.3, 18.4]],
  ['argentina', [13.4, 0.26, 17.13], [7, 0.26, 17.25]],
  ['arvoredo', [-14.12, 0.35, 13.1], [-14, 0.36, 5.2]],
  ['rural', [19, 5.9, -42], [8.7, 2.35, -30.8]],
  ['cruzamento', [13.5, 2.5, 19.13], [13.4, 0, 16.85]],
  ['torre', [-49, 10.1, -32], [1, 1.4, 0]],
  ['telha', [9, 8.8, 31], [-9, 0.8, 12]],
];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' }),
    ctx = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      deviceScaleFactor: 1,
      serviceWorkers: 'block',
    });
  const fixture = await install(ctx, JSON.parse(fs.readFileSync(inventory)), { network: true });
  try {
    const page = await ctx.newPage(),
      cdp = await ctx.newCDPSession(page);
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 300));
    });
    page.on('pageerror', (e) => errors.push(e.message));
    if (process.env.PARK_FAIL_METAL) await page.route('**/warm-metal-v1.webp', (r) => r.abort());
    if (video) await page.screencast.start({ path: out + '/entrada.webm', size: { width: 960, height: 540 } });
    page.on('pageerror', (e) => console.error(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 800));
    });
    await page.addInitScript(() => {
      const inspector = (window.__THREE_DEVTOOLS__ = new EventTarget()),
        scenes = [];
      inspector.addEventListener('observe', (e) => {
        if (e.detail.isScene) scenes.push(new WeakRef(e.detail));
      });
      window.root = () =>
        scenes.map((s) => s.deref()?.__r3f?.root?.getState?.()).find((s) => s?.controls && s.gl.domElement.isConnected);
      localStorage.setItem('commercial-map:appearance', 'warm-natural');
    });
    if (process.env.PROFILE) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.start');
    }
    await page.goto('http://127.0.0.1:' + port + '/mapa-comercial?qualityQa=HIGH', { waitUntil: 'commit' });
    const drag = async (dx, dy, n = 16) => {
      await page.mouse.move(805, 490);
      await page.mouse.down();
      await page.mouse.move(805 + dx, 490 + dy, { steps: n });
      await page.mouse.up();
    };
    let early = null;
    if (video) {
      await page.waitForFunction(() => window.root());
      await page.evaluate(() => {
        window.earlyTarget = [];
        document.addEventListener(
          'pointerdown',
          (e) => {
            window.earlyTarget.push({
              canvas: e.target === root().gl.domElement,
              blocked: !!document.querySelector('[data-map-boot]'),
            });
          },
          { once: true, capture: true },
        );
      });
      const before = await page.evaluate(() => ({
        blocked: !!document.querySelector('[data-map-boot]'),
        hit: document.elementFromPoint(805, 490)?.tagName,
        pose: root().camera.matrixWorld.toArray(),
      }));
      await drag(20, 8, 3);
      early = {
        ...before,
        events: await page.evaluate(() => window.earlyTarget),
        changed: await page.evaluate(
          (p) => !root().camera.matrixWorld.elements.every((v, i) => p[i] === v),
          before.pose,
        ),
      };
    }
    await page.waitForFunction(
      () =>
        window.root() &&
        document.querySelector('canvas[data-commercial-map-ready=true]') &&
        !document.querySelector('[data-map-boot]'),
    );
    if (process.env.PROFILE)
      fs.writeFileSync(out + '/cpu.json', JSON.stringify((await cdp.send('Profiler.stop')).profile));
    await page.screenshot({ path: out + '/primeiro.png' });
    if (video) {
      await drag(42, 12);
      await drag(-42, -12);
      await page.screencast.stop();
    }
    await page.waitForFunction(() => root().gl.domElement.dataset.commercialMapHydration === 'complete', null, {
      timeout: 90000,
    });
    await page.screenshot({ path: out + '/completo.png' });
    if (video) await page.screencast.start({ path: out + '/passeio.webm', size: { width: 1280, height: 720 } });
    const started = Date.now();
    const poses = [];
    const passes = diagnostics ? require('./park-material-passes.cjs') : null;
    for (const [name, p, t] of views) {
      if (video && ['cruzamento', 'telha'].includes(name)) continue;
      if (diagnostics && !['brasilia', 'fachada', 'rural', 'torre'].includes(name)) continue;
      await page.evaluate(
        ([p, t]) => {
          const { controls, camera, invalidate } = root();
          controls.reset();
          controls.minDistance = 0.1;
          controls.maxPolarAngle = Math.PI / 2 + 0.02;
          controls.target.fromArray(t);
          camera.position.fromArray(p);
          camera.zoom = 1;
          camera.fov = 38;
          camera.clearViewOffset();
          camera.updateProjectionMatrix();
          controls.update();
          invalidate();
        },
        [p, t],
      );
      await page.waitForTimeout(650);
      await page.screenshot({ path: out + '/' + name + '.png' });
      const data = await page.evaluate((name) => {
        const { camera, controls, gl, scene, raycaster, pointer } = root(),
          canvas = gl.domElement,
          box = canvas.getBoundingClientRect(),
          ctx = gl.getContext(),
          owners = [];
        for (const [x, y] of {
          cruzamento: [
            [600, 420],
            [742, 444],
            [718, 590],
            [656, 551],
          ],
          telha: [
            [238, 572],
            [110, 468],
            [1040, 496],
            [544, 321],
            [111, 92],
            [634, 558],
          ],
          torre: [
            [300, 680],
            [454, 160],
            [754, 593],
            [76, 439],
          ],
          fachada: [
            [680, 400],
            [713, 655],
          ],
          brasilia: [
            [530, 469],
            [425, 410],
            [801, 350],
          ],
        }[name] || []) {
          const ray = new raycaster.constructor();
          ray.setFromCamera(
            pointer.clone().set((2 * (x - box.x)) / box.width - 1, 1 - (2 * (y - box.y)) / box.height),
            camera,
          );
          const hits = [];
          scene.traverseVisible((m) => {
            if (m.isMesh && m.geometry.attributes.position && m.material.visible !== false)
              Object.getPrototypeOf(m).raycast.call(m, ray, hits);
          });
          const sample = hits.sort((a, b) => a.distance - b.distance)[0];
          const ancestry = [];
          for (let m = sample?.object; m; m = m.parent) if (m.name) ancestry.push(m.name);
          const m = sample?.object.material;
          owners.push({
            x,
            y,
            ancestry,
            material: m?.name,
            type: m?.type,
            texture: m?.map?.name,
            color: m?.color?.getHexString(),
            mesh: sample?.object.type,
            repeat: m?.map?.repeat.toArray(),
            normal: m?.normalScale?.toArray(),
            point: sample?.point.toArray(),
          });
        }
        return {
          name,
          position: camera.position.toArray(),
          target: controls.target.toArray(),
          fov: camera.fov,
          zoom: camera.zoom,
          buffer: [canvas.width, canvas.height],
          dpr: gl.getPixelRatio(),
          tier: JSON.parse(canvas.dataset.commercialMapExecution).tier,
          gpu: ctx.getParameter(ctx.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
          version: ctx.getParameter(ctx.VERSION),
          parallel: !!ctx.getExtension('KHR_parallel_shader_compile'),
          programs: gl.info.programs.length,
          ...gl.info.memory,
          ...gl.info.render,
          owners,
        };
      }, name);
      if (video) data.videoMs = Date.now() - started;
      poses.push(data);
      if (video) {
        const amount = name === 'fachada' ? 10 : name === 'geral' ? 32 : 26;
        await drag(amount, 0, 24);
        await page.waitForTimeout(250);
        await drag(-amount, 0, 24);
        await page.waitForTimeout(550);
      }
      if (passes) await passes(page, name, out);
      fs.writeFileSync(out + '/poses.json', JSON.stringify(poses, null, 2));
    }
    if (video) await page.screencast.stop();
    fs.writeFileSync(
      out + '/status.json',
      JSON.stringify(
        {
          early,
          errors,
          health: await page.evaluate(() => JSON.parse(root().gl.domElement.dataset.commercialMapRenderHealth)),
        },
        null,
        2,
      ),
    );
    if (errors.length && !process.env.PARK_FAIL_METAL) throw Error(errors.join('\n'));
  } finally {
    await browser.close();
    await fixture.close?.();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
