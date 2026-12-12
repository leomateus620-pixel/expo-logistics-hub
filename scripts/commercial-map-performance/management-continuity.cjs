// Ordinary route and controls, local synthetic PostgREST. The Three inspector only
// reads renderer state and projects a visible module for a real canvas click.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { install } = require('../internal-ground/fixture.cjs');
const [port, source, output, mode = 'desktop'] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !output || !['desktop', 'touch', 'webkit', 'fallback', 'slow-import'].includes(mode)) throw Error(
  'Expected loopback port, fixture, output and mode');
const origin = 'http://127.0.0.1:' + port;
const tables = JSON.parse(fs.readFileSync(source));
const touch = mode === 'touch' || mode === 'webkit';
const report = {
  mode,
  origin,
  environment: 'Rota local integrada com inventário e sessão sintéticos. Gestos móveis em emulação.',
  cases: [],
  errors: []
};
const caseFilter = process.env.MAP_REVIEW_CASES && new RegExp(process.env.MAP_REVIEW_CASES);
const save = () => fs.writeFileSync(path.join(output, mode + '.json'), JSON.stringify(report, null, 2));
async function main() {
  fs.mkdirSync(output, { recursive: true });
  const browser = mode === 'webkit' ? await webkit.launch() : await chromium.launch({
    channel: 'chrome',
    headless: true
  });
  report.browser = browser.version();
  const context = await browser.newContext({
    viewport: touch ? { width: 390, height: 844 } : { width: mode === 'slow-import' ? 1024 : 1366, height: 768 },
    isMobile: touch,
    hasTouch: touch,
    deviceScaleFactor: touch ? 2 : 1,
    serviceWorkers: 'block'
  });
  const fixture = await install(context, tables, { network: mode !== 'fallback' });
  await context.addInitScript(mode => {
    if (mode === 'fallback') {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return type.startsWith('webgl') || type === 'experimental-webgl' ? null : getContext.call(this, type,
          ...args);
      };
    }
    const roots = [],
      observe = window.__THREE_DEVTOOLS__ = new EventTarget();
    observe.addEventListener('observe', e => {
      if (e.detail.isScene) roots.push(new WeakRef(e.detail));
    });
    window.reviewPark = () => roots.map(r => r.deref()?.__r3f?.root?.getState()).find(s => s?.controls && s.gl
      .domElement
      .isConnected);
    window.reviewState = () => {
      const s = window.reviewPark(),
        d = s.gl.domElement.dataset,
        batches = [];
      s.scene.traverse(obj => {
        if (obj.geometry?.getAttribute('externalLotStatus') && obj.isBatchedMesh) batches.push(obj
          .geometry.uuid);
      });
      const gl = s.gl.getContext(),
        ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        camera: s.camera.uuid,
        scene: s.scene.uuid,
        geometry: batches.sort(),
        position: s.camera.position.toArray(),
        target: s.controls.target.toArray(),
        buffer: [s.gl.domElement.width, s.gl.domElement.height],
        dpr: s.gl.getPixelRatio(),
        profile: JSON.parse(d.commercialMapQuality || '{}'),
        gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
        health: JSON.parse(d.commercialMapRenderHealth),
        resources: { geometries: s.gl.info.memory.geometries, textures: s.gl.info.memory.textures, programs: s.gl.info.programs?.length },
        frame: s.gl.info.render.frame
      };
    };
  }, mode);
  if (process.env.MAP_REVIEW_PROGRAMS === '1') await context.addInitScript(() => {
    // The throwaway QA context maps retired WebGL handles back to their actual
    // Three materials. Do not enable this observer in a timing series.
    const all = [];
    const disposal = new WeakMap();
    const describe = o => ({
      name: o.name,
      type: o.type,
      position: o.position.toArray(),
      geometry: o.geometry?.type,
      count: o.geometry?.getAttribute('position')?.count,
      instances: o.count,
      attributes: Object.keys(o.geometry?.attributes ?? {}),
      flags: Object.keys(o.userData),
      parent: o.parent?.name,
      grandparent: o.parent?.parent?.name
    });
    const hook = () => {
      const dev = window.__THREE_DEVTOOLS__;
      if (!dev) return setTimeout(hook, 0);
      dev.addEventListener('observe', ({ detail: renderer }) => {
        if (!renderer.isWebGLRenderer) return;
        const compile = renderer.compile;
        renderer.compile = function(objects, ...args) {
          const materials = compile.call(renderer, objects, ...args);
          if (all.length || materials.size < 100) return materials;
          const owners = new Map();
          objects.traverse(o => {
            for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
              if (!m) continue;
              if (!owners.has(m)) owners.set(m, []);
              owners.get(m).push(describe(o));
            }
          });
          for (const m of materials) {
            m.addEventListener('dispose', () => disposal.set(m, { at: performance.now(),
              stack: new Error().stack?.split('\n').slice(2, 9) }));
            const props = renderer.properties.get(m);
            for (const program of props.programs?.values() || []) {
              all.push({
                program,
                material: m,
                mat: {
                  name: m.name,
                  type: m.type,
                  color: m.color?.getHexString(),
                  defines: Object.keys(m.defines || {}),
                  key: m.customProgramCacheKey().slice(0, 180),
                  map: m.map?.name || (m.map ? m.map.type : ''),
                  owners: owners.get(m)?.slice(0, 5)
                }
              });
            }
          }
          return materials;
        };
      });
    };
    hook();
    window.reviewWarmedMarkers = () => [...new Set(all.flatMap(e => e.mat.owners || [])
      .filter(o => o.name.startsWith('pavilion-progress-')).map(o => o.name))].sort();
    window.reviewRetired = () => all.filter(e => 'program' in e.program && !e.program.program)
      .map(e => ({ id: e.program.id, shader: e.program.name, disposal: disposal.get(e.material), ...e.mat }));
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(60000);
  page.on('pageerror', e => report.errors.push(e.message));
  const action = async (name, run) => {
    if (caseFilter && !caseFilter.test(name)) return;
    const start = Date.now();
    try {
      report.cases.push({
        name,
        ok: true,
        ...(await run()),
        elapsedMs: Date.now() - start
      });
    } catch (e) {
      report.cases.push({ name, ok: false, reason: e.message.slice(0, 560), elapsedMs: Date.now() - start,
        ui: await page.evaluate(() => {
          const current = window.reviewPark?.(), ref = window.reviewExterior;
          return { card: document.querySelector('.commercial-map-details-panel h2')?.textContent,
            module: document.querySelector('[data-commercial-pavilion-module]')?.getAttribute('aria-label'),
            dock: document.querySelector('[data-commercial-map-dock-toggle]')?.getAttribute('aria-label'),
            results: [...document.querySelectorAll('.commercial-map-result-list [role=option]')].slice(0, 3).map(o => o.getAttribute('aria-label')?.slice(0, 82)),
            pose: current && ref && { position: current.camera.position.distanceTo(ref.position), target: current.controls.target.distanceTo(ref.target) },
            transitions: window.reviewPoses, page: location.pathname };
        }).catch(() => null),
      });
      await page.screenshot({
        path: path.join(output, mode + '-' + name + '.jpg'),
        quality: 82,
        timeout: 4000
      }).catch(() => {});
    }
    save();
  };
  const click = locator => touch ? locator.tap() : locator.click();
  const state = () => page.evaluate(() => window.reviewState());
  const settleCamera = async () => {
    await page.evaluate(() => { delete window.reviewLastCamera; });
    await page.waitForFunction(() => {
        const root = window.reviewPark(),
          p = root.camera.position;
        const transition = JSON.parse(root.gl.domElement.dataset.commercialMapCameraTransition || '{}');
        if (transition.status === 'running') { delete window.reviewLastCamera; return false; }
        const last = window.reviewLastCamera;
        if (!last || last.p.distanceToSquared(p) > 1e-8) {
          window.reviewLastCamera = { p: p.clone(), at: performance.now() };
          return false;
        }
        return performance.now() - last.at > 450;
      }, null, { timeout: 10000 });
  };
  const finish = async () => {
    if (await page.locator('[data-map-interior-back]:visible').count()) await click(page.locator(
      '[data-map-interior-back]:visible').first());
    const close = page.getByRole('button', { name: 'Fechar painel', exact: true }).last();
    if (await close.isVisible()) await click(close);
  };
  const search = async (query, matching) => {
    const input = page.locator('[data-commercial-map-search]:visible').first();
    if (!await input.isVisible()) await click(page.locator('[data-commercial-map-shell-search-trigger]:visible')
      .first());
    await input.fill(query);
    await input.press('Enter');
    await page.waitForTimeout(250);
    const options = page.getByRole('listbox').getByRole('option', { name: new RegExp(', ' + query + '\\.', 'i') });
    await click(options.filter({ hasText: matching }).first());
    await page.locator('.commercial-map-details-panel:visible').waitFor();
  };
  const measureDock = async () => {
      const toggle = page.locator('[data-commercial-map-dock-toggle]:visible').first();
      const capture = () => page.evaluate(() => {
        const box = node => {
          const r = node.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        };
        const canvas = box(window.reviewPark().gl.domElement), dock = box(document.querySelector('.commercial-map-dock'));
        const overlap = Math.max(0, Math.min(canvas.x + canvas.width, dock.x + dock.width) - Math.max(canvas.x, dock.x))
          * Math.max(0, Math.min(canvas.y + canvas.height, dock.y + dock.height) - Math.max(canvas.y, dock.y));
        return { viewport: [innerWidth, innerHeight], canvas, dock, sceneOutsideDockPx2: Math.round(canvas.width * canvas.height - overlap) };
      });
      const original = await toggle.getAttribute('aria-expanded') === 'true';
      if (original) { await click(toggle); await page.waitForTimeout(350); }
      const collapsed = await capture();
      await click(toggle);
      await page.waitForTimeout(350);
      const expanded = await capture();
      if (!original) {
        const collapse = page.getByRole('button', { name: 'Recolher painel do mapa', exact: true });
        await click(await collapse.count() ? collapse.first() : toggle);
        await page.waitForTimeout(350);
      }
      return { collapsed, expanded };
    };
  let resumeRenderer;
  let heldModules = 0;
  if (mode === 'slow-import') {
    const permit = new Promise(resolve => { resumeRenderer = resolve; });
    await page.route('**/assets/CommercialMapCanvas-*.js', async route => {
      heldModules++;
      await permit;
      await route.continue().catch(() => {});
    });
  }
  try {
    await page.goto(origin + '/mapa-comercial', { waitUntil: 'domcontentloaded' });
    if (mode === 'slow-import') {
      await action('lista-enquanto-renderer-pendente', async () => {
        const openList = page.getByRole('button', { name: 'Abrir lista' });
        await openList.waitFor({ timeout: 45000 });
        assert.ok(fixture.mocked.some(call => call.path.endsWith('/commercial_lots')));
        assert.equal(await page.locator('canvas[data-commercial-map-ready=true]').count(), 0);
        await openList.click();
        const list = page.locator('.commercial-map-list-view');
        await list.getByRole('textbox', { name: 'Buscar entidades do parque' }).fill('Q-D-01');
        const row = list.locator('tbody tr').filter({ hasText: 'Q-D-01' }).first();
        await row.waitFor();
        assert.ok(heldModules > 0, 'Canvas import must still be pending while inspecting inventory');
        const rowText = await row.innerText();
        await row.getByRole('button', { name: 'Ver no mapa' }).click();
        resumeRenderer();
        await page.waitForFunction(() => document.querySelector('canvas[data-commercial-map-ready=true]')
          && !document.querySelector('[data-map-boot]'), null, { timeout: 90000 });
        const detail = await page.locator('.commercial-map-details-panel h2').first().innerText();
        assert.match(detail, /Lote 0?1.*Quadra D/i);
        return { authorizedBeforeScene: true, heldModules, row: rowText.includes('Q-D-01') ? 'Q-D-01' : null,
          detail, health: (await state()).health };
      });
      await finish();
      await action('area-util', measureDock);
      return;
    }
    if (mode === 'fallback') {
      await action('lista-sem-webgl', async () => {
        await page.getByText('Modo 2D acessível ativado').waitFor({ timeout: 45000 });
        const list = page.locator('.commercial-map-list-view'),
          searchBox = list.getByRole('textbox', { name: 'Buscar entidades do parque' });
        await searchBox.fill('Q-D-01');
        const row = list.locator('tbody tr').filter({ hasText: 'Q-D-01' }).first();
        await row.waitFor();
        const button = row.getByRole('button').first();
        await button.click();
        const panel = page.locator('.commercial-map-details-panel:visible');
        const heading = panel.locator('h2').filter({ hasText: /Lote 0?1.*Quadra D/i });
        await heading.waitFor();
        return {
          detail: await heading.innerText(),
          webglCanvases: await page.locator('.commercial-map-canvas canvas').count()
        };
      });
      await action('gestao-anonima', async () => {
        const guest = await browser.newContext({ serviceWorkers: 'block' });
        try {
          const resources = [];
          await guest.route('https://**', route => {
            resources.push(new URL(route.request().url()).pathname);
            return route.abort();
          });
          const tab = await guest.newPage();
          await tab.goto(origin + '/mapa-comercial');
          await tab.waitForURL(url => url.pathname.startsWith('/login'), { timeout: 10000 });
          assert.equal(await tab.locator('canvas').count(), 0);
          assert.equal(resources.some(name => /commercial_lots|map_entit|map_projects/.test(name)), false);
          return { redirect: new URL(tab.url()).pathname, inventoryRequests: 0 };
        } finally { await guest.close(); }
      });
      const pattern = '**/rest/v1/map_projects?**';
      await action('inventario-503', async () => {
        let attempts = 0;
        await page.route(pattern, route => {
          if (++attempts === 1) return route.fulfill({
            status: 503,
            json: { code: '503', message: 'Temporary QA outage' }
          });
          return route.fallback();
        });
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.locator('.commercial-map-list-view').waitFor({ timeout: 35000 });
        assert.ok(attempts >= 2);
        await page.unroute(pattern);
        return { attempts };
      });
      await action('inventario-403', async () => {
        let attempts = 0;
        await page.route(pattern, route => {
          attempts++;
          return route.fulfill({
            status: 403,
            json: { code: '42501', message: 'permission denied' }
          });
        });
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByRole('button', { name: 'Tentar novamente' }).waitFor({ timeout: 15000 });
        assert.equal(attempts, 1);
        assert.equal(await page.locator('.commercial-map-list-view').count(), 0);
        return { attempts, inventoryVisible: false };
      });
      return;
    }
    await page.waitForFunction(() =>
      (window.reviewPark() && document.querySelector('canvas[data-commercial-map-ready=true]') && !document.querySelector('[data-map-boot]'))
      || document.querySelector('.commercial-map-list-view'), null, { timeout: mode === 'webkit' ? 45000 : 90000 });
    if (await page.locator('.commercial-map-list-view').count()) {
      await action('lista-automatica-do-navegador', async () => {
        const list = page.locator('.commercial-map-list-view');
        await list.getByRole('textbox', { name: 'Buscar entidades do parque' }).fill('Q-D-01');
        await click(list.locator('tbody tr').filter({ hasText: 'Q-D-01' }).first().getByRole('button').first());
        const heading = await page.locator('.commercial-map-details-panel h2').first().innerText();
        assert.match(heading, /Quadra D/);
        return { heading, path: 'Lista automática', webglCanvases: await page.locator('.commercial-map-canvas canvas').count() };
      });
      return;
    }
    report.initial = await state();
    if (process.env.MAP_REVIEW_TOUR === '1') {
      // This track exercises only product interactions. No pose setter or QA camera limits.
      await page.screencast.start({ path: path.join(output, 'consulta.webm'), size: { width: 960, height: 540 } });
      await action('percurso', async () => {
        const visits = [];
        for (const [code, text, dx, dy, wheel] of [
          ['RUA-BRASILIA', /Brasília/i, 65, -55, -320],
          ['B6', /Pavilhão 3\b/i, -95, -110, -500],
          ['CALCADA-ARVOREDO', /Arvoredo/i, 120, -90, -350],
          ['RUA-LESTE-EXPORURAL', /Exporural/i, 185, -75, -270],
          ['D1', /Gastron/i, -65, -60, -150],
          ['Q-D-01', /Lote 0?1|Q-D-01/i, 0, 0, 0],
        ]) {
          await finish();
          await search(code, text);
          await settleCamera();
          const title = await page.locator('.commercial-map-details-panel:visible h2').first().innerText();
          if (dx) {
            await finish();
            await page.mouse.move(694, 450);
            await page.mouse.wheel(0, wheel);
            await page.waitForTimeout(350);
            const before = await state();
            await page.mouse.down();
            await page.mouse.move(694 + dx, 450 + dy, { steps: 36 });
            await page.mouse.up();
            await settleCamera();
            assert.notDeepEqual((await state()).position, before.position);
          }
          const { position, target } = await state();
          visits.push({ code, title, position, target });
        }
        return { visits };
      });
      await page.screencast.stop();
    }
    if (process.env.MAP_REVIEW_PROGRAMS === '1') {
      report.retired = await page.evaluate(() => window.reviewRetired());
      await action('programas-dos-emblemas', async () => {
        const warmed = await page.evaluate(() => window.reviewWarmedMarkers());
        assert.deepEqual(warmed, ['pavilion-progress-beam', 'pavilion-progress-body', 'pavilion-progress-face']);
        const retired = report.retired.flatMap(program => program.owners || [])
          .filter(owner => warmed.includes(owner.name));
        assert.deepEqual(retired.map(owner => owner.name), []);
        const markers = () => page.evaluate(() => {
          const group = window.reviewPark().scene.getObjectByName('pavilion-sales-progress-markers');
          if (!group) throw Error('Progress marker group missing');
          return { visible: group.visible, materials: group.children.map(mesh => mesh.material.uuid) };
        });
        const before = await markers();
        if (before.visible) await page.getByRole('button', { name: /(?:Rever )?Amanhecer/i }).first().click();
        await page.waitForFunction(() => window.reviewPark().scene.getObjectByName('pavilion-sales-progress-markers')?.visible === false);
        await page.waitForFunction(() => window.reviewPark().scene.getObjectByName('pavilion-sales-progress-markers')?.visible === true,
          null, { timeout: 40000 });
        const after = await markers();
        assert.deepEqual(after.materials, before.materials);
        return { submitted: warmed, retired: [], visibility: [false, true], retainedAfterSunrise: after.materials.length };
      });
    }
    await action('area-util', measureDock);
    if (touch) {
      await action('gesto-e-rotacao', async () => {
        const canvas = page.locator('.commercial-map-canvas canvas'),
          b = await canvas.boundingBox();
        const before = await state();
        const x = Math.round(b.x + b.width * .56),
          y = Math.round(b.y + b.height * .62);
        if (mode === 'touch') {
          const cdp = await context.newCDPSession(page);
          const points = (d, dx = 0) => [{ x: x - d + dx, y: y - d * .15, id: 1 }, { x: x + d + dx, y: y + d *
              .15, id: 2 }];
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(32) });
          for (const d of [39, 48, 61]) await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: points(d)
          });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await page.waitForFunction(p => window.reviewState().position.some((n, i) => Math.abs(n - p[i]) >
              .01), before
            .position);
          await cdp.detach();
        } else await page.touchscreen.tap(x, y);
        const after = await state();
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(400);
        const rotated = await state();
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(400);
        assert.equal(rotated.scene, before.scene);
        return {
          input: mode === 'touch' ? 'CDP two real touch contacts' : 'Playwright touchscreen tap',
          before,
          after,
          rotated
        };
      });
    }
    await action('atualizar-lote', async () => {
      await search('Q-D-01', /Lote 0?1|Q-D-01/i);
      const card = page.locator('.commercial-map-details-panel:visible'),
        pill = card.locator('.commercial-map-status-pill');
      if (touch && await card.getAttribute('data-sheet-state') !== 'expanded') {
        await click(card.getByRole('button', { name: 'Expandir detalhes do lote', exact: true }));
        await page.locator('.commercial-map-details-panel[data-sheet-state="expanded"]').waitFor();
      }
      const price = card.getByText(/1\.000,00/).first();
      await price.waitFor();
      const initialPrice = await price.innerText();
      const initial = await pill.innerText();
      await settleCamera();
      const phaseCount = () => page.evaluate(() => {
        let vertices = 0;
        window.reviewPark().scene.traverse(obj => {
          const attr = obj.geometry?.getAttribute('externalLotStatus');
          if (!obj.isBatchedMesh || !attr) return;
          for (let i = 0; i < attr.count; i++)
            if (attr.getX(i) === 1) vertices++;
        });
        return vertices;
      });
      const before = await state(),
        openVertices = await phaseCount(),
        calls = fixture.mocked.length;
      assert.match(initial, /Disponível/i);
      const id = tables.map_entities.find(e => e.public_identifier === 'Q-D-01').id;
      tables.commercial_lots.find(l => l.entity_id === id).status = 'SALE_OPEN';
      tables.commercial_map_revision = 'render-review-fixture-2';
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await pill.filter({ hasText: /Venda em aberto/i }).waitFor({ timeout: 15000 });
      const after = await state(),
        reads = fixture.mocked.slice(calls).map(r => r.path.split('/').pop());
      assert.ok(reads.includes('commercial_map_revision') && reads.includes('commercial_lots'));
      const updatedVertices = await phaseCount();
      assert.ok(updatedVertices > openVertices);
      const cameraDelta = Math.hypot(...after.position.map((v, i) => v - before.position[i]));
      assert.ok(cameraDelta < .03, 'unexpected camera movement during stock refresh: ' + cameraDelta);
      assert.ok(before.geometry.length > 0);
      assert.deepEqual(after.geometry, before.geometry);
      assert.equal(after.scene, before.scene);
      assert.equal(after.camera, before.camera);
      await finish();
      await search('Q-D-02', /Q-D-02|Lote 0?2/i);
      const neighbor = await card.locator('h2').innerText();
      await finish();
      return {
        initial,
        initialPrice,
        status: 'Venda em aberto',
        neighbor,
        cameraDelta,
        additionalOpenSaleVertices: updatedVertices - openVertices,
        retainedLotBatches: before.geometry.length,
        sameSceneCamera: true,
        inventoryReads: reads.filter(x => x === 'commercial_lots').length
      };
    });
    if (!touch) await action('segmento', async () => {
      await finish();
      const expand = page.getByRole('button', { name: 'Expandir painel do mapa' });
      if (await expand.isVisible()) await expand.click();
      const segment = page.getByRole('button', { name: /Exporural.*lotes/i }).first();
      await segment.click();
      await page.getByRole('button', { name: 'Limpar segmento' }).click();
      return {
        sameScene: (await state()).scene === report.initial.scene
      };
    });
    const codes = touch ? ['B8'] : ['B10', 'B5', 'B3', 'B10', 'B3', 'B5', 'B8', 'B1', 'B2', 'B4', 'B6'];
    for (const [iteration, code] of codes.entries()) {
      const caseName = 'pavilhao-' + code + '-' + (iteration + 1);
      const record = process.env.MAP_REVIEW_VIDEO === '1' && !touch && code === 'B5' && iteration === 1 && (!
        caseFilter || caseFilter.test(caseName));
      if (record) await page.screencast.start({ path: path.join(output, 'pavilhao-13.webm'), size: { width: 960,
          height: 540 } });
      await action(caseName, async () => {
        await finish();
        const entity = tables.map_entities.find(e => e.public_identifier === code),
          number = entity.name.match(/Pavilhão (\d+)/i)?.[1];
        const pattern = number ? new RegExp('Pavilhão ' + number + '\\b', 'i') : new RegExp(code, 'i');
        await search(code, pattern);
        await settleCamera();
        const trigger = page.locator('[data-commercial-map-interior-trigger]:visible').first();
        await trigger.evaluate(button => button.addEventListener('click', () => {
          const { camera, controls, gl } = window.reviewPark();
          window.reviewExterior = { position: camera.position.clone(), target: controls.target.clone() };
          const save = () => ({ at: Math.round(performance.now()), position: camera.position.toArray(), target: controls.target.toArray(),
            viewport: [gl.domElement.offsetWidth, gl.domElement.offsetHeight], transition: JSON.parse(gl.domElement.dataset.commercialMapCameraTransition || '{}') });
          window.reviewPoses = [save()];
          window.reviewWatcher?.disconnect();
          window.reviewWatcher = new MutationObserver(() => window.reviewPoses.push(save()));
          window.reviewWatcher.observe(gl.domElement, { attributes: true, attributeFilter: ['data-commercial-map-camera-transition'] });
        }, { capture: true, once: true }));
        const start = await page.evaluate(() => performance.now());
        await click(trigger);
        await page.locator('[data-map-interior-back]:visible').waitFor();
        const interiorAt = await page.evaluate(() => performance.now());
        await page.waitForTimeout(950);
        const points = await page.evaluate(() => {
          const s = window.reviewPark(),
            r = s.gl.domElement.getBoundingClientRect(),
            p = s.camera.position.clone(),
            mat = s.camera.matrix.clone(),
            hits = [];
          s.scene.traverseVisible(obj => {
            if (!obj.isInstancedMesh || !obj.__r3f?.handlers?.onClick || obj.count < 2) return;
            for (let i = 0; i < obj.count; i++) {
              obj.getMatrixAt(i, mat);
              p.setFromMatrixPosition(mat).applyMatrix4(obj.matrixWorld).project(s.camera);
              if (Math.abs(p.x) > .8 || Math.abs(p.y) > .8 || p.z < -1 || p.z > 1) continue;
              const x = r.left + (1 + p.x) * r.width / 2,
                y = r.top + (1 - p.y) * r.height / 2;
              if (document.elementFromPoint(x, y) === s.gl.domElement) hits.push({
                x,
                y,
                rank: p.x * p.x + p.y * p.y
              });
            }
          });
          return hits.sort((a, b) => a.rank - b.rank).slice(0, 5);
        });
        if (!points.length) throw Error('No touchable module projected into the visible canvas');
        const close = page.getByRole('button', { name: 'Fechar detalhes do módulo', exact: true });
        for (const { x, y } of points) {
          if (touch) await page.touchscreen.tap(x, y);
          else await page.mouse.click(x, y);
          if (await close.waitFor({ timeout: 900 }).then(() => true, () => false)) break;
        }
        const module = await close.locator('xpath=ancestor::*[@aria-label][1]').getAttribute('aria-label');
        await click(close);
        assert.ok(await page.locator('[data-map-interior-back]:visible').count());
        const exitAt = await page.evaluate(() => performance.now());
        await click(page.locator('[data-map-interior-back]:visible').first());
        await page.waitForFunction(() => {
          const { camera, controls } = window.reviewPark();
          const completed = window.reviewPoses.some(e => e.transition.source === 'interior-return' && e.transition.status === 'completed');
          return completed && camera.position.distanceTo(window.reviewExterior.position) < .05 &&
            controls.target.distanceTo(window.reviewExterior.target) < .05;
        }, null, { timeout: 8000 });
        const returnDelta = await page.evaluate(() => {
          const { camera, controls } = window.reviewPark();
          return {
            position: camera.position.distanceTo(window.reviewExterior.position),
            target: controls.target.distanceTo(window.reviewExterior.target)
          };
        });
        await page.evaluate(() => window.reviewWatcher?.disconnect());
        const after = await state();
        assert.equal(after.scene, report.initial.scene);
        assert.equal(after.camera, report.initial.camera);
        return {
          entity: entity.name,
          module,
          interiorControlVisibleMs: Math.round(interiorAt - start),
          returnMs: Math.round(await page.evaluate(() => performance.now()) - exitAt),
          returnDelta,
          resourcesAfterReturn: after.resources,
          sameCamera: true
        };
      });
      if (record) await page.screencast.stop();
    }
    if (!touch) await action('perda-de-contexto', async () => {
      await finish();
      const before = await state();
      await page.evaluate(() => {
        const canvas = window.reviewPark().gl.domElement,
          ext = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
        if (!ext) throw Error('WEBGL_lose_context unavailable');
        window.reviewLossEvents = [];
        canvas.addEventListener('webglcontextlost', () => {
          window.reviewLossEvents.push('lost');
          setTimeout(() => ext.restoreContext(), 400);
        }, { once: true });
        canvas.addEventListener('webglcontextrestored', () => window.reviewLossEvents.push('restored'), {
          once: true
        });
        ext.loseContext();
      });
      await page.waitForFunction(() => window.reviewLossEvents.includes('restored') && window.reviewPark().gl
        .domElement
        .dataset.commercialMapReady === 'true' && JSON.parse(window.reviewPark().gl.domElement.dataset
          .commercialMapRenderHealth).status === 'ready', null, { timeout: 60000 });
      const after = await state();
      assert.equal(after.health.contextLosses, before.health.contextLosses + 1);
      assert.equal(after.scene, before.scene);
      return {
        events: await page.evaluate(() => window.reviewLossEvents),
        before,
        after
      };
    });
  } finally {
    resumeRenderer?.();
    report.mutations = fixture.mutations.length;
    save();
    await browser.close();
    fixture.close();
  }
}
main().then(() => {
  if (report.errors.length || report.cases.some(c => !c.ok)) process.exitCode = 1;
}).catch(error => {
  report.failure = error.message;
  fs.mkdirSync(output, { recursive: true });
  save();
  console.error(error);
  process.exitCode = 1;
});