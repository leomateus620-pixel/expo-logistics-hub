// Auth refresh, account change and private display tests, run only against preview.mts.
const { open, launch } = require('./browser.cjs');
const { setup, pause, waitFor, cmd } = require('./voice-browser.cjs');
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
    voice: async (page) => {
      await f.voice(page);
      await page.addInitScript(() => {
        // A valid gesture is required by the simulated autoplay policy.
        const Native = window.AudioContext;
        let gesture = false;
        document.addEventListener('pointerdown', () => (gesture = true), { once: true });
        window.AudioContext = class extends Native {
          get state() {
            return gesture ? super.state : 'suspended';
          }
          async resume() {
            if (gesture) return super.resume();
            throw new DOMException('activation', 'NotAllowedError');
          }
        };
      });
    },
  });
  const { page, context, panel } = a;
  try {
    await a.ready();
    await cmd(a, 'Ouvir').waitFor({ timeout: 5000 });
    assert.match(await panel.innerText(), /Leonardo/);
    assert.deepEqual(await page.evaluate(() => [qa.opens, qa.plays.length]), [0, 0]);
    await cmd(a, 'Ouvir').click();
    await waitFor(() => page.evaluate(() => qa.plays.length === 1), 'autoplay alternative');
    assert.equal(await page.evaluate(() => qa.opens), 0);
    await cmd(a, 'Conversar por voz').click();
    await cmd(a, 'Ativar microfone').click();
    await waitFor(() => f.samples.length > 3, 'microphone on');
    await page.evaluate(() => qa.sound());
    await pause(630);
    f.changes.send('O que eu tenho hoje?');
    await waitFor(() => page.evaluate(() => qa.plays.length === 2), 'agenda started');
    assert.equal(await account(page, 1, 900), true);
    await pause(380);
    assert.equal(f.calls.filter((x) => x.kind === 'daily' && x.step === 'consume').length, 1);
    assert.match(await panel.innerText(), /dois compromissos/);
    assert.equal(await account(page, 7, 923), true);
    await waitFor(async () => /Clara/.test(await panel.innerText({ timeout: 1800 })), 'account change');
    assert.equal(await page.evaluate(() => qa.active()), 0);
    assert.doesNotMatch(await panel.innerText(), /Leonardo|planejamento|compromissos|Fabiano|Jason/);
    // Only the new account's daily invitation may be visible after the switch.
    assert.deepEqual(
      await panel.locator('[data-card]').evaluateAll((cards) => cards.map((el) => el.dataset.card)),
      ['daily'],
    );
    assert.match(await panel.innerText(), /Confira a programação da semana/);
    assert.equal(f.calls.filter((x) => x.kind === 'daily' && x.step === 'consume').length, 2);
    assert.ok((await page.evaluate(() => qa.cancels.length)) >= 2);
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
    assert.equal(await page.evaluate(() => window.speechSynthesis.speaking), false);
    console.log(
      'OK • autoplay bloqueado, gesto, troca de token, conta, microfone, logout e descarte de dados',
    );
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
    assert.equal(await a.page.evaluate(() => window.qa.opens + window.qa.plays.length), 0);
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
    console.log('OK • silêncio, 320 px, DPR 2, viewport reduzida durante digitação e alternativa textual');
  } finally {
    await a.context.close();
  }
}
async function preventEcho(browser) {
  const f = setup(8);
  const a = await open(browser, { ...f });
  try {
    await a.ready();
    await cmd(a, 'Conversar por voz').click();
    await cmd(a, 'Ativar microfone').click();
    await waitFor(() => f.samples.length > 4, 'no input');
    const utter = async (text) => {
      await a.page.evaluate(() => window.qa.sound(270));
      await pause(690);
      f.changes.send(text);
    };
    await utter('Marca uma reunião amanhã das quinze às dezesseis na Casa Fenasoja.');
    await waitFor(async () => /título/.test(await a.panel.innerText()), 'no title question');
    await utter('Conferência de microfone');
    await waitFor(
      async () =>
        (await a.panel.getAttribute('data-review')) === 'true' &&
        (await a.page.evaluate(() => speechSynthesis.speaking)),
      'no review',
    );
    await a.page.evaluate(() => window.qa.sound(230));
    await pause(620);
    f.changes.send('Pode criar.');
    await waitFor(async () => /mais uma vez/.test(await a.panel.innerText()), 'eco não filtrado');
    assert.equal(f.calls.filter((x) => x.kind === 'confirm').length, 0);
    await a.page.evaluate(() => window.qa.sound(250));
    await pause(720);
    f.changes.send('Sim, mas troca pra sexta.');
    await waitFor(
      () => f.calls.some((x) => x.kind === 'say' && x.text.includes('sexta')),
      'correção não recebida',
    );
    assert.equal(f.calls.filter((x) => x.kind === 'confirm').length, 0);
    await waitFor(async () => /exta-feira/i.test(await a.panel.innerText()), 'não corrigiu');
    await utter('Deixa pra lá.');
    await waitFor(async () => /descartei/.test(await a.panel.innerText()), 'não descartou');
    assert.equal(f.calls.filter((x) => x.kind === 'confirm').length, 0);
    console.log('OK • leitura interrompida, fala ambígua, revisão, descarte e zero envio de confirmação');
  } catch (e) {
    console.log(
      (await a.panel.innerText()).slice(-280),
      f.calls.map((x) => x.kind),
    );
    throw e;
  } finally {
    await a.context.close();
  }
}
(async () => {
  const browser = await launch();
  try {
    for (const test of [session, silentAndZoom, preventEcho])
      if (!process.argv[2] || process.argv[2] === test.name) await test(browser);
  } finally {
    await browser.close();
  }
})();
