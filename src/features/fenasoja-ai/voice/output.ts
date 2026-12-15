import { RequestFault, type Answer, type Transport } from '../transport';
import type { Levels } from '../Orb';

const interrupted = () => new DOMException('Interrompido', 'AbortError');
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(interrupted());
      return;
    }
    const done = () => {
      signal.removeEventListener('abort', cancel);
      resolve();
    };
    const timer = setTimeout(done, ms);
    const cancel = () => {
      clearTimeout(timer);
      reject(interrupted());
    };
    signal.addEventListener('abort', cancel, { once: true });
  });
async function deviceVoice(signal: AbortSignal) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  const native = () =>
    window.speechSynthesis.getVoices().find((v) => v.localService && /^pt[-_]BR$/i.test(v.lang));
  let voice = native();
  for (let i = 0; i < 7 && !voice; i++) {
    await wait(60, signal);
    voice = native();
  }
  return voice;
}
async function local(text: string, speed: number, signal: AbortSignal, start: () => void) {
  const voice = await deviceVoice(signal);
  if (signal.aborted) throw interrupted();
  if (!voice || speechSynthesis.speaking) throw new RequestFault('unavailable');
  return new Promise<void>((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = 'pt-BR';
    u.rate = speed;
    const finish = (err?: unknown) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      u.onstart = u.onend = u.onerror = null;
      if (err) reject(err);
      else resolve();
    };
    const stop = () => {
      finish(interrupted());
      speechSynthesis.cancel();
    };
    const timer = setTimeout(() => {
      finish(new RequestFault('unavailable'));
      speechSynthesis.cancel();
    }, 55000);
    u.onend = () => finish();
    u.onstart = start;
    u.onerror = () => finish(new RequestFault('unavailable'));
    signal.addEventListener('abort', stop, { once: true });
    speechSynthesis.speak(u);
  });
}
export async function playStream(
  stream: ReadableStream<Uint8Array>,
  audio: AudioContext,
  levels: Levels,
  speed: number,
  signal: AbortSignal,
  started: () => void,
) {
  const reader = stream.getReader();
  const sources = new Set<AudioBufferSourceNode>();
  const output = audio.createAnalyser();
  output.fftSize = 512;
  output.connect(audio.destination);
  const samples = new Float32Array(output.fftSize);
  let raf = 0,
    first = true;
  function measure() {
    output.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const value of samples) sum += value * value;
    levels.output = Math.min(1, Math.sqrt(sum / samples.length) * 6);
    if (!signal.aborted) raf = requestAnimationFrame(measure);
  }
  const stop = () => {
    cancelAnimationFrame(raf);
    for (const source of sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    sources.clear();
    output.disconnect();
    levels.output = 0;
    void reader.cancel().catch(() => {});
  };
  if (signal.aborted) {
    stop();
    throw interrupted();
  }
  signal.addEventListener('abort', stop, { once: true });
  let odd = -1,
    next = 0;
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      if (signal.aborted) throw interrupted();
      let chunk = value;
      if (odd !== -1) {
        chunk = new Uint8Array(1 + value.length);
        chunk[0] = odd;
        chunk.set(value, 1);
        odd = -1;
      }
      if (chunk.byteLength % 2) odd = chunk[chunk.length - 1];
      const count = Math.floor(chunk.byteLength / 2);
      if (!count) continue;
      const data = new DataView(chunk.buffer, chunk.byteOffset, count * 2);
      const buffer = audio.createBuffer(1, count, 24000);
      const pcm = buffer.getChannelData(0);
      for (let i = 0; i < count; i++) pcm[i] = data.getInt16(i * 2, true) / 32768;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = speed;
      sources.add(source);
      source.connect(output);
      source.onended = () => {
        source.disconnect();
        sources.delete(source);
      };
      next = Math.max(audio.currentTime + (first ? 0.035 : 0.005), next);
      source.start(next);
      next += buffer.duration / speed;
      if (first) {
        first = false;
        started();
        measure();
      }
      while (next - audio.currentTime > 2) await wait(80, signal);
    }
    if (signal.aborted) throw interrupted();
    if (first || odd !== -1) throw new RequestFault('unavailable');
    while (sources.size) await wait(25, signal);
  } finally {
    signal.removeEventListener('abort', stop);
    stop();
  }
}
export async function speakAnswer(
  api: Transport,
  item: Answer,
  readPrivate: boolean,
  speed: number,
  levels: Levels,
  audio: AudioContext,
  signal: AbortSignal,
  onStart: () => void,
) {
  let began = false;
  const started = () => {
    began = true;
    onStart();
  };
  if (signal.aborted) throw interrupted();
  // A speech ticket only represents the approved phrase. A private reading is never sent.
  if (item.ticket && !readPrivate) {
    try {
      const stream = await api.speak(item, signal);
      await playStream(stream, audio, levels, speed, signal, started);
      return;
    } catch (e) {
      if (
        signal.aborted ||
        began ||
        (e instanceof RequestFault && ['scope', 'disabled', 'quota', 'contract'].includes(e.reason))
      )
        throw e;
    }
  }
  if (!readPrivate && item.card?.type === 'daily' && item.card.voiceLabel === 'Voz sintética Soltis')
    throw new RequestFault('unavailable');
  await local(readPrivate && item.localReading ? item.localReading : item.spokenText, speed, signal, started);
}
