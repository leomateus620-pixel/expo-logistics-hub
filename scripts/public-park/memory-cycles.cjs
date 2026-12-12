// Revisit the same native floor plan to distinguish repeated context retention
// from the one-time cost of importing each published room.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { launch, context, park } = require('./browser-common.cjs');
// Diagnostics only. Reduce the V8 snapshot in memory so that no page
// strings, account data or reachable objects are written to the report.
async function heapByType(cdp) {
  const parts = [];
  const addChunk = ({ chunk }) => parts.push(chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', addChunk);
  try {
    await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  } finally {
    cdp.off('HeapProfiler.addHeapSnapshotChunk', addChunk);
  }
  const { snapshot, nodes } = JSON.parse(parts.join(''));
  const { node_fields: fields, node_types: types } = snapshot.meta;
  const size = fields.indexOf('self_size'), type = fields.indexOf('type');
  assert(size >= 0 && type >= 0);
  const totals = {};
  for (let i = 0; i < nodes.length; i += fields.length) {
    const kind = types[type][nodes[i + type]];
    const total = (totals[kind] ??= { count: 0, bytes: 0 });
    total.count++;
    total.bytes += nodes[i + size];
  }
  return totals;
}

(async () => {
  const browser = await launch();
  try {
    const ctx = await context(browser);
    const count = Number(process.env.PARK_MEMORY_CYCLES || 10);
    if (!Number.isSafeInteger(count) || count < 3) throw Error('At least three cycles required');
    const list = process.env.PARK_MEMORY_LIST === '1';
    const out = process.env.PARK_TEST_OUTPUT || 'docs/validation/public-park';
    fs.mkdirSync(out, { recursive: true });
    await ctx.addInitScript(() => {
      const owned = new WeakMap();
      const prototype = WebGL2RenderingContext.prototype;
      const { createBuffer, deleteBuffer } = prototype;
      prototype.createBuffer = function () {
        const buffer = createBuffer.call(this);
        if (buffer) owned.set(this, (owned.get(this) ?? 0) + 1);
        return buffer;
      };
      prototype.deleteBuffer = function (buffer) {
        if (buffer) owned.set(this, (owned.get(this) ?? 0) - 1);
        deleteBuffer.call(this, buffer);
      };
      window.qaBufferBalance = gl => owned.get(gl);
    });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    const ready = () => page.locator('.park-scene[data-ready=true] canvas').waitFor({ timeout: 90000 });
    const rows = [];
    async function measure(times = {}) {
      await page.waitForFunction(() => window.qaRoot()?.gl.domElement.dataset.commercialMapHydration === 'complete',
        null, { timeout: 90000 });
      await page.waitForTimeout(1200);
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
      const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters');
      const resources = await page.evaluate(() => {
        const { gl } = window.qaRoot();
        return {
          ...gl.info.memory, programs: gl.info.programs.length, buffers: window.qaBufferBalance(gl.getContext()),
          canvases: document.querySelectorAll('canvas').length,
          losses: JSON.parse(gl.domElement.dataset.commercialMapRenderHealth).contextLosses,
        };
      });
      assert.equal(resources.canvases, 1);
      assert.equal(resources.losses, 0);
      if (process.env.PARK_MEMORY_TYPES === '1' && [2, 5, count].includes(rows.length)) {
        resources.v8 = await heapByType(cdp);
      }
      rows.push({ usedSize, backingStorageSize, nodes, jsEventListeners, ...resources, ...times });
      fs.writeFileSync(path.join(out, 'memoria.json'), JSON.stringify(rows, null, 2) + '\n');
    }
    await page.goto(process.env.PARK_MEMORY_URL || park);
    await ready();
    await measure();
    for (let cycle = 0; cycle < count; cycle++) {
      const entry = page.locator('[data-directory-entry="pavilhao-13"]');
      if (!(await entry.isVisible())) await page.getByRole('button', { name: 'Pavilhões', exact: true }).click();
      const scope = new URL(page.url()).searchParams.get('area');
      const start = await page.evaluate(() => performance.now());
      await entry.click();
      await page.waitForURL(url => url.searchParams.get('area') === 'pavilhao-13');
      await ready();
      const enterMs = await page.evaluate(start => performance.now() - start, start);
      await page.locator('.park-scene').focus();
      await page.keyboard.press('Enter');
      await page.locator('.public-map-details').waitFor();
      await page.getByRole('button', { name: 'Fechar ficha do lote' }).click();
      assert.equal(new URL(page.url()).searchParams.get('area'), 'pavilhao-13');
      const exit = await page.evaluate(() => performance.now());
      await page.getByRole('button', { name: 'Voltar ao parque' }).click();
      await page.waitForURL(url => url.searchParams.get('area') === scope);
      await ready();
      const returnMs = await page.evaluate(exit => performance.now() - exit, exit);
      if (list) {
        await page.getByRole('button', { name: 'Lista', exact: true }).click();
        await page.locator('.park-lists').waitFor();
        // A pavilion directory has building links instead of individual lot rows.
        if (scope === 'pavilhoes') await entry.waitFor();
        else await page.locator('.public-map-list li button').first().waitFor();
        await page.locator('canvas').waitFor({ state: 'detached' });
        await page.getByRole('button', { name: 'Mapa', exact: true }).click();
        await ready();
      }
      await measure({ enterMs, returnMs });
    }
    // Allow variation in font textures and DOM pointers after the first revisit.
    assert.ok(rows.at(-1).nodes < rows[2].nodes + 40);
    assert.ok(rows.at(-1).backingStorageSize < rows[2].backingStorageSize + 5 * 1024 * 1024);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
