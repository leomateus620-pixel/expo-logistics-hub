// Production preview and loopback-only synthetic RPCs (see validation notes).
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { launch, context } = require('../public-park/browser-common.cjs');
const { install } = require('../internal-ground/fixture.cjs');
const [port, dir, surface = 'park', loops = '20', cold = '1'] = process.argv.slice(2);
const management = surface === 'management',
  park = surface === 'park',
  mobile = !!process.env.MOBILE;
const name = dir + '/' + surface;
async function measure(browser, cycle) {
  const ctx = management
    ? await browser.newContext({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        hasTouch: mobile,
        isMobile: mobile,
        serviceWorkers: 'block',
      })
    : await context(browser, mobile);
  let fixture;
  if (management) fixture = await install(ctx, JSON.parse(fs.readFileSync(dir + '/../g.json')), { network: true });
  else
    await ctx.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== 'mapafenasoja.com') return route.abort();
      const response = await route.fetch({
        url: 'http://127.0.0.1:' + (u.pathname.startsWith('/__fixture/') ? process.env.PARK_CANDIDATE_PORT || '56448' : port) + u.pathname + u.search,
      });
      await route.fulfill({ response });
    });
  await ctx.addInitScript((management) => {
    if (management) {
      const inspector = (window.__THREE_DEVTOOLS__ = new EventTarget()),
        scenes = [];
      inspector.addEventListener('observe', (e) => {
        if (e.detail.isScene) scenes.push(new WeakRef(e.detail));
      });
      window.qaRoot = () =>
        scenes
          .map((s) => s.deref()?.__r3f?.root?.getState?.())
          .find((s) => s?.controls && s.gl.domElement.isConnected);
    }
    const ids = new WeakMap();
    let seq = 0,
      boot = 0,
      lost = 0,
      loading = false;
    const id = (o) => {
      if (!ids.has(o)) ids.set(o, ++seq);
      return ids.get(o);
    };
    document.addEventListener('webglcontextlost', () => lost++, true);
    new MutationObserver(() => {
      const now = !!document.querySelector('[data-map-boot],.public-map-stage');
      if (now && !loading) boot++;
      loading = now;
    }).observe(document, { childList: true, subtree: true });
    performance.setResourceTimingBufferSize(10000);
    window.sample = () => {
      const s = qaRoot();
      if (!s) return null;
      const { gl, camera, controls, scene } = s;
      let biggest;
      scene.traverse((o) => {
        if ((o.geometry?.attributes.position?.count || 0) > (biggest?.geometry.attributes.position.count || 0))
          biggest = o;
      });
      const r = gl.domElement.getBoundingClientRect();
      const project = (v) =>
        v
          .clone()
          .project(camera)
          .toArray()
          .slice(0, 2)
          .map((n, i) => (i ? r.top + ((1 - n) * r.height) / 2 : r.left + ((1 + n) * r.width) / 2));
      const d = controls.target.distanceTo(camera.position) * 0.08;
      const points = (window.points ??= [
        controls.target.clone(),
        controls.target.clone().addScalar(d),
        controls.target.clone().setX(controls.target.x - d),
      ]);
      return {
        at: performance.now(),
        controls: controls.enabled,
        active: s.frameloop,
        ids: [
          gl.domElement.parentElement,
          gl.domElement,
          gl,
          gl.getContext(),
          scene,
          biggest.parent,
          biggest.geometry,
          biggest.material,
        ].map(id),
        points: points.map(project),
        size: [r.width, r.height, gl.getPixelRatio()],
        pose: [...camera.position.toArray(), ...controls.target.toArray(), camera.zoom, camera.fov],
        boot,
        lost,
        frame: gl.info.render.frame,
        programs: gl.info.programs.length,
        ...gl.info.memory,
        heap: performance.memory.usedJSHeapSize,
      };
    };
  }, management);
  const p = await ctx.newPage();
  p.setDefaultTimeout(65000);
  p.on('pageerror', (e) => console.log('error', e.message.slice(0, 160)));
  const url = management
    ? 'http://127.0.0.1:' + port + '/mapa-comercial'
    : 'https://mapafenasoja.com/' + (park ? 'parque-completo' : 'areas/' + surface + '/synthetic-fixture');
  const wait = async (inside) =>
    p.waitForFunction(
      ({ park, inside }) => {
        const s = window.qaRoot?.(),
          c = s?.gl.domElement;
        if (
          !c ||
          !s.controls.enabled ||
          !c.checkVisibility({ visibilityProperty: true }) ||
          c.dataset.commercialMapReady !== 'true' ||
          document.querySelector('[data-map-boot]') ||
          s.frameloop === 'never'
        )
          return false;
        return (
          !park ||
          (c.closest('.park-scene')?.dataset.ready === 'true' &&
            !!document.querySelector('[data-park-entrance]') !== inside)
        );
      },
      { park, inside },
    );
  const sample = () => p.evaluate(() => sample());
  const shot = async (n) => p.screenshot({ path: name + '-' + n + '.jpg', quality: 65 });
  try {
    await p.goto(url, { waitUntil: 'commit' });
    await wait(false);
    console.log('cold', cycle, (await sample()).at, browser.version());
    if (cycle || !+loops) return;
    await p.waitForTimeout(900);
    const button = (name) => p.getByRole('button', { name, exact: true }).first();
    for (let i = 0; i < +loops; i++) {
      if (!i) {
        await p.evaluate(() => {
          const s = qaRoot();
          s.camera.position.x += 17;
          s.controls.update();
          s.invalidate();
        });
        await p.waitForTimeout(350);
        await shot('before');
      }
      const before = await sample();
      if (management) {
        const portal = p.locator('a[href="/portal"]').first();
        await portal.evaluate((b) => b.click());
        await p.locator('.portal-primary-entry__control[href="/mapa-comercial"]').first().waitFor();
      } else if (park) {
        await p.locator('[data-park-entrance="pavilhao-8"]').evaluate((b) => b.click());
        await wait(true);
      } else {
        await button('Lista').click();
        await p.waitForTimeout(160);
      }
      const away = await sample();
      if (!i) await shot('away');
      await p.waitForTimeout(Number(process.env.DWELL || 250));
      const start = await p.evaluate(() => {
        window.start = performance.now();
        return { at: start, frame: qaRoot()?.gl.info.render.frame };
      });
      if (management)
        await p
          .locator('.portal-primary-entry__control[href="/mapa-comercial"]')
          .first()
          .evaluate((b) => b.click());
      else await button(park ? 'Voltar ao parque' : 'Mapa').evaluate((b) => b.click());
      await wait(false);
      const first = await sample();
      await p.waitForTimeout(300);
      const end = await sample();
      if (!i) await shot('after');
      const network = await p.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .filter((r) => r.startTime >= window.start)
          .map((r) => [
            r.name
              .split('?')[0]
              .split('/')
              .pop()
              .replace(/[^a-z_].*/i, ''),
            r.responseEnd - r.startTime,
            r.transferSize,
          ]),
      );
      const cdp = await ctx.newCDPSession(p);
      if (process.env.COLLECT_GARBAGE) await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
      const { documents, nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters');
      await cdp.detach();
      console.log(
        JSON.stringify({
          i,
          before,
          away,
          start,
          first,
          end,
          network,
          documents,
          nodes,
          jsEventListeners,
          usedSize,
          backingStorageSize,
        }),
      );
      if (process.env.VERIFY_RESUME) {
        for (const sample of [first, end]) {
          assert.deepEqual(sample.ids, before.ids, 'Renderer or exterior resource replaced');
          assert.equal(sample.boot, before.boot, 'Global loader restarted');
          assert.equal(sample.lost, before.lost, 'WebGL context lost');
          sample.points.forEach(([x, y], index) => {
            const [u, v] = before.points[index];
            assert.ok(Math.hypot(x - u, y - v) <= 2, 'Camera moved more than 2 CSS pixels');
          });
        }
        if (!park) assert.equal(start.frame, away.frame, 'Suspended scene rendered');
        assert.ok(!network.some(([name]) => /^public_park_(inventory|geometry)$/.test(name)));
      }
      if (i === +loops - 1) {
        const box = await p.locator('canvas[data-commercial-map-ready=true]').first().boundingBox();
        await p.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.45);
        await p.mouse.down();
        const input = await sample();
        await p.mouse.move(box.x + box.width * 0.45 + 32, box.y + box.height * 0.45 + 12);
        await p.mouse.up();
        await p.waitForFunction(
          (pose) => sample().pose.some((x, i) => Math.abs(x - pose[i]) > 0.0001),
          input.pose,
          { timeout: 3000 },
        );
        console.log('drag', (await sample()).at - input.at);
      }
    }
  } catch (e) {
    console.log(await p.evaluate(() => [document.body.innerText.slice(0, 400), window.sample?.()]));
    throw e;
  } finally {
    await ctx.close();
    fixture?.close();
  }
}
(async () => {
  const browser = await launch();
  try {
    for (let i = 0; i < +cold; i++) await measure(browser, i);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
