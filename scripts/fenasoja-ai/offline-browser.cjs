// Audio QA: no transcripts supplied by the driver. The STT input is the actual
// PCM stream posted by the worklet. All speech stays on the synthetic QA network.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createInterface } = require('node:readline');
const { spawn } = require('node:child_process');
const { launch, open } = require('./browser.cjs');
const { setup, cmd, waitFor, pause } = require('./voice-browser.cjs');
const root = path.resolve(process.env.AI_QA_STUDIO);
const folder = path.join(root, 'live', 'take-1');
fs.mkdirSync(folder, { recursive: true });
const py = spawn(process.env.AI_QA_PYTHON || 'python3', [path.join(__dirname, 'offline-speech.py'), root], {
  stdio: ['pipe', 'pipe', 'inherit'],
});
const lines = createInterface({ input: py.stdout })[Symbol.asyncIterator]();
async function receive() {
  for (;;) {
    const { value, done } = await lines.next();
    if (done) throw Error('Motor offline encerrado');
    if (value.startsWith('{')) return JSON.parse(value);
  }
}
async function speech(command) {
  py.stdin.write(JSON.stringify(command) + '\n');
  return receive();
}
async function record(browser) {
  const f = setup(1);
  const frames = [],
    moments = [],
    dialogue = [],
    packets = [];
  let cdp,
    channel,
    capturing = false,
    opened = false;
  const mark = (label) => moments.push({ time: Date.now(), label });
  const socket = (ws) => {
    assert.equal(new URL(ws.url()).searchParams.get('token'), 'synthetic-audio-disabled-outside-qa');
    channel = ws;
    ws.onMessage((raw) => {
      const m = JSON.parse(raw);
      if (m.message_type !== 'input_audio_chunk') return;
      assert.equal(m.sample_rate, 16000);
      opened = true;
      if (capturing) packets.push(Buffer.from(m.audio_base_64, 'base64'));
    });
    setTimeout(() => ws.send(JSON.stringify({ message_type: 'session_started' })), 120);
  };
  let result;
  const app = await open(browser, {
    ...f,
    socket,
    width: 1200,
    height: 840,
    motion: 'no-preference',
    settings: { greeting: true },
    voice: async (page) => {
      page.on('response', async (r) => {
        if (!r.url().endsWith('/functions/v1/fenasoja-ai') || r.status() !== 200) return;
        const json = await r.json().catch(() => null);
        if (json?.spokenText) result = json;
      });
      cdp = await page.context().newCDPSession(page);
      cdp.on('Page.screencastFrame', ({ metadata, data, sessionId }) => {
        void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
        const time = Math.round(metadata.timestamp * 1000);
        if (frames.length && time - frames.at(-1).time < 54) return;
        const filename = 'frame' + String(frames.length).padStart(5, '0') + '.jpg';
        frames.push({ filename, time });
        fs.writeFileSync(path.join(folder, filename), Buffer.from(data, 'base64'));
      });
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 91, maxWidth: 1200, maxHeight: 840 });
      await f.voice(page);
      await page.exposeFunction('renderOffline', async (phrase) => {
        const wave = await speech({ say: phrase });
        dialogue.push({ key: wave.key, text: phrase, ms: wave.ms });
        console.log('AI', phrase);
        return wave;
      });
      await page.addInitScript(() => {
        const qa = window.qa;
        qa.log = [];
        const decode = (ctx, wave) =>
          ctx.decodeAudioData(Uint8Array.from(atob(wave.wav), (c) => c.charCodeAt(0)).buffer);
        let output, source;
        const engine = window.speechSynthesis;
        engine.speak = async function (u) {
          this.speaking = true;
          output ||= new AudioContext();
          await output.resume();
          const wave = await window.renderOffline(u.text);
          if (!this.speaking) return;
          source = output.createBufferSource();
          source.buffer = await decode(output, wave);
          source.connect(output.destination);
          source.onended = () => {
            this.speaking = false;
            u.onend?.();
          };
          qa.log.push({ at: Date.now(), key: wave.key });
          u.onstart?.();
          source.start();
        };
        engine.cancel = function () {
          this.speaking = false;
          source?.stop();
          qa.log.push({ at: Date.now(), key: 'cancel' });
        };
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
          configurable: true,
          value: async () => {
            const input = new AudioContext();
            await input.resume();
            const dest = input.createMediaStreamDestination();
            const track = dest.stream.getAudioTracks()[0];
            track.getSettings = () => ({ echoCancellation: true });
            const stop = track.stop.bind(track);
            track.stop = () => {
              stop();
              void input.close();
            };
            qa.say = async (wave) => {
              const node = input.createBufferSource();
              node.buffer = await decode(input, wave);
              node.connect(dest);
              const end = new Promise((resolve) => (node.onended = () => resolve()));
              qa.log.push({ at: Date.now(), key: wave.key });
              node.start();
              await end;
            };
            return dest.stream;
          },
        });
      });
    },
  });
  const { page, panel, context } = app;
  let turn = 0;
  async function heard() {
    await page.waitForFunction(
      (n) => window.qa.log.filter((v) => v.key.startsWith('ai-')).length >= n,
      ++turn,
      { timeout: 19000 },
    );
    await page.waitForFunction(() => !speechSynthesis.speaking, null, { timeout: 41000 });
    await pause(750);
    return result;
  }
  async function say(key) {
    const wave = await speech({ play: key });
    packets.length = 0;
    capturing = true;
    await pause(180);
    await page.evaluate((w) => window.qa.say(w), wave);
    await pause(350);
    capturing = false;
    const audio = Buffer.concat(packets);
    assert.ok(audio.length >= wave.ms * 29, 'Captura interrompida');
    const recognized = await speech({ pcm: audio.toString('base64') });
    assert.ok(recognized.text);
    console.log('Pessoa', recognized.ms, recognized.text);
    dialogue.push({ key: wave.key, text: recognized.text, ms: wave.ms, asrMs: recognized.ms });
    channel.send(JSON.stringify({ message_type: 'committed_transcript', text: recognized.text }));
    if (key !== 'abrir') return heard();
  }
  try {
    await panel.waitFor({ state: 'visible', timeout: 74000 });
    mark('portal');
    await heard();
    await cmd(app, 'Conversar por voz').click();
    await pause(700);
    await cmd(app, 'Ativar microfone').click();
    await waitFor(() => opened, 'Sem fluxo de áudio');
    assert.equal((await say('dia')).card.total, 2);
    const next = await say('amanha');
    if (next?.card?.total !== 1) await say('quando');
    assert.equal(result.card?.total, 1);
    await say('marcar');
    for (const name of ['Fabiano Soltes', 'Jason Drey']) {
      if (result.text.includes(name) && /grafia/.test(result.text)) {
        assert.equal(result.card.choices.length, 1);
        assert.ok(result.card.choices[0].startsWith(name));
        await say('pessoa');
      }
    }
    if (/qual dia|qual a data/i.test(result.text)) await say('data');
    assert.match(result.text, /título/);
    await say('titulo');
    assert.match(result.text, /uma hora inteira/);
    await say('fim');
    assert.equal(result.status, 'review');
    let draft = result.card.draft;
    if (draft.title.toLowerCase() !== 'alinhamento de infraestrutura') {
      await say('nome');
      draft = result.card.draft;
    }
    const date = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', {
      timeZone: 'America/Sao_Paulo',
    });
    assert.equal(result.status, 'review');
    assert.deepEqual(
      [
        draft.title.toLowerCase(),
        draft.date,
        draft.start,
        draft.end,
        draft.place,
        ...draft.people,
        ...draft.units,
      ],
      [
        'alinhamento de infraestrutura',
        date,
        '15:30',
        '16:30',
        'Casa Fenasoja',
        'Fabiano Soltes',
        'Jason Drey',
        'Comissão Central',
      ],
    );
    assert.equal((await say('confirma')).status, 'created');
    const eventId = result.card.eventId;
    await say('abrir');
    await page.waitForURL(/cronograma-eventos\?event=/, { timeout: 8500 });
    assert.ok(page.url().endsWith(eventId));
    await pause(3500);
    const body = (await page.locator('body').innerText()).toLowerCase();
    for (const value of [
      'alinhamento de infraestrutura',
      'fabiano soltes',
      'jason drey',
      'comissão central',
      '15:30',
      '16:30',
    ])
      assert.ok(body.includes(value), value);
    assert.equal(f.calls.filter((x) => x.kind === 'confirm').length, 1);
    assert.deepEqual(app.errors, []);
    console.log(
      'OK • áudio capturado, transcrição offline, confirmação única, evento e vínculos verificados.',
    );
  } finally {
    mark('end');
    await cdp.send('Page.stopScreencast');
    const spoken = await page.evaluate(() => window.qa.log);
    fs.writeFileSync(path.join(folder, 'timing.json'), JSON.stringify({ frames, moments, spoken, dialogue }));
    await context.close();
  }
}
(async () => {
  try {
    assert.ok((await receive()).ready);
    const b = await launch('chrome', [
      '--autoplay-policy=no-user-gesture-required',
      '--enable-unsafe-swiftshader',
    ]);
    try {
      await record(b);
    } finally {
      await b.close();
    }
  } finally {
    py.stdin.end();
    const timeout = setTimeout(() => py.kill(), 5000);
    timeout.unref();
    py.once('exit', () => clearTimeout(timeout));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
