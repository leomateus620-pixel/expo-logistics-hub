const { launch, open, folder } = require('./browser.cjs');
const assert = require('node:assert/strict');
const axe = require('axe-core');
async function audit(page, label) {
  await page.evaluate(axe.source);
  const a = await page.evaluate(async () => {
    const { violations } = await axe.run('[data-fenasoja-ai]', {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return violations.map((v) => [
      v.id,
      v.nodes.map((n) => n.target.join(' ') + ':' + n.failureSummary.slice(0, 130)).slice(0, 4),
    ]);
  });
  assert.deepEqual(a, [], 'Acessibilidade em ' + label + ' ' + JSON.stringify(a).slice(0, 400));
}
(async () => {
  const browser = await launch(process.argv[2]);
  let confirms = 0,
    checked = 0;
  const route = async (r) => {
    if (r.request().url().endsWith('/functions/v1/fenasoja-ai')) {
      const command = r.request().postDataJSON().command;
      if (command.kind === 'confirm') {
        confirms++;
        if (process.argv[6] === 'loss') {
          await r.fetch();
          await r.abort('failed');
          return true;
        }
      }
      if (command.kind === 'verify') checked++;
    }
  };
  try {
    const width = Number(process.argv[3]) || 1380,
      height = Number(process.argv[4]) || 870;
    const dark = process.argv[5] === 'dark';
    const { page, context, panel, snap, ask, chat, ready, errors } = await open(browser, {
      width,
      height,
      theme: dark ? 'dark' : 'light',
      route,
      motion: process.argv[7] || 'reduce',
    });
    page.setDefaultTimeout(6500);
    if (process.argv[7]) {
      await page.getByRole('button', { name: /Pular animação/ }).click({ timeout: 14000 });
    }
    const btn = (name) => panel.getByRole('button', { name, exact: true });
    const capture = async (name, full = false) => {
      await snap('QA' + width + '-' + name, full);
      await audit(page, name);
      const dim = await panel.evaluate((el) =>
        [
          ...el.querySelectorAll(
            '.fa-header,.fa-actions,.fa-scroll,.fa-shell,.fa-response,.fa-fields,.fa-composer,.fa-card,.fa-event-title,.fa-choices',
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => el.className),
      );
      assert.deepEqual(dim, [], name);
    };
    await ready();
    await capture('invitation', true);
    await chat();
    await capture('chat');
    await ask('O que eu tenho hoje?');
    await capture('today');
    await panel.locator('.fa-event-title').first().click();
    await capture('expanded');
    await btn('Amanhã').click();
    await capture('tomorrow');
    await ask(
      'Então marca uma amanhã, das três às quatro da tarde, ali mesmo, com o Fabiano Soltes e o Jason Drey como responsáveis. Vincula a Comissão Central.',
    );
    await ask('Alinhamento de infraestrutura. Ah, começa às três e meia.');
    await ask('Até quatro e meia.');
    await capture('review');
    await btn('Ajustar').click();
    await capture('edit');
    await btn('Revisar alterações').click();
    await btn('Criar evento').click();
    await panel.locator('[data-card=receipt]').waitFor();
    await capture('receipt');
    assert.equal(confirms, 1);
    assert.equal(checked, process.argv[6] === 'loss' ? 1 : 0);
    await btn('Abrir evento').click();
    await page.waitForURL(/cronograma-eventos\?event=/);
    await page.waitForTimeout(2100);
    await page.screenshot({ path: folder + '/QA' + width + '-opened.png' });
    const body = await page.locator('body').innerText();
    for (const part of [
      'Alinhamento de infraestrutura',
      '15:30',
      '16:30',
      'Fabiano Soltes',
      'Jason Drey',
      'Comissão Central',
    ])
      assert.ok(body.includes(part), part);
    assert.doesNotMatch(
      body.slice(body.indexOf('Alinhamento de infraestrutura')),
      /conforme planilha oficial/,
    );
    assert.deepEqual(errors, []);
    console.log('OK', process.argv.slice(2).join(' '), { confirms, checked, scans: 8 });
    await context.close();
  } finally {
    await browser.close();
  }
})();
