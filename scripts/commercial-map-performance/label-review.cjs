// Opt-in read-only UI probe on the normal loopback fixtures. No screenshot, trace or backend writes.
const fs = require('node:fs');
const {
  launch,
  context: publicContext
} = require('../public-park/browser-common.cjs');
const {
  install
} = require('../internal-ground/fixture.cjs');
const {
  views
} = require('./park-appearance.cjs');
const [managementPort, publicPort, inventory, output] = process.argv.slice(2);
if (![managementPort, publicPort].every(v => /^\d+$/.test(v)) || !output) throw Error('Supply both fixture ports, inventory and output');

function snapshot() {
  const {
    camera,
    scene,
    gl
  } = window.qaRoot();
  const rect = gl.domElement.getBoundingClientRect(),
    width = rect.width,
    height = rect.height;
  const mesh = scene.getObjectByName('territorial-world-labels');
  const point = camera.position.clone();
  const ids = [],
    counts = {},
    contextual = [];
  const include = (type, id) => {
    ids.push(type + '/' + id);
    counts[type] = (counts[type] || 0) + 1;
  };
  const inside = r => r.right > rect.left && r.left < rect.right && r.bottom > rect.top && r.top < rect.bottom;
  const smooth = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  let anchorChecksum = 0;
  if (mesh) {
    const {
      labelSuppressed,
      labelDensity
    } = mesh.geometry.attributes;
    mesh.userData.labels.forEach((label, i) => {
      const [x, z] = label.anchor;
      anchorChecksum += x * (i + 1) + z * (i + 2);
      point.set(x, label.elevation, z).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const span = Math.abs(camera.projectionMatrix.elements[0] * labelDensity.getX(i * 4) / Math.max(.01, -point.z)) * width * .5;
      const alpha = label.kind === 'road' ? 1 : label.kind === 'block' ? smooth(40, 50, span) : 1 - smooth(30, 40, span);
      if (point.z >= 0 || alpha < .06 || labelSuppressed?.getX(i * 4)) return;
      point.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1) include(label.kind, label.id);
    });
  }
  const numbers = JSON.parse(gl.domElement.dataset.commercialMapLotNumbers || '[]');
  numbers.forEach(n => include('lotNumber', n.id));
  for (const node of document.querySelectorAll('.park-pin,.park-zone,.commercial-map-label[data-map-entity-id],.park-lot-preview[data-map-entity-id]')) {
    const r = node.getBoundingClientRect(),
      style = getComputedStyle(node);
    if (!r.width || !r.height || !inside(r) || style.visibility === 'hidden' || Number(style.opacity) < .06) continue;
    if (node.classList.contains('park-pin') || node.classList.contains('park-zone')) {
      if (!['caption', 'card', 'chip', 'marker'].includes(node.dataset.fit)) continue;
      include(node.classList.contains('park-pin') ? 'pavilion' : 'sector', node.dataset.parkEntrance || node.dataset.sector);
    } else {
      include('context', node.dataset.mapEntityId);
      contextual.push({
        text: node.textContent.trim().slice(0, 70),
        mode: node.dataset.mapLabelMode
      });
    }
  }
  const intersections = numbers.reduce((sum, a, i) => sum + numbers.slice(i + 1).filter(b =>
    a.rect[0] < b.rect[2] && b.rect[0] < a.rect[2] && a.rect[1] < b.rect[3] && b.rect[1] < a.rect[3]).length, 0);
  return {
    ids: ids.sort(),
    counts,
    contextual,
    lotPlateOverlaps: intersections,
    anchorChecksum,
    worldMesh: mesh?.uuid,
    css: [width, height],
    actualTier: JSON.parse(gl.domElement.dataset.commercialMapExecution).tier,
    position: camera.position.toArray()
  };
}

async function pose(page, target, position) {
  await page.evaluate(({
    target,
    position
  }) => {
    const {
      controls,
      camera,
      invalidate
    } = window.qaRoot();
    controls.reset();
    controls.target.fromArray(target);
    camera.position.fromArray(position);
    camera.zoom = 1;
    camera.fov = 38;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    controls.update();
    invalidate();
  }, {
    target,
    position
  });
  await page.waitForTimeout(320);
}

