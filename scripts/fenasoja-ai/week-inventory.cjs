// Synthetic profiles on the loopback QA portal only. All three questions share one session.
const { launch, open } = require('./browser.cjs');
const assert = require('node:assert/strict');
async function run(mode, width, height, theme, sid) {
  const browser = await launch(mode);
  try {
    const app = await open(browser, { actor: 4, width, height, theme, sid });
    const { panel, page } = app;
    await app.chat();
    const shot = async (name) => {
      await page.waitForTimeout(280);
      const layout = await panel.evaluate((p) => {
        const scroll = p.querySelector('.fa-scroll'),
          entry = p.querySelector('textarea');
        const box = p.getBoundingClientRect();
        return [
          scroll.scrollWidth - scroll.clientWidth,
          box.left,
          box.right,
          entry.getBoundingClientRect().bottom,
        ];
      });
      assert.ok(
        layout[0] <= 1 && layout[1] >= -1 && layout[2] <= width + 1 && layout[3] <= height + 1,
        JSON.stringify(layout),
      );
      if (process.env.AI_QA_RESULTS) await app.snap('QA-' + width + '-' + name);
    };
    await app.ask('Quais são os eventos na próxima semana?');
    await panel.locator('.fa-week').waitFor({ timeout: 5000 });
    assert.equal(await panel.locator('.fa-week > li').count(), 7);
    await shot('week');
    await app.ask('Quais os lotes que estão comercializados?');
    const volume = process.env.AI_QA_VOLUME === '1';
    const group = panel.locator('.fa-stock-group').first();
    const disclosure = group.getByRole('button');
    await disclosure.waitFor({ timeout: 5000 });
    assert.equal(await group.getByRole('listitem').count(), volume ? 80 : 4);
    await shot('sold');
    await disclosure.press('Enter');
    assert.equal(await disclosure.getAttribute('aria-expanded'), 'false');
    await disclosure.press('Space');
    assert.equal(await disclosure.getAttribute('aria-expanded'), 'true');
    assert.equal(await group.getByRole('listitem').count(), volume ? 80 : 4);
    if (volume) {
      const search = panel.getByRole('searchbox');
      await search.fill('pavilhao 8 179');
      assert.equal(await group.getByRole('listitem').count(), 1);
      assert.equal(await group.getByRole('listitem').innerText(), 'Módulo 179');
      await search.fill('R 72');
      assert.equal(await group.getByRole('listitem').innerText(), 'Lote 72');
      await search.fill('182');
      assert.equal(await panel.locator('.fa-stock-group').count(), 0);
    }
    await app.ask('Quantos lotes estão disponíveis?');
    await panel.locator('.fa-stock[data-status="AVAILABLE"]').waitFor({ timeout: 5000 });
    assert.equal(await panel.locator('.fa-stock .fa-progress strong').innerText(), '9');
    assert.deepEqual(await panel.locator('.fa-stock-split dd').allTextContents(), ['4', '4', '1']);
    await shot('free');
    await panel.getByRole('button', { name: 'Vendidos', exact: true }).click();
    await panel.locator('.fa-stock[data-status="SOLD"]').waitFor({ timeout: 5000 });
    assert.deepEqual(app.errors, []);
    console.log('OK', mode, theme, width, height);
  } finally {
    await browser.close();
  }
}
(async () => {
  await run('chrome', 1360, 866, 'light', 922);
  await run('chrome', 320, 524, 'dark', 923);
  await run('webkit', 390, 760, 'light', 924);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
