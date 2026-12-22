const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PerspectiveCamera, Vector3 } = require('three');
const { launch, context, park, area } = require('./browser-common.cjs');
const fixture = JSON.parse(fs.readFileSync(process.env.PARK_FIXTURE || '/tmp/park-fixture.json'));
const out = process.env.PARK_TEST_OUTPUT || 'docs/validation/public-park';
const scopes = ['exporural', 'industria-comercio-servicos-externo', 'espaco-automovel'];
const sectorNames = ['Exporural', 'Indústria, Comércio e Serviços — área externa', 'Espaço do Automóvel'];
const pavilions = [1, 3, 5, 8, 12, 13, 14];
const ready = (page) => page.locator('.park-scene[data-ready="true"] canvas').waitFor({ timeout: 75000 });
const sheet = (page) => page.locator('.public-map-details').waitFor({ timeout: 10500 });
const calls = (page) => page.evaluate(() => window.parkQA.requests);
const pose = (page) =>
  page
    .locator('canvas')
    .first()
    .evaluate((el) => {
      if (el.dataset.commercialMapCameraDiagnostics) return JSON.parse(el.dataset.commercialMapCameraDiagnostics);
      const { camera, raycaster } = window.qaRoot();
      return {
        position: camera.position.toArray(), quaternion: camera.quaternion.toArray(),
        fov: camera.fov, near: camera.near, far: camera.far, zoom: camera.zoom, viewOffset: camera.view,
        interiorEntityId: raycaster.layers.isEnabled(1),
      };
    });
const draw = (page, name, mobile) =>
  page.screenshot({
    path: path.join(out, (mobile ? 'celular-' : 'desktop-') + name + '.jpg'),
    type: 'jpeg',
    quality: 86,
  });
async function nav(page, name) {
  if (name === 'Pavilhões') return page.getByRole('button', { name, exact: true }).click();
  const toggle = page.getByRole('button', { name: 'Áreas', exact: true });
  if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  const shortcut = page.locator('#park-areas').getByRole('button', { name, exact: true });
  assert.equal((await shortcut.innerText()).trim(), name);
  await shortcut.click();
}
async function openRoom(page, n) {
  if (!(await page.locator('[data-directory-entry="pavilhao-' + n + '"]').isVisible())) await nav(page, 'Pavilhões');
  await page.locator('[data-directory-entry="pavilhao-' + n + '"]').click();
  await ready(page);
  assert.match(page.url(), new RegExp('area=pavilhao-' + n + '(?:&|$)'));
}
async function settle(page) {
  await page.waitForTimeout(700);
  for (let i = 0; i < 12; i++) {
    const a = await pose(page);
    await page.waitForTimeout(160);
    const b = await pose(page);
    if (JSON.stringify(a.position) === JSON.stringify(b.position)) return b;
  }
  return pose(page);
}
async function clickXY(page, point, mobile) {
  if (mobile) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}