async function geometry(page) {
  return page.evaluate(() => {
    const box = node => {
      const {
        x,
        y,
        width,
        height
      } = node.getBoundingClientRect();
      return {
        x,
        y,
        width,
        height
      };
    };
    const canvas = box(window.qaRoot().gl.domElement),
      overlays = [];
    const x = Math.max(0, canvas.x),
      y = Math.max(0, canvas.y);
    const c = {
      x,
      y,
      width: Math.max(0, Math.min(innerWidth, canvas.x + canvas.width) - x),
      height: Math.max(0, Math.min(innerHeight, canvas.y + canvas.height) - y)
    };
    for (const el of document.querySelectorAll('.commercial-map-dock,.park-directory,.park-legend,.park-back,.public-map-details')) {
      if (el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden') overlays.push({
        type: el.className,
        ...box(el)
      });
    }
    // Rectangle union within the canvas, including the case where panels overlap.
    const cuts = [...new Set([0, c.width, ...overlays.flatMap(o => [o.x - c.x, o.x + o.width - c.x].map(x => Math.min(c.width, Math.max(0, x))))])].sort((a, b) => a - b);
    let occupied = 0;
    for (let i = 1; i < cuts.length; i++) {
      const mx = c.x + (cuts[i] + cuts[i - 1]) / 2;
      const ranges = overlays.filter(o => o.x < mx && mx < o.x + o.width).map(o => [Math.max(0, o.y - c.y), Math.min(c.height, o.y + o.height - c.y)])
        .filter(([a, b]) => a < b).sort((a, b) => a[0] - b[0]);
      let last = 0;
      for (const [a, b] of ranges) {
        occupied += (cuts[i] - cuts[i - 1]) * Math.max(0, b - Math.max(a, last));
        last = Math.max(last, b);
      }
    }
    return {
      viewport: [innerWidth, innerHeight],
      canvas,
      visibleCanvas: c,
      panels: overlays,
      freePx2: Math.round(c.width * c.height - occupied)
    };
  });
}
async function inspectSanitarySelection(page, reference) {
  await page.waitForFunction(() => window.qaRoot?.() && document.querySelector('canvas[data-commercial-map-hydration=complete]'), null, {
    timeout: 90000
  });
  const collapse = page.getByRole('button', {
    name: 'Recolher painel do mapa',
    exact: true
  }).first();
  if (await collapse.isVisible()) await collapse.click();
  const view = views.find(v => v.name === '04-superior');
  await pose(page, view.target, view.position);
  await page.mouse.move(1, 1);
  await page.waitForTimeout(800);
  const point = await page.evaluate(({
    x,
    z,
    y
  }) => {
    const {
      camera,
      gl
    } = window.qaRoot(), p = camera.position.clone().set(x, y + .64, z).project(camera), r = gl.domElement.getBoundingClientRect();
    return [r.x + (1 + p.x) * r.width / 2, r.y + (1 - p.y) * r.height / 2];
  }, reference);
  const state = async () => page.evaluate(() => {
    const root = window.qaRoot(),
      r = root.gl.domElement.getBoundingClientRect();
    const labels = [...document.querySelectorAll('[data-map-label-mode]')].filter(n => n.getBoundingClientRect().width > 0);
    return {
      position: root.camera.position.toArray(),
      target: root.controls.target.toArray(),
      canvas: [r.x, r.y, r.width, r.height],
      labels: labels.map(n => ({
        mode: n.dataset.mapLabelMode,
        text: n.textContent.trim().slice(0, 80)
      })),
      card: document.querySelector('.commercial-map-details-panel h2')?.textContent
    };
  });
  const report = {
    before: await state(),
    point
  };
  await page.mouse.move(...point);
  await page.waitForTimeout(300);
  report.hover = await state();
  await page.mouse.click(...point);
  await page.waitForTimeout(600);
  report.click = await state();
  if (!report.click.labels.some(l => /cozinha da soja/i.test(l.text))) {
    const input = page.locator('[data-commercial-map-search]:visible').first();
    if (!await input.isVisible()) await page.locator('[data-commercial-map-shell-search-trigger]:visible').first().click();
    await input.fill('E-07');
    await input.press('Enter');
    await page.waitForTimeout(300);
    const matches = page.getByRole('listbox').getByRole('option').filter({
      hasText: /sanitários.*cozinha da soja/i
    });
    report.searchMatches = await matches.count();
    if (report.searchMatches) {
      await matches.first().click();
      await page.waitForTimeout(800);
    }
  }
  await pose(page, view.target, view.position);
  await page.mouse.move(1, 1);
  await page.waitForTimeout(400);
  report.focus = await state();
  report.matched = report.focus.labels.some(l => l.mode === 'focus' && /cozinha da soja/i.test(l.text));
  return report;
}

