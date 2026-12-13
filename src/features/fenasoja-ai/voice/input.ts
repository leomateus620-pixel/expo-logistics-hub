import { supportsExclusiveCapture, takeMicrophone } from '@/lib/microphone';
import type { Levels } from '../Orb';
import { RequestFault, type Transport } from '../transport';
import { Segments, type Heard, type Source } from './turns';

export const meetingMessage = 'A gravação da reunião está usando o microfone.';
export const textAvailable = 'Tu pode continuar por texto.';
const busy = 'O microfone já está em uso em outra conversa ou reunião.';
const notSupported = 'Este navegador não permite uma conversa por voz segura.';
export function micError(e: unknown) {
  if (e instanceof RequestFault) {
    if (e.reason === 'quota') return 'A voz atingiu o limite de uso. ' + textAvailable;
    if (e.reason === 'scope') return 'A sessão mudou. Abre a assistente de novo.';
    return 'Não consegui conectar a transcrição. ' + textAvailable;
  }
  if (e instanceof Error) {
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError')
      return 'Microfone bloqueado. ' + textAvailable;
    if (e.name === 'NotFoundError') return 'Não encontrei um microfone. ' + textAvailable;
    if (e.name === 'NotReadableError') return busy;
    if ([notSupported, busy].includes(e.message)) return e.message + ' ' + textAvailable;
  }
  return 'A transcrição ficou indisponível. ' + textAvailable;
}
export async function canAutoStart() {
  try {
    return (
      supportsExclusiveCapture() &&
      document.visibilityState === 'visible' &&
      document.hasFocus() &&
      (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state === 'granted'
    );
  } catch {
    return false;
  }
}
export interface InputEvents {
  source: () => Source;
  final: (h: Heard) => void;
  partial: (text: string) => void;
  interrupt: () => void;
  ready: (manual: boolean) => void;
  stopped: (message: string) => void;
}
// No profile data or private vocabulary. Account and place resolution stay on the server.
const terms = [
  'Fenasoja',
  'Expo Rural',
  'Soja Store',
  'Casa Fenasoja',
  'Arvoredo',
  'Comissão Central',
  'Pavilhão',
  'Arena',
  'das quinze às dezesseis',
];
const worklets = new WeakMap<AudioContext, Promise<void>>();
function registerRecorder(audio: AudioContext) {
  const known = worklets.get(audio);
  if (known) return known;
  const loading = audio.audioWorklet
    .addModule(new URL('./recorder.worklet.js', import.meta.url))
    .catch((error) => {
      worklets.delete(audio);
      throw error;
    });
  worklets.set(audio, loading);
  return loading;
}
export class VoiceInput {
  private socket?: WebSocket;
  private release?: () => void;
  private media?: MediaStream;
  private source?: MediaStreamAudioSourceNode;
  private worklet?: AudioWorkletNode;
  private events?: InputEvents;
  private segments?: Segments;
  private aborted = new AbortController();
  private idle?: ReturnType<typeof setTimeout>;
  private sessionTimer?: ReturnType<typeof setTimeout>;
  private muted = false;
  private last?: ArrayBuffer;
  private awaitingCommit = false;
  private boot = false;
  private manual = false;
  private closed = false;
  private frames = 0;
  private silent = 0;
  private speech = false;
  constructor(
    private levels: Levels,
    private api: Transport,
  ) {}
  private touch() {
    clearTimeout(this.idle);
    this.idle = setTimeout(
      () => this.finish('Pausei a escuta por inatividade. Toca no microfone para retomar.'),
      45000,
    );
  }
  private finish(message: string) {
    if (this.closed) return;
    const ev = this.events;
    this.close();
    ev?.stopped(message);
  }
  private transportFault = () => this.finish('A conexão de voz caiu. ' + textAvailable);
  private changed = () => this.finish('O dispositivo de áudio mudou. Retoma a voz quando quiser.');
  private push(bytes: ArrayBuffer, commit: boolean) {
    const ws = this.socket;
    if (!ws || ws.readyState !== WebSocket.OPEN || !this.boot) return;
    if (ws.bufferedAmount > 96000) {
      this.transportFault();
      return;
    }
    try {
      ws.send(
        JSON.stringify({
          message_type: 'input_audio_chunk',
          audio_base_64: btoa(String.fromCharCode(...new Uint8Array(bytes))),
          sample_rate: 16000,
          commit,
        }),
      );
    } catch {
      this.transportFault();
    }
  }
  private packet = ({ data }: { data: { bytes: ArrayBuffer; rms: number } }) => {
    if (this.closed || !this.events || !this.boot || this.muted) return;
    const { bytes, rms } = data;
    this.levels.input = Math.min(1, rms * 9);
    const turn = this.events.source();
    const loud = rms > (turn.clean ? 0.016 : 0.032);
    this.frames = loud ? this.frames + 1 : 0;
    this.silent = loud ? 0 : this.silent + 1;
    if (this.frames >= 2 && !this.speech) {
      this.speech = true;
      this.segments?.start();
      this.events.interrupt();
    }
    if (this.silent >= 7) this.speech = false;
    if (this.manual) {
      if (this.last) this.push(this.last, false);
      this.last = bytes;
    } else this.push(bytes, false);
  };
  private onmessage = (event: MessageEvent) => {
    if (this.closed || !this.events || typeof event.data !== 'string' || event.data.length > 32000) return;
    try {
      const data = JSON.parse(event.data);
      const type = data.message_type;
      if (type === 'session_started') {
        this.socket?.send(JSON.stringify({ message_type: 'update_keyterms', keyterms: terms }));
        this.boot = true;
        this.events.ready(this.manual);
        this.touch();
        return;
      }
      if (type === 'keyterms_update_rejected' || type === 'keyterms_updated') return;
      if (type === 'partial_transcript' || type === 'committed_transcript') {
        if (
          typeof data.text !== 'string' ||
          !this.boot ||
          (this.manual && this.muted && !this.awaitingCommit)
        )
          return;
        if (type === 'committed_transcript') this.awaitingCommit = false;
        if (data.text.trim()) this.touch();
        this.segments?.read(data.text, type === 'committed_transcript');
        return;
      }
      if (/quota|limit|rate/.test(type)) this.finish('A voz atingiu o limite de uso. ' + textAvailable);
      else if (/error|denied|unauthor|invalid|exceeded|closing/.test(type)) this.transportFault();
    } catch {
      this.transportFault();
    }
  };
  async connect(audio: AudioContext, context: string | undefined, events: InputEvents, manual: boolean) {
    this.events = events;
    this.segments = new Segments(events.source, events.partial, events.final);
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !audio.audioWorklet ||
      !supportsExclusiveCapture() ||
      !window.WebSocket
    )
      throw Error(notSupported);
    const release = await takeMicrophone('assistant');
    if (!release) throw Error(busy);
    if (this.closed) {
      release();
      return;
    }
    this.release = release;
    this.idle = setTimeout(
      () => this.finish('A ativação do microfone demorou demais. ' + textAvailable),
      20000,
    );
    const media = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, autoGainControl: true, noiseSuppression: true },
      video: false,
    });
    if (this.closed) {
      media.getTracks().forEach((t) => t.stop());
      return;
    }
    this.media = media;
    const track = media.getAudioTracks()[0];
    if (!track) throw new DOMException('', 'NotFoundError');
    track.onended = this.changed;
    this.manual = manual || track.getSettings?.().echoCancellation !== true;
    if (this.manual) {
      this.muted = true;
      track.enabled = false;
    }
    navigator.mediaDevices.addEventListener?.('devicechange', this.changed);
    window.addEventListener('offline', this.transportFault);
    const [permit] = await Promise.all([
      this.api.listen(context, this.aborted.signal),
      registerRecorder(audio),
    ]);
    if (this.closed) return;
    this.source = audio.createMediaStreamSource(media);
    this.worklet = new AudioWorkletNode(audio, 'fenasoja-input', {
      numberOfInputs: 1,
      numberOfOutputs: 0,
      channelCount: 1,
    });
    this.worklet.port.onmessage = this.packet;
    this.worklet.onprocessorerror = this.transportFault;
    this.source.connect(this.worklet);
    const params = new URLSearchParams({
      model_id: 'scribe_v2_realtime',
      language_code: 'pt',
      token: permit.token!,
      audio_format: 'pcm_16000',
      ...(this.manual
        ? { commit_strategy: 'manual' }
        : { commit_strategy: 'vad', vad_silence_threshold_secs: '0.7', min_speech_duration_ms: '120' }),
    });
    const ws = new WebSocket('wss://api.elevenlabs.io/v1/speech-to-text/realtime?' + params);
    this.socket = ws;
    ws.onmessage = this.onmessage;
    ws.onclose = ws.onerror = this.transportFault;
    this.sessionTimer = setTimeout(
      () => this.finish('A sessão de voz terminou. Toca no microfone para retomar.'),
      Math.max(5, permit.expiresIn! - 3) * 1000,
    );
  }
  // In manual mode keep the track disabled outside a deliberate pointer / keyboard hold.
  hold(down: boolean) {
    if (!this.boot || this.closed || !this.manual || this.muted !== down || (down && this.awaitingCommit))
      return false;
    if (down) {
      this.touch();
      this.events?.interrupt();
      this.frames = 0;
      this.speech = false;
    } else {
      if (this.last) {
        this.awaitingCommit = true;
        this.push(this.last, true);
        this.last = undefined;
      }
      this.levels.input = 0;
    }
    this.muted = !down;
    this.media?.getAudioTracks().forEach((t) => {
      t.enabled = down;
    });
    return down;
  }
  playback(active: boolean) {
    if (this.manual && active) this.hold(false);
  }
  reset() {
    if (this.manual) {
      this.last = undefined;
      this.hold(false);
      this.awaitingCommit = false;
    }
    this.segments?.reset();
    this.frames = 0;
    this.silent = 0;
    this.speech = false;
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.aborted.abort();
    clearTimeout(this.idle);
    clearTimeout(this.sessionTimer);
    this.reset();
    this.levels.input = 0;
    navigator.mediaDevices?.removeEventListener?.('devicechange', this.changed);
    window.removeEventListener('offline', this.transportFault);
    if (this.socket) {
      this.socket.onmessage = null;
      this.socket.onclose = null;
      this.socket.onerror = null;
      this.socket.close();
    }
    this.worklet?.port.close();
    this.source?.disconnect();
    this.worklet?.disconnect();
    this.media?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.release?.();
    this.events = undefined;
  }
}
