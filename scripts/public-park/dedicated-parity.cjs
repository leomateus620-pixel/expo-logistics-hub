// Same synthetic token, snapshot, viewport and native pose before and after.
const assert = require('node:assert/strict'),
  fs = require('node:fs');
const { launch, context, area } = require('./browser-common.cjs');
const out = process.env.PARK_TEST_OUTPUT || 'docs/validation/public-park';
fs.mkdirSync(out, { recursive: true });
const reportPath = require('node:path').join(out, 'dedicated-parity.json');
const scopes = [
  'exporural',
  'industria-comercio-servicos-externo',
  'espaco-automovel',
  ...[1, 3, 5, 7, 8, 12, 13, 14].map((n) => 'pavilhao-' + n),
];
async function snapshot(browser, port, slug) {
  const ctx = await context(browser);
  const p = await ctx.newPage();
  try {
    await p.goto(area(port, slug), { waitUntil: 'commit' });
    await p.locator('canvas[data-commercial-map-ready=true]').waitFor({ timeout: 60000 });
    await p.waitForFunction(() => !document.querySelector('.public-map-stage'), null, { timeout: 30000 });
    await p.evaluate(() => document.fonts.ready);
    // Compare the same fully admitted model. The new public first frame also
    // shows the plaza/frontage that older links reveal during idle hydration.
    if (!slug.startsWith('pavilhao-')) await p.waitForFunction(() => document.querySelector('canvas')?.dataset.commercialMapHydration === 'complete', null, {timeout: 60000});
    await p.waitForTimeout(650);
    const camera = await p.locator('canvas').evaluate((c) => {
      const d = JSON.parse(c.dataset.commercialMapCameraDiagnostics);
      return [d.position, d.target, d.zoom, d.fov];
    });
    const screenshot = await p.screenshot();
    await p.getByRole('button', { name: 'Lista', exact: true }).click();
    const list = await p.locator('.public-map-list').innerText();
    await p.locator('.public-map-list li button').first().click();
    const detail = await p.locator('.public-map-details').innerText();
    return { screenshot, camera, list, detail };
  } finally {
    await ctx.close();
  }
}
(async () => {
  const browser = await launch(),
    comparison = await browser.newPage(),
    rows = [];
  try {
    for (const scope of scopes) {
      const before = await snapshot(browser, Number(process.env.PARK_BASE_PORT || 56331), scope),
        after = await snapshot(browser, Number(process.env.PARK_CANDIDATE_PORT || 56330), scope);
      assert.deepEqual(after.camera, before.camera);
      assert.equal(after.list, before.list);
      assert.equal(after.detail, before.detail);
      const pixel = await comparison.evaluate(
        async (bytes) => {
          const read = async (s) => {
            const b = Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0)),
              img = await createImageBitmap(new Blob([b], { type: 'image/png' }));
            const c = document.createElement('canvas');
            c.width = img.width;
            c.height = img.height;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0);
            img.close();
            return ctx.getImageData(0, 0, c.width, c.height).data;
          };
          const [a, b] = await Promise.all(bytes.map(read));
          let changed = 0,
            total = 0;
          for (let i = 0; i < a.length; i += 4) {
            const d = Math.max(...[0, 1, 2].map((j) => Math.abs(a[i + j] - b[i + j])));
            total += d;
            if (d > 8) changed++;
          }
          return {
            pixelsAbove8Pct: Number(((changed * 400) / a.length).toFixed(4)),
            meanMaxChannelDifference: Number(((total * 4) / a.length).toFixed(4)),
          };
        },
        [before.screenshot.toString('base64'), after.screenshot.toString('base64')],
      );
      rows.push({ scope, cameraEqual: true, listEqual: true, detailEqual: true, ...pixel });
      fs.writeFileSync(reportPath, JSON.stringify(rows, null, 2) + '\n');
      console.log(rows.at(-1));
    }
    // Keep all scopes in the report when an intended material change crosses
    // the strict visual threshold. The assertion still fails the overall run.
    const changed = rows.filter(row => row.meanMaxChannelDifference >= 1.5 || row.pixelsAbove8Pct >= 3);
    assert.deepEqual(changed.map(row => row.scope), [], 'Diferença visual relevante nos escopos listados');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
