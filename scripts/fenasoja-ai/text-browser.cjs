// Fail even if the application catches a denied media request.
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
function setup(actor) {
  const calls = [];
  const providers = [];
  return {
    actor,
    calls,
    providers,
    async route(r) {
      if (!r.request().url().endsWith('/functions/v1/fenasoja-ai')) return;
      const { command, version } = r.request().postDataJSON();
      assert.equal(version, 2);
      calls.push(command);
    },
    async init(page) {
      const observe = (url) => {
        if (/elevenlabs/i.test(new URL(url).hostname)) providers.push('external');
      };
      page.on('request', (r) => observe(r.url()));
      page.on('websocket', (socket) => observe(socket.url()));
      await page.addInitScript(() => {
        const attempts = (window.mediaAttempts = []);
        const reject = (what) => () => {
          attempts.push(what);
          throw Error(what);
        };
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: reject('microfone') });
        if (window.speechSynthesis)
          Object.defineProperty(window.speechSynthesis, 'speak', { value: reject('síntese') });
        Object.defineProperty(HTMLAudioElement.prototype, 'play', { value: reject('reprodução') });
        if (window.AudioBufferSourceNode)
          Object.defineProperty(AudioBufferSourceNode.prototype, 'start', { value: reject('Web Audio') });
      });
    },
  };
}
async function assertText(app, f) {
  assert.deepEqual(await app.page.evaluate(() => window.mediaAttempts), []);
  assert.deepEqual(f.providers, []);
  assert.ok(
    !f.calls.some(
      (c) =>
        ['listen', 'speak'].includes(c.kind) ||
        c.via === 'voice' ||
        c.action === 'private' ||
        ['audio', 'replay', 'interrupted'].includes(c.step),
    ),
  );
  assert.equal(await app.panel.locator('audio,video').count(), 0);
  assert.equal(
    await app.panel.getByRole('button', { name: /voz|ouvir|microfone|falar|silenciar|ler em voz/i }).count(),
    0,
  );
}
module.exports = { setup, cmd, waitFor, pause, assertText };
