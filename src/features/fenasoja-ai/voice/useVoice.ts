import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { onMeetingRequested, otherCaptureActive } from '@/lib/microphone';
import type { Preferences } from '../preferences';
import type { Heard } from './turns';
import type { VoiceInput } from './input';
import { RequestFault, type Answer, type Transport } from '../transport';

interface Params {
  options: Preferences;
  api: Transport;
  meeting: boolean;
  visible: boolean;
  current: () => Answer | undefined;
  final: (message: Heard) => void;
  interrupted: () => void;
  playbackEvent: (event: 'audio' | 'interrupted', item: Answer) => void;
  expired: () => void;
}
const meetingNotice = 'A gravação da reunião está usando o microfone.';
export type Playback = 'quiet' | 'preparing' | 'speaking' | 'blocked';
type Capture = 'off' | 'connecting' | 'listening' | 'paused';
export function useVoice(params: Params) {
  const latest = useRef(params);
  useLayoutEffect(() => {
    latest.current = params;
  });
  const audio = useRef<AudioContext>(undefined);
  const input = useRef<VoiceInput>(undefined);
  const attempt = useRef(0);
  const output = useRef<AbortController>(undefined);
  const levels = useRef({ input: 0, output: 0 }).current;
  const spoken = useRef({ text: '', end: -Infinity });
  const [playback, setPlayback] = useState<Playback>('quiet');
  const [capture, setCapture] = useState<Capture>('off');
  const [partial, setPartial] = useState('');
  const [notice, setNotice] = useState('');
  const [manual, setManual] = useState(false);
  const [holding, setHolding] = useState(false);
  const hold = useCallback((down: boolean) => setHolding(!!input.current?.hold(down)), []);
  const [caption, setCaption] = useState('');
  const releaseOutput = useCallback(() => {
    if (output.current) {
      output.current.abort();
      output.current = undefined;
      spoken.current.end = performance.now();
      input.current?.playback(false);
    }
    levels.output = 0;
    setPlayback('quiet');
    setCaption('');
  }, [levels]);
  const releaseMic = useCallback(() => {
    attempt.current++;
    input.current?.close();
    input.current = undefined;
    levels.input = 0;
    setCapture('off');
    setPartial('');
    setManual(false);
    setHolding(false);
  }, [levels]);
  useEffect(() => {
    if (!holding) return;
    const up = () => hold(false);
    window.addEventListener('blur', up);
    return () => window.removeEventListener('blur', up);
  }, [holding, hold]);
  const pause = useCallback(
    (reason = '') => {
      releaseOutput();
      releaseMic();
      const context = audio.current;
      audio.current = undefined;
      if (context && context.state !== 'closed') void context.close().catch(() => {});
      setNotice(reason);
    },
    [releaseMic, releaseOutput],
  );
  useLayoutEffect(() => () => pause(), [pause]);
  // Keep the activation gesture during a turn. A closed session needs no running audio graph.
  useEffect(() => {
    if (capture !== 'off' || playback === 'preparing' || playback === 'speaking') return;
    const timer = setTimeout(() => {
      const player = audio.current;
      if (input.current || output.current || !player || player.state === 'closed') return;
      audio.current = undefined;
      void player.close().catch(() => {});
    }, 12000);
    return () => clearTimeout(timer);
  }, [capture, playback]);
  useEffect(
    () =>
      onMeetingRequested(() => {
        if (input.current || output.current) pause(meetingNotice);
      }),
    [pause],
  );
  useLayoutEffect(() => {
    if (!params.visible || params.meeting || params.options.textOnly) pause();
  }, [params.visible, params.meeting, params.options.textOnly, pause]);
  useEffect(() => {
    const away = () => {
      if (document.hidden) pause();
    };
    const offline = () => pause('A conexão caiu. Tu pode continuar por texto quando voltar.');
    document.addEventListener('visibilitychange', away);
    window.addEventListener('pagehide', away);
    window.addEventListener('offline', offline);
    return () => {
      document.removeEventListener('visibilitychange', away);
      window.removeEventListener('pagehide', away);
      window.removeEventListener('offline', offline);
    };
  }, [pause]);
  // Called synchronously from the activation gesture, before any network or lazy import.
  const prime = useCallback(async () => {
    try {
      if (document.hidden || latest.current.meeting || !window.AudioContext) return;
      if (!audio.current || audio.current.state === 'closed')
        audio.current = new AudioContext({ latencyHint: 'interactive' });
      const player = audio.current;
      if (player.state !== 'running')
        await Promise.race([player.resume(), new Promise((resolve) => setTimeout(resolve, 750))]);
      if (player.state === 'running' && player === audio.current) return player;
    } catch {
      /* An autoplay restriction never opens the microphone. */
    }
  }, []);
  const speak = useCallback(
    async (item: Answer, privateReading = false, refresh = false) => {
      releaseOutput();
      const { api, options, meeting } = latest.current;
      if (!item.voice || options.textOnly || document.hidden || meeting) return;
      const controller = new AbortController();
      output.current = controller;
      const { signal } = controller;
      const target = privateReading && item.localReading ? item.localReading : item.spokenText;
      setNotice('');
      setPlayback('preparing');
      const interrupted = () => latest.current.playbackEvent('interrupted', item);
      signal.addEventListener('abort', interrupted, { once: true });
      const deadline =
        item.card?.type === 'daily' && !privateReading
          ? setTimeout(() => {
              if (output.current === controller) {
                releaseOutput();
                setPlayback('blocked');
              }
            }, 5000)
          : undefined;
      const timeout = setTimeout(() => {
        if (output.current === controller) {
          releaseOutput();
          setNotice('A leitura demorou demais. O texto está disponível.');
        }
      }, 60000);
      try {
        const [player, { speakAnswer }, busy] = await Promise.all([
          prime(),
          import('./output'),
          input.current ? false : otherCaptureActive(),
        ]);
        if (signal.aborted) return;
        if (busy) {
          pause(meetingNotice);
          return;
        }
        if (!player) {
          setPlayback('blocked');
          return;
        }
        if (item.context && (refresh || privateReading || (!item.ticket && item.card)))
          await api.check(item.context, signal);
        if (signal.aborted || document.hidden || latest.current.current()?.turnId !== item.turnId) return;
        // A replay can outlive the 45s synthesis ticket. After reauthorization use only a local voice.
        const replay =
          refresh && Date.now() - Date.parse(item.asOf) > 40000 ? { ...item, ticket: undefined } : item;
        await speakAnswer(api, replay, privateReading, options.speed, levels, player, signal, () => {
          if (signal.aborted) return;
          clearTimeout(deadline);
          spoken.current = { text: target, end: Infinity };
          input.current?.playback(true);
          setHolding(false);
          setCaption(target);
          latest.current.playbackEvent('audio', item);
          setPlayback('speaking');
        });
      } catch (e) {
        if (signal.aborted) return;
        if (e instanceof RequestFault && e.reason === 'scope') {
          latest.current.expired();
          return;
        }
        setPlayback('blocked');
        setNotice(
          e instanceof RequestFault && e.reason === 'quota'
            ? 'A voz atingiu o limite de uso. Tu pode continuar por texto.'
            : !item.ticket || privateReading
              ? 'Esta resposta precisa de uma voz local em português. Tu pode ler na tela.'
              : 'Não consegui reproduzir o áudio agora.',
        );
      } finally {
        clearTimeout(deadline);
        signal.removeEventListener('abort', interrupted);
        clearTimeout(timeout);
        if (output.current === controller) {
          output.current = undefined;
          spoken.current.end = performance.now();
          input.current?.playback(false);
          setCaption('');
          setPlayback((previous) => (previous === 'blocked' ? 'blocked' : 'quiet'));
        }
      }
    },
    [levels, prime, releaseOutput, pause],
  );
  const listen = useCallback(
    async (automatic = false, manualMode = false) => {
      const { meeting, options, current, api } = latest.current;
      if (meeting || document.hidden || options.textOnly || current()?.voice === false) return;
      releaseMic();
      releaseOutput();
      setNotice('');
      const generation = attempt.current;
      setCapture('connecting');
      const [player, core] = await Promise.all([prime(), import('./input').catch(() => null)]);
      if (attempt.current !== generation || document.hidden) return;
      if (!core || !player) {
        setCapture('off');
        setNotice('Ativa a voz com um toque ou continua por texto.');
        return;
      }
      if (automatic && !(await core.canAutoStart())) {
        if (attempt.current === generation) setCapture('off');
        return;
      }
      if (generation !== attempt.current) return;
      const stream = new core.VoiceInput(levels, api);
      input.current = stream;
      try {
        await stream.connect(
          player,
          current()?.context,
          {
            source: () => ({
              turn: latest.current.current()?.turnId,
              clean: performance.now() - spoken.current.end > 350,
              said: spoken.current.text,
            }),
            partial: setPartial,
            final: (h) => {
              if (attempt.current === generation) latest.current.final(h);
            },
            ready: (manual) => {
              setManual(manual);
              setCapture('listening');
            },
            interrupt: () => {
              releaseOutput();
              latest.current.interrupted();
            },
            stopped: (reason) => {
              if (input.current === stream) {
                releaseMic();
                setNotice(reason);
              }
            },
          },
          manualMode,
        );
      } catch (e) {
        if (generation !== attempt.current) return;
        releaseMic();
        if (e instanceof RequestFault && e.reason === 'scope') {
          latest.current.expired();
          return;
        }
        setNotice(core.micError(e));
      }
    },
    [levels, releaseMic, releaseOutput, prime],
  );
  return {
    prime,
    speak,
    listen,
    pause,
    releaseOutput,
    releaseMic,
    reset: () => {
      setHolding(false);
      input.current?.reset();
    },
    hold,
    holding,
    partial,
    playback,
    capture,
    manual,
    levels,
    caption,
    notice: params.meeting ? meetingNotice : notice,
    setNotice,
    active: !!input.current || capture !== 'off',
  };
}