async function inspect(page, isPublic, reference) {
  await page.waitForFunction(() => window.qaRoot?.() && document.querySelector('canvas[data-commercial-map-hydration=complete]'), null, {
    timeout: 90000
  });
  await page.evaluate(() => window.qaRoot().gl.domElement.dispatchEvent(new CustomEvent('commercial-map-quality-test', {
    detail: {
      tier: 'HIGH'
    }
  })));
  if (!isPublic) {
    const close = page.getByRole('button', {
      name: 'Recolher painel do mapa',
      exact: true
    }).first();
    if (await close.isVisible()) await close.click();
  }
  await page.mouse.move(1, 1);
  const initial = await geometry(page),
    rows = [];
  const short = r => {
    const {
      ids,
      worldMesh,
      anchorChecksum,
      ...summary
    } = r;
    return summary;
  };
  for (const v of views.filter(v => ['01-geral', '03-horizonte', '05-pavilhoes'].includes(v.name))) {
    await pose(page, v.target, v.position);
    const s = await page.evaluate(snapshot);
    rows.push({
      name: v.name,
      ...short(s)
    });
  }
  const v = views.find(v => v.name === '05-pavilhoes'),
    frames = [];
  for (const a of [0, .02, .04, .06, .04, .02, 0]) {
    const [dx, dy, dz] = v.position.map((k, i) => k - v.target[i]);
    await pose(page, v.target, [v.target[0] + dx * Math.cos(a) + dz * Math.sin(a), v.target[1] + dy, v.target[2] + dz * Math.cos(a) - dx * Math.sin(a)]);
    frames.push(await page.evaluate(snapshot));
  }
  const stayed = frames.every(f => f.worldMesh === frames[0].worldMesh && f.anchorChecksum === frames[0].anchorChecksum);
  const symmetricDifference = (a, b) => a.filter(x => !b.includes(x)).length + b.filter(x => !a.includes(x)).length;
  const motion = {
    radians: [0, .02, .04, .06, .04, .02, 0],
    anchoredAtlas: stayed,
    originalPoseRestored: frames[0].position.every((v, i) => Math.abs(v - frames.at(-1).position[i]) < .0001),
    endpointDifferences: symmetricDifference(frames[0].ids, frames.at(-1).ids),
    frames: frames.map((f, i) => ({
      counts: f.counts,
      changedIds: i ? symmetricDifference(f.ids, frames[i - 1].ids) : 0,
      lotPlateOverlaps: f.lotPlateOverlaps
    }))
  };
  await page.addScriptTag({
    content: 'window.__labelSnapshot = ' + snapshot.toString()
  });
  const box = await page.locator(isPublic ? '.park-scene canvas' : '.commercial-map-canvas canvas').boundingBox();
  const x = box.x + box.width * .77,
    y = box.y + box.height * .67;
  await page.mouse.move(x, y);
  await page.evaluate(() => {
    window.__labelFrames = [];

    function sample() {
      window.__labelFrames.push(window.__labelSnapshot());
      if (window.__labelFrames.length < 32) requestAnimationFrame(sample);
    }
    window.qaRoot().gl.domElement.addEventListener('pointerdown', () => requestAnimationFrame(sample), {
      once: true
    });
  });
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 8, {
    steps: 10
  });
  await page.mouse.up();
  await page.waitForFunction(() => window.__labelFrames?.length === 32);
  motion.drag = await page.evaluate(() => {
    const list = window.__labelFrames,
      first = list[0],
      last = list.at(-1),
      changes = [],
      flips = {};
    for (let i = 1; i < list.length; i++) {
      const a = new Set(list[i - 1].ids),
        b = new Set(list[i].ids);
      const toggled = [...[...a].filter(id => !b.has(id)), ...[...b].filter(id => !a.has(id))];
      changes.push(toggled.length);
      for (const id of toggled) flips[id] = (flips[id] || 0) + 1;
    }
    return {
      frames: list.length,
      first: first.counts,
      last: last.counts,
      distanceMoved: Math.hypot(...last.position.map((v, i) => v - first.position[i])),
      projectedCountRange: [Math.min(...list.map(x => x.ids.length)), Math.max(...list.map(x => x.ids.length))],
      anchoredAtlas: list.every(r => r.worldMesh === first.worldMesh && r.anchorChecksum === first.anchorChecksum),
      maxChangesInOneSample: Math.max(...changes),
      idsWithMultipleTransitions: Object.values(flips).filter(n => n > 1).length,
      samplesWithChangedIds: changes.filter(Boolean).length,
      lotPlateOverlapMax: Math.max(...list.map(r => r.lotPlateOverlaps))
    };
  });
  let hover;
  if (!isPublic) {
    const top = views.find(v => v.name === '04-superior');
    await pose(page, top.target, top.position);
    const before = await page.evaluate(snapshot);
    const tries = [];
    for (const dy of [1.25, .8, .4, 0]) {
      const where = await page.evaluate(({
        reference,
        dy
      }) => {
        const {
          camera,
          gl
        } = window.qaRoot(), v = camera.position.clone().set(reference.x, reference.y + dy, reference.z).project(camera), r = gl.domElement.getBoundingClientRect();
        return [r.x + (1 + v.x) * r.width / 2, r.y + (1 - v.y) * r.height / 2];
      }, {
        reference,
        dy
      });
      await page.mouse.move(...where);
      await page.waitForTimeout(180);
      const current = await page.evaluate(snapshot);
      tries.push(current.contextual);
      if (current.ids.includes('context/' + reference.id)) break;
    }
    const after = await page.evaluate(snapshot);
    hover = {
      poi: 'E-07',
      before: short(before),
      after: short(after),
      matched: after.ids.includes('context/' + reference.id),
      observed: tries
    };
  }
  const layouts = [];
  if (isPublic) {
    for (const viewport of [{
        width: 1024,
        height: 768
      }, {
        width: 390,
        height: 844
      }]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(250);
      const plain = await geometry(page);
      const directory = page.getByRole('button', {
        name: 'Pavilhões',
        exact: true
      });
      await directory.click();
      await page.locator('#park-pavilions').waitFor();
      const open = await geometry(page);
      await directory.click();
      const legend = page.locator('.park-legend-toggle');
      let withLegend;
      if (await legend.isVisible()) {
        await legend.click();
        withLegend = await geometry(page);
        await legend.click();
      }
      layouts.push({
        plain,
        directory: open,
        legend: withLegend
      });
    }
  }
  return {
    initial,
    rows,
    motion,
    hover,
    layouts
  };
}
async function main() {
  const tables = JSON.parse(fs.readFileSync(inventory));
  const entity = tables.map_entities.find(e => e.public_identifier === 'E-07');
  const feature = tables.map_entity_geometries.find(g => g.entity_id === entity.id);
  const ring = feature.geometry.coordinates[0].slice(0, -1);
  const reference = {
    id: entity.id,
    x: ring.reduce((n, p) => n + p[0], 0) / ring.length,
    y: feature.elevation || 0,
    z: ring.reduce((n, p) => n + p[1], 0) / ring.length
  };
  const browser = await launch(),
    result = {
      browser: browser.version(),
      viewport: [1366, 768],
      device: 'Apple M5, Chrome headless, production with diagnostics, local synthetic fixtures'
    };
  try {
    for (const kind of (process.env.LABEL_FOCUS_ONLY === '1' ? ['management'] : ['management', 'public'])) {
      const isPublic = kind === 'public';
      const ctx = isPublic ? await publicContext(browser) : await browser.newContext({
        viewport: {
          width: 1366,
          height: 768
        },
        deviceScaleFactor: 1,
        serviceWorkers: 'block'
      });
      const fixture = isPublic ? null : await install(ctx, tables, {
        network: true
      });
      try {
        if (!isPublic) await ctx.addInitScript(() => {
          const scenes = [],
            observer = window.__THREE_DEVTOOLS__ = new EventTarget();
          observer.addEventListener('observe', e => {
            if (e.detail.isScene) scenes.push(new WeakRef(e.detail));
          });
          window.qaRoot = () => scenes.map(r => r.deref()?.__r3f?.root?.getState()).find(s => s?.controls && s.gl.domElement.isConnected);
        });
        const page = await ctx.newPage();
        await page.setViewportSize({
          width: 1366,
          height: 768
        });
        await page.addInitScript(() => localStorage.setItem('commercial-map:appearance', 'warm-natural'));
        await page.goto(isPublic ? 'http://mapafenasoja.com:' + publicPort + '/parque-completo' : 'http://127.0.0.1:' + managementPort + '/mapa-comercial?qualityQa=HIGH', {
          waitUntil: 'commit'
        });
        result[kind] = process.env.LABEL_FOCUS_ONLY === '1' ? await inspectSanitarySelection(page, reference) : await inspect(page, isPublic, reference);
        if (fixture?.mutations.length) throw Error('Unexpected fixture request');
        fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
      } finally {
        await ctx.close();
        fixture?.close();
      }
    }
  } finally {
    await browser.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
