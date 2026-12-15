// Chromium regression for the shipped Web Audio capture, UI and HTTP contracts.
// Only the mic, speech engine and Scribe service are synthetic. Network is blocked by browser.cjs.
const { launch, open } = require('./browser.cjs');
const assert = require('node:assert/strict');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (fn, why, ms = 6000) => {
  const deadline = Date.now() + ms;
  while (!(await fn())) {
    if (Date.now() > deadline) throw Error(why);
    await pause(20);
  }
};
const cmd = (app, name) => app.panel.getByRole('button', { name, exact: true });
function voice(page, deny = false) {
  return page.addInitScript(
    ({ deny }) => {
      const qa = (window.qa = { opens: 0, plays: [], cancels: [], tracks: [] });
      qa.active = () => qa.tracks.filter((t) => t.readyState === 'live' && t.enabled).length;
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: async (opts) => {
          qa.opens++;
          if (deny) throw new DOMException('QA', 'NotAllowedError');
          if (!opts.audio?.echoCancellation || opts.video) throw Error('Unexpected media options');
          const ctx = new AudioContext();
          await ctx.resume();
          const dest = ctx.createMediaStreamDestination();
          const track = dest.stream.getAudioTracks()[0];
          const stop = track.stop.bind(track);
          track.stop = () => {
            stop();
            void ctx.close();
          };
          track.getSettings = () => ({ echoCancellation: true });
          qa.tracks.push(track);
          qa.sound = (ms = 230) => {
            const o = ctx.createOscillator();
            const gain = ctx.createGain();
            gain.gain.value = 0.28;
            o.frequency.value = 315;
            o.connect(gain);
            gain.connect(dest);
            qa.soundStart = performance.now();
            o.start();
            o.stop(ctx.currentTime + ms / 1000);
          };
          return dest.stream;
        },
      });
      let timer;
      const synth = {
        speaking: false,
        getVoices: () => [{ lang: 'pt-BR', localService: true }],
        speak(u) {
          this.speaking = true;
          qa.plays.push({ at: performance.now(), text: u.text });
          u.onstart?.();
          timer = setTimeout(() => {
            this.speaking = false;
            u.onend?.();
          }, 2500);
        },
        cancel() {
          qa.cancels.push(performance.now());
          clearTimeout(timer);
          this.speaking = false;
        },
      };
      Object.defineProperty(window, 'speechSynthesis', { value: synth });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        value: class {
          constructor(text) {
            this.text = text;
          }
        },
      });
    },
    { deny },
  );
}
function setup(actor, opts = {}) {
  const calls = [];
  const samples = [];
  const changes = {};
  const socket = (ws) => {
    const params = new URL(ws.url()).searchParams;
    assert.equal(params.get('model_id'), 'scribe_v2_realtime');
    assert.equal(params.get('language_code'), 'pt');
    assert.equal(params.get('token'), 'synthetic-audio-disabled-outside-qa');
    changes.strategy = params.get('commit_strategy');
    changes.send = (text, final = true) =>
      ws.send(JSON.stringify({ message_type: final ? 'committed_transcript' : 'partial_transcript', text }));
    ws.onMessage((raw) => {
      const message = JSON.parse(raw);
      if (message.message_type === 'update_keyterms') {
        changes.terms = message.keyterms;
        return;
      }
      assert.equal(message.message_type, 'input_audio_chunk');
      assert.equal(message.sample_rate, 16000);
      const bytes = Buffer.from(message.audio_base_64, 'base64');
      assert.equal(bytes.length, 1600);
      const loud = bytes.some((x) => x !== 0);
      samples.push({ commit: message.commit, loud });
    });
    setTimeout(() => ws.send(JSON.stringify({ message_type: 'session_started' })), 120);
  };
  const route = async (r) => {
    if (!r.request().url().endsWith('/functions/v1/fenasoja-ai')) return;
    const { command } = r.request().postDataJSON();
    calls.push(command);
    if (changes.invalidate && command.kind === 'check') {
      await r.fulfill({ status: 403, contentType: 'application/json', body: '{}' });
      return true;
    }
    if (changes.delay === command.text && command.kind === 'say') {
      const response = await r.fetch();
      await pause(1400);
      await r.fulfill({ response }).catch(() => {});
      return true;
    }
  };
  return { actor, calls, samples, changes, socket, route, voice: (page) => voice(page, opts.deny) };
}
async function first(b, fixture, extras = {}) {
  const app = await open(b, { ...fixture, ...extras });
  await app.ready();
  await cmd(app, 'Conversar por voz').waitFor({ timeout: 5500 });
  assert.equal(await app.page.evaluate(() => window.qa.opens), 0);
  await cmd(app, 'Conversar por voz').click();
  assert.equal(await app.page.evaluate(() => window.qa.opens), 0);
  return app;
}
async function live(browser) {
  const f = setup(1);
  const a = await first(browser, f);
  const { page, context, panel } = a;
  await cmd(a, 'Ativar microfone').click();
  await waitFor(() => f.samples.length > 3, 'capture not started');
  assert.equal(f.changes.strategy, 'vad');
  assert.ok(f.changes.terms.includes('Expo Rural'));
  assert.doesNotMatch(JSON.stringify(f.changes.terms), /Fabiano|Jason|Leonardo/);
  await page.evaluate(() => window.qa.sound());
  await waitFor(() => f.samples.some((x) => x.loud), 'no input energy');
  f.changes.send('O que eu tenho', false);
  await panel.locator('.fa-dictation').waitFor({ timeout: 2000 });
  assert.equal(f.calls.filter((x) => x.kind === 'say').length, 0);
  await pause(460);
  f.changes.send('O que eu tenho hoje?');
  f.changes.send('O que eu tenho hoje?');
  await waitFor(() => page.evaluate(() => window.qa.plays.length === 1), 'no speech').catch(async (e) => {
    console.log(
      await panel.innerText(),
      f.calls.map((x) => x.kind),
      a.errors,
      await page.evaluate(() => window.qa.plays),
    );
    throw e;
  });
  assert.equal(f.calls.filter((x) => x.kind === 'say').length, 1);
  assert.equal(await panel.locator('.fa-event-title').count(), 2);
  await page.evaluate(() => window.qa.sound());
  await waitFor(() => page.evaluate(() => window.qa.cancels.length === 1), 'not interrupted');
  const barge = await page.evaluate(() => window.qa.cancels[0] - window.qa.soundStart);
  assert.ok(barge < 300, 'Interrupção degradada ' + barge);
  await pause(450);
  f.changes.send('E amanhã?');
  await waitFor(() => page.evaluate(() => window.qa.plays.length === 2), 'follow up not spoken');
  assert.match(await panel.innerText(), /sete da noite/);
  await cmd(a, 'Minimizar assistente').click();
  await waitFor(() => page.evaluate(() => window.qa.active() === 0), 'still recording');
  assert.equal(await page.evaluate(() => window.speechSynthesis.speaking), false);
  const twin = await open(browser, { ctx: context, voice: f.voice });
  await twin.ready();
  await pause(700);
  assert.equal(f.calls.filter((x) => x.kind === 'daily' && x.step === 'consume').length, 1);
  assert.equal(await twin.panel.getAttribute('data-mode'), 'compact');
  assert.equal(await twin.page.evaluate(() => window.qa.opens), 0);
  await twin.page.close();
  await page.bringToFront();
  await panel.locator('.fa-launch').click();
  await panel.locator('[data-card=agenda]').waitFor({ timeout: 5000 });
  f.changes.delay = 'Minha agenda hoje';
  const post = async (str) => {
    await panel.locator('textarea').fill(str);
    await panel.locator('textarea').press('Enter');
  };
  await post(f.changes.delay);
  await waitFor(() => f.calls.some((x) => x.text === f.changes.delay), 'delayed request not sent');
  await post('Quando foi a primeira Fenasoja?');
  await panel.locator('[data-card=source]').waitFor({ timeout: 3500 });
  await pause(1500);
  assert.match(await panel.innerText(), /1966/);
  assert.doesNotMatch(await panel.innerText(), /reunião de planejamento/i);
  f.changes.invalidate = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await waitFor(async () => /acesso mudou/.test(await panel.innerText()), 'revoked card');
  assert.equal(await panel.locator('[data-card]').count(), 0);
  assert.equal(await page.evaluate(() => window.speechSynthesis.speaking), false);
  assert.deepEqual(a.errors, []);
  console.log(
    'OK • consentimento, PCM16, transcrição parcial, interrupção, duplicatas, duas abas, atraso e revogação',
    Math.round(barge),
    'ms',
  );
  await context.close();
}
async function manual(browser) {
  const f = setup(7);
  const a = await first(browser, f);
  const { page, context, panel } = a;
  await cmd(a, 'Segurar para falar').click();
  await waitFor(() => !!f.changes.terms, 'no push connection');
  assert.equal(f.changes.strategy, 'manual');
  assert.equal(await page.evaluate(() => window.qa.active()), 0);
  await cmd(a, 'Segurar para falar').focus();
  await page.keyboard.down('Space');
  await waitFor(() => page.evaluate(() => window.qa.active() === 1), 'no active push');
  await page.evaluate(() => window.qa.sound(390));
  await pause(600);
  await page.keyboard.up('Space');
  await waitFor(() => f.samples.some((p) => p.commit), 'no commit');
  assert.equal(f.samples.filter((p) => p.commit).length, 1);
  const stopped = f.samples.length;
  await pause(190);
  assert.equal(f.samples.length, stopped);
  assert.equal(await page.evaluate(() => window.qa.active()), 0);
  f.changes.send('Quanto já vendemos?');
  await waitFor(async () => /restrito/.test(await panel.innerText()), 'denial not shown');
  assert.doesNotMatch(await panel.innerText(), /R\$|\d+%/);
  const grant = await page.evaluate(async () => {
    const { takeMicrophone } = await import('/src/lib/microphone.ts');
    window.releaseQA = await takeMicrophone('meeting');
    return !!window.releaseQA;
  });
  assert.equal(grant, true);
  assert.equal(await page.evaluate(() => window.qa.tracks.every((t) => t.readyState === 'ended')), true);
  assert.equal(await page.evaluate(() => window.speechSynthesis.speaking), false);
  assert.match(await panel.innerText(), /gravação da reunião/);
  await cmd(a, 'Conversar por voz').click();
  await waitFor(async () => /em uso/.test(await panel.innerText()), 'meeting lock was not respected');
  assert.equal(await page.evaluate(() => window.qa.opens), 1);
  await page.evaluate(() => window.releaseQA());
  assert.deepEqual(a.errors, []);
  console.log('OK • pressionar para falar, permissão setorial, prioridade da reunião e lock');
  await context.close();
}
async function denied(browser) {
  const f = setup(4, { deny: true });
  const a = await first(browser, f);
  await cmd(a, 'Ativar microfone').click();
  await waitFor(
    async () => /Microfone bloqueado/i.test(await a.panel.innerText()),
    'permission error missing',
  );
  assert.equal(f.calls.filter((x) => x.kind === 'listen').length, 0);
  await a.ask('Quanto já vendemos?');
  assert.match(await a.panel.innerText(), /26,7%/);
  assert.deepEqual(a.errors, []);
  console.log('OK • permissão negada sem solicitar token pago, texto e painel continuam disponíveis');
  await a.context.close();
}
module.exports = { setup, waitFor, pause, cmd };
if (require.main === module)
  (async () => {
    const b = await launch('chrome');
    try {
      await live(b);
      await manual(b);
      await denied(b);
    } finally {
      await b.close();
    }
  })();
