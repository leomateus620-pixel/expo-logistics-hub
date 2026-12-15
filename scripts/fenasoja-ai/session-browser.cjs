// Auth refresh, account change and private display tests, run only against preview.mts.
const { open, launch } = require('./browser.cjs');
const { setup, pause, waitFor, cmd, assertText } = require('./text-browser.cjs');
const assert = require('node:assert/strict');
async function account(page, actor, sid) {
  return page.evaluate(
    async ({ actor, sid }) => {
      const { supabase } = await import('/src/integrations/supabase/client.ts');
      const session = await (await fetch('/qa/profile?actor=' + actor + '&sid=' + sid)).json();
      const result = await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      return !result.error && result.data.session?.user.id === session.user.id;
    },
    { actor, sid },
  );
}
async function session(browser) {
  const f = setup(1);
  const a = await open(browser, {
    ...f,
    width: 412,
    height: 814,
    settings: { greeting: true },
  });
  const { page, context, panel } = a;
  try {
    await a.ready();
    await cmd(a, 'Conversar').click();
    await a.ask('O que eu tenho hoje?');
    await assertText(a, f);
    assert.equal(await account(page, 1, 900), true);
    await pause(380);
    assert.equal(f.calls.filter((x) => x.kind === 'daily' && x.step === 'consume').length, 1);
    assert.match(await panel.innerText(), /dois compromissos/);
    assert.equal(await account(page, 7, 923), true);
    await waitFor(async () => /Clara/.test(await panel.innerText({ timeout: 1800 })), 'account change');
    assert.doesNotMatch(await panel.innerText(), /Leonardo|planejamento|compromissos|Fabiano|Jason/);
    // Only the new account's daily invitation may be visible after the switch.
    assert.deepEqual(
      await panel.locator('[data-card]').evaluateAll((cards) => cards.map((el) => el.dataset.card)),
      ['daily'],
    );
    assert.match(await panel.innerText(), /Confira a programação da semana/);
    assert.equal(f.calls.filter((x) => x.kind === 'daily' && x.step === 'consume').length, 2);
    assert.equal(
      await page.evaluate(() =>
        Object.values(localStorage).some((v) =>
          /Leonardo|Casa Fenasoja|hoje\?|planejamento|context.{3}[\w-]{40}/i.test(v),
        ),
      ),
      false,
    );
    await page.evaluate(async () => {
      const { supabase } = await import('/src/integrations/supabase/client.ts');
      await supabase.auth.signOut({ scope: 'local' });
    });
    await waitFor(async () => !(await panel.count()), 'assistant shown after signout');
    console.log('OK • consulta por texto, troca de token, conta, logout e descarte de dados');
  } catch (e) {
    console.log(
      (await page.locator('body').innerText()).slice(-370),
      a.errors,
      f.calls.map((x) => x.kind),
    );
    throw e;
  } finally {
    await context.close();
  }
}
async function silentAndZoom(browser) {
  const f = setup(7);
  const a = await open(browser, {
    ...f,
    width: 320,
    height: 452,
    settings: { greeting: true, silent: true, handsFree: false },
    options: { deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  });
  try {
    await a.chat();
    await a.ask('Quanto já vendemos?');
    assert.match(await a.panel.innerText(), /restrito/);
    const field = a.panel.locator('textarea');
    await field.fill('Confere a minha agenda');
    await a.page.setViewportSize({ width: 320, height: 312 });
    await pause(300);
    const bounds = await field.boundingBox();
    assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= 313);
    assert.equal(await a.panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
    assert.equal(await a.page.evaluate(() => document.activeElement.tagName), 'TEXTAREA');
    await a.page.setViewportSize({ width: 320, height: 452 });
    await field.press('Enter');
    await waitFor(async () => /compromisso/.test(await a.panel.innerText()), 'no response after resize');
    const live = await a.panel.locator('[role=status][aria-live=polite]').first().innerText();
    assert.doesNotMatch(live, /R\$|%/);
    await assertText(a, f);
    console.log('OK • 320 px, DPR 2 e viewport reduzida durante a digitação');
  } finally {
    await a.context.close();
  }
}
(async () => {
  const browser = await launch();
  try {
    for (const test of [session, silentAndZoom])
      if (!process.argv[2] || process.argv[2] === test.name) await test(browser);
  } finally {
    await browser.close();
  }
})();
