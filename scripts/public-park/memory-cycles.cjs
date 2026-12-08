// Revisit the same native floor plan to distinguish repeated context retention
// from the one-time cost of importing each published room.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { launch, context, park } = require('./browser-common.cjs');
(async () => {
  const browser = await launch();
  try {
    const ctx = await context(browser);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    const ready = () => page.locator('.park-scene[data-ready=true] canvas').waitFor({ timeout: 90000 });
    const rows = [];
    async function measure() {
      await page.waitForTimeout(1200);
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
      const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters');
      rows.push({ usedSize, backingStorageSize, nodes, jsEventListeners });
    }
    await page.goto(process.env.PARK_MEMORY_URL || park);
    await ready();
    await measure();
    for (let cycle = 0; cycle < 5; cycle++) {
      const entry = page.locator('[data-directory-entry="pavilhao-13"]');
      if (!(await entry.isVisible())) await page.getByRole('button', { name: 'Pavilhões', exact: true }).click();
      await entry.click();
      await ready();
      await page.getByRole('button', { name: 'Voltar ao parque' }).click();
      await ready();
      await measure();
    }
    const out = process.env.PARK_TEST_OUTPUT || 'docs/validation/public-park';
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'memoria.json'), JSON.stringify(rows, null, 2) + '\n');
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