function pointFor(ring, elevation, box, view) {
  const points = ring.slice(0, -1);
  const camera = new PerspectiveCamera(view.fov, box.width / box.height, view.near, view.far);
  camera.zoom = view.zoom;
  camera.position.fromArray(view.position);
  camera.quaternion.fromArray(view.quaternion);
  if (view.viewOffset?.enabled) {
    const o = view.viewOffset;
    camera.setViewOffset(o.fullWidth, o.fullHeight, o.offsetX, o.offsetY, o.width, o.height);
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const v = new Vector3(
    points.reduce((sum, p) => sum + p[0], 0) / points.length,
    elevation,
    points.reduce((sum, p) => sum + p[1], 0) / points.length,
  ).project(camera);
  return { x: Math.round(box.x + ((v.x + 1) * box.width) / 2), y: Math.round(box.y + ((1 - v.y) * box.height) / 2) };
}
async function mapPick(page, scope, mobile) {
  const view = await settle(page),
    box = await page.locator('.park-scene canvas').boundingBox();
  const list = fixture.lots.filter((l) => l.scope === scope && l.availability === 'AVAILABLE');
  const shapes = scope.startsWith('pavilhao') ? fixture.interiors[scope] : fixture.shapes;
  const shapeById = new Map(shapes.map((s) => [s.id, s]));
  for (const lot of list.filter((_, i) => i % 3 === 0).slice(0, 45)) {
    const shape = shapeById.get(lot.entityId);
    if (!shape?.rings[0]?.length) continue;
    const xy = pointFor(shape.rings[0], (shape.elevation ?? 0) + (shape.height ?? 0) + 0.015, box, view);
    if (xy.x < box.x + 10 || xy.y < box.y + 10 || xy.x > box.x + box.width - 10 || xy.y > box.y + box.height - 10)
      continue;
    const canvas = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', xy);
    if (!canvas) continue;
    await page.evaluate(() => {
      document.addEventListener('pointerdown', () => { window.parkQA.pickStart = performance.now(); }, { once: true, capture: true });
    });
    await clickXY(page, xy, mobile);
    try {
      await page.locator('.public-map-details').waitFor({ timeout: 550 });
    } catch {
      continue;
    }
    const request = (await calls(page))
      .filter((r) => r.name === 'public_park_lot' && JSON.parse(r.body)._lot)
      .at(-1);
    const id = request && JSON.parse(request.body)._lot;
    const picked = fixture.lots.find((l) => l.id === id);
    if (picked?.scope === scope && picked.availability === 'AVAILABLE') {
      const pickToSheetMs = await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() =>
        resolve(performance.now() - window.parkQA.pickStart))));
      return { picked, xy, pickToSheetMs };
    }
    await page.getByRole('button', { name: 'Fechar ficha do lote' }).click();
  }
  throw Error('Nenhum lote selecionado pelo canvas em ' + scope);
}
async function publishSale(page, lot, automatic) {
  await page.evaluate((id) => {
    window.parkQA.revision = 'sale-' + id;
    window.qaCanvas = document.querySelector('.park-scene canvas');
  }, lot.id);
  if (!automatic) await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(
    () => document.querySelector('.public-map-details [data-availability]')?.textContent.includes('Vendido'),
    null,
    { timeout: 27000 },
  );
  assert(await page.evaluate(() => window.qaCanvas === document.querySelector('.park-scene canvas')));
  assert((await page.locator('.public-map-details').getByText('Empresa homologada', { exact: true }).count()) > 0);
  await page.waitForFunction(() => document.querySelector('.public-map-details img')?.naturalWidth === 96);
}
async function resources(page) {
  return page.evaluate(() => {
    const gl = window.qaRoot()?.gl;
    const r = JSON.parse(document.querySelector('canvas')?.dataset.commercialMapRendererInfo || '{}');
    return {
      canvases: document.querySelectorAll('canvas').length,
      geometries: gl?.info.memory.geometries ?? r.geometries,
      textures: gl?.info.memory.textures ?? r.textures,
      programs: gl?.info.programs.length ?? r.programs,
      heap: performance.memory?.usedJSHeapSize ?? null,
    };
  });
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch(),
    report = { profiles: {}, events: [] };
  const contexts = [];
  const save = () => fs.writeFileSync(path.join(out, 'e2e.json'), JSON.stringify(report, null, 2) + '\n');
  try {
    for (const mobile of [false, true]) {
      const ctx = await context(browser, mobile);
      contexts.push(ctx);
      const p = await ctx.newPage();
      p.setDefaultTimeout(7000);
      p.on('pageerror', (e) => report.events.push(e.message.slice(0, 180)));
      const cdp = await ctx.newCDPSession(p);
      const rec = (report.profiles[mobile ? 'celular' : 'desktop'] = { pavilions: [], sectors: [], cycles: [] });
      await p.goto(park, { waitUntil: 'commit' });
      await ready(p);
      await settle(p);
      await draw(p, 'parque', mobile);
      const initial = await p.evaluate(() =>
        performance.getEntriesByType('resource').map((r) => r.name.split('/').pop()),
      );
      rec.initialPlans = initial.filter((n) => /^pavilion\d+CommercialReference/.test(n));
      assert.deepEqual(rec.initialPlans, []);
      assert(!(await calls(p)).some((r) => r.name === 'public_park_lot'));
      assert.equal(await p.locator('header').count(), 1);
      const legend = p.locator('.park-legend');
      if (mobile) await p.getByRole('button', { name: 'Legenda' }).click();
      for (const label of ['Disponível', 'Vendido', 'Bloqueado', 'Cedido a empresa ou instituição', 'Uso FENASOJA'])
        assert(await legend.getByText(label, { exact: true }).isVisible());
      if (mobile) await p.getByRole('button', { name: 'Legenda' }).click();
      assert.equal(await p.locator('[data-park-entrance="pavilhao-7"]').count(), 0);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      if (!mobile) {
        await p.evaluate(() => {
          const canvas = window.qaRoot().gl.domElement;
          const extension = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
          if (!extension) throw Error('WEBGL_lose_context unavailable');
          window.publicLoss = { recovered: false, canvas };
          canvas.addEventListener('webglcontextrestored', () => { window.publicLoss.recovered = true; }, { once: true });
          canvas.addEventListener('webglcontextlost', () => {
            window.publicLoss.restore = () => extension.restoreContext();
          }, { once: true });
          extension.loseContext();
        });
        await p.waitForFunction(() => window.publicLoss.restore && document.querySelector('.park-scene')?.dataset.ready === 'false');
        await p.evaluate(() => window.publicLoss.restore());
        await ready(p);
        report.contextRestoration = await p.evaluate(() => {
          const canvas = window.qaRoot().gl.domElement;
          return {
            restored: window.publicLoss.recovered, sameCanvas: canvas === window.publicLoss.canvas,
            health: JSON.parse(canvas.dataset.commercialMapRenderHealth),
            ready: canvas.dataset.commercialMapReady === 'true',
          };
        });
        assert(report.contextRestoration.restored && report.contextRestoration.sameCanvas && report.contextRestoration.ready);
        assert.equal(report.contextRestoration.health.contextLosses, 1);
      }
      const baseView = await pose(p),
        box = await p.locator('.park-scene canvas').boundingBox();
      for (const code of ['B12', 'C1']) {
        const shape = fixture.shapes.find((s) => s.code === code);
        const xy = pointFor(shape.rings[0], shape.height || 0, box, baseView);
        if (await p.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', xy)) {
          await clickXY(p, xy, mobile);
          await p.waitForTimeout(130);
          assert.equal(await p.locator('.public-map-details').count(), 0);
        }
      }
      for (const [i, slug] of scopes.entries()) {
        await nav(p, sectorNames[i]);
        await ready(p);
        const { picked, pickToSheetMs } = await mapPick(p, slug, mobile);
        (rec.pointerToSheetMs ??= {})[slug] = pickToSheetMs;
        rec.sectors.push(slug);
        if (i === 0) {
          await draw(p, 'ficha', mobile);
          await publishSale(p, picked, !mobile);
        }
        await p.getByRole('button', { name: 'Fechar ficha do lote' }).click();
        const labels = await p
          .locator('canvas')
          .first()
          .evaluate((el) => JSON.parse(el.dataset.commercialMapLotNumbers ?? '[]'));
        assert.equal(labels.length, new Set(labels.map((l) => l.id)).size);
      }
      await nav(p, 'Parque inteiro');
      await settle(p);
      const pin = p.locator('[data-park-entrance="pavilhao-1"]');
      assert(await pin.isVisible());
      await pin.focus();
      await p.keyboard.press('Enter');
      await ready(p);
      await draw(p, 'pavilhao', mobile);
      const picked = (await mapPick(p, 'pavilhao-1', mobile)).picked;
      await publishSale(p, picked, !mobile);
      await p.getByRole('button', { name: 'Fechar ficha do lote' }).click();
      await p.goBack();
      await ready(p);
      await settle(p);
      assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('data-park-entrance')), 'pavilhao-1');
      await p.goForward();
      await ready(p);
      assert.match(p.url(), /pavilhao-1/);
      await p.reload({ waitUntil: 'commit' });
      await ready(p);
      await p.getByRole('button', { name: 'Voltar ao parque' }).click();
      await ready(p);
      rec.pavilions.push(1);
      for (const n of pavilions.slice(1)) {
        await openRoom(p, n);
        const interior = await pose(p);
        assert(interior.interiorEntityId);
        rec.pavilions.push(n);
        if (n === 13) await mapPick(p, 'pavilhao-13', mobile);
        await p.getByRole('button', { name: 'Voltar ao parque' }).click();
        await ready(p);
        // Sample after deferred disposal of interior-only resources.
        await p.waitForTimeout(750);
        await cdp.send('HeapProfiler.collectGarbage');
        const heap = await cdp.send('Runtime.getHeapUsage');
        rec.cycles.push({ ...(await resources(p)), heap: heap.usedSize, backingStorage: heap.backingStorageSize });
      }
      await nav(p, 'Exporural');
      await p.getByRole('button', { name: 'Lista', exact: true }).click();
      await p.locator('.public-map-list li button').first().waitFor();
      await draw(p, 'lista', mobile);
      assert.equal(await p.locator('.park-scene canvas').count(), 1);
      assert(await p.locator('.park-scene canvas').isHidden());
      assert.equal(await p.evaluate(() => window.qaRoot().frameloop), 'never');
      await p.locator('.public-map-list li button').first().click();
      await sheet(p);
      await p.evaluate(() => {
        window.parkQA.withdrawn = 'exporural';
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await p.waitForFunction(
        () => !document.querySelector('.public-map-details') && !location.search.includes('exporural'),
        null,
        { timeout: 22000 },
      );
      if (mobile) await p.getByRole('button', { name: 'Áreas', exact: true }).click();
      assert.equal(await p.locator('#park-areas').getByRole('button', { name: 'Exporural', exact: true }).count(), 0);
      assert((await calls(p)).every((r) => r.name.startsWith('public_park_')));
      save();
      await ctx.close();
      contexts.pop();
    }
    const ctx = await context(browser);
    contexts.push(ctx);
    const dedicated = await ctx.newPage();
    await dedicated.route('**/__fixture/public_map_inventory', async (route) => {
      const inventory = structuredClone(fixture.inventories.exporural);
      for (const [number, marker] of [['18', 'FENASOJA'], ['25', null]]) {
        const lot = inventory.lots.find(row => row.block === 'S' && row.lotNumber === number);
        assert(lot);
        Object.assign(lot, { availability: 'UNAVAILABLE', cession: { marker } });
      }
      await route.fulfill({ json: inventory });
    });
    await dedicated.goto(area(new URL(park).port, 'exporural'));
    await dedicated.waitForFunction(() => {
      const scene = window.qaRoot()?.scene;
      return scene?.getObjectByName('cession-fenasoja') && scene.getObjectByName('cession-prohibition');
    }, null, { timeout: 60000 });
    report.dedicatedCessionColors = await dedicated.evaluate(() => {
      const scene = window.qaRoot().scene;
      return Boolean(scene.getObjectByName('public-grayscale-context')) &&
        ['cession-fenasoja', 'cession-prohibition'].every(name => {
          const marker = scene.getObjectByName(name);
          return marker.layers.isEnabled(0) && !marker.material.name.startsWith('public-context:');
        });
    });
    assert(report.dedicatedCessionColors, 'Authorized cession ink must keep its own material');
    await dedicated.close();
    const p = await ctx.newPage();
    await p.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (name, ...args) {
        return name.startsWith('webgl') ? null : original.call(this, name, ...args);
      };
    });
    await p.goto(park + '?area=pavilhao-3&token=synthetic-untrusted#anything');
    await p.locator('.public-map-list li button').first().waitFor();
    assert.equal(await p.locator('canvas').count(), 0);
    assert.equal(
      await p.evaluate(() =>
        performance.getEntriesByType('resource').some((r) => /\/ParkScene-|\/CommercialMapCanvas-/.test(r.name)),
      ),
      false,
    );
    assert.equal(new URL(p.url()).search, '?area=pavilhao-3');
    await p.locator('.public-map-list li button').first().focus();
    await p.keyboard.press('Enter');
    await sheet(p);
    report.noWebGL = true;
    const race = await ctx.newPage();
    await race.addInitScript(() => {
      window.parkQA.delay = 'public_park_geometry';
    });
    await race.goto(park + '?area=pavilhao-3', { waitUntil: 'domcontentloaded' });
    await race.getByRole('button', { name: 'Pavilhões', exact: true }).click();
    await race.locator('[data-directory-entry="pavilhao-13"]').click();
    await ready(race);
    assert.equal(new URL(race.url()).search, '?area=pavilhao-13');
    report.race = true;
    await race.evaluate(() => {
      window.parkQA.fail = 'public_park_geometry';
    });
    await race.getByRole('button', { name: 'Pavilhões', exact: true }).click();
    await race.locator('[data-directory-entry="pavilhao-5"]').click();
    await race.getByRole('button', { name: 'Ver lista', exact: true }).click();
    await race.locator('.public-map-list li button').first().waitFor();
    await race.getByRole('button', { name: 'Voltar ao parque' }).click();
    report.networkFallback = true;
    await race.close();

    // Leave the second plant while its geometry is still in flight. Neither
    // the first response nor the delayed second one may take over the exterior.
    const cancel = await ctx.newPage();
    await cancel.goto(park + '?area=exporural', { waitUntil: 'domcontentloaded' });
    await ready(cancel);
    const original = await settle(cancel);
    await cancel.evaluate(() => {
      window.originalCanvas = window.qaRoot().gl.domElement;
      window.parkQA.delay = 'public_park_geometry';
    });
    for (const n of [8, 12]) {
      await nav(cancel, 'Pavilhões');
      await cancel.locator('[data-directory-entry="pavilhao-' + n + '"]').click();
      await cancel.waitForFunction((n) => window.parkQA.requests.some(
        (r) => r.name === 'public_park_geometry' && String(r.body).includes('pavilhao-' + n)), n);
    }
    await cancel.getByRole('button', { name: 'Voltar ao parque' }).click();
    await ready(cancel);
    await cancel.waitForTimeout(1000);
    assert.equal(new URL(cancel.url()).search, '?area=exporural');
    assert(await cancel.evaluate(() => window.qaRoot().gl.domElement === window.originalCanvas));
    assert((await pose(cancel)).position.every((v, i) => Math.abs(v - original.position[i]) < 1e-4));
    report.cancelSecondPlan = true;
    await cancel.close();
    const unpublished = await ctx.newPage();
    await unpublished.addInitScript(() => { window.parkQA.withdrawn = 'all'; });
    await unpublished.goto(park + '?area=pavilhao-13&vista=lista');
    await unpublished.getByText('Publicação indisponível', { exact: true }).waitFor();
    assert.equal(await unpublished.locator('.public-map-details, .public-map-list, .park-scene canvas').count(), 0);
    assert(!(await calls(unpublished)).some(r => ['public_park_lot', 'public_park_geometry', 'public_park_inventory'].includes(r.name)));
    report.unpublished = true;
    assert.deepEqual(report.events, []);
    save();
  } finally {
    for (const c of contexts) await c.close();
    await browser.close();
    save();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
