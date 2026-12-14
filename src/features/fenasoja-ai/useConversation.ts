import { useCallback, useRef, useState, useMemo, useEffect, useLayoutEffect } from 'react';
import { useNavigate, useLocation } from '@/lib/app-router';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateInstitutionalAgendas } from '@/lib/institutional-agenda-cache';
import {
  transport,
  confirms,
  RequestFault,
  networkMessage,
  type Answer,
  type AssistantFetch,
  type Command,
} from './transport';
import { oncePerSession, preferences, storePreferences, type Preferences } from './preferences';
import { useLogisticsCycle } from '@/contexts/LogisticsCycleProvider';
import { screenFor, destinationPath } from './routes';
import { useSurface } from './useSurface';
import { useVoice } from './voice/useVoice';
import type { Heard } from './voice/turns';
import type { Orbit } from './Orb';

export interface AssistantProps {
  owner: string;
  session: string | null;
  org: string | null;
  post: AssistantFetch;
  meeting: boolean;
}
export type Panel = 'compact' | 'welcome' | 'chat' | 'options' | 'history' | 'edit' | 'consent';
type Pending = 'idle' | 'loading' | 'saving' | 'verifying' | 'thinking';
type RecordItem = { label: string; context: string; asOf: string };
type Sent = { proposalId: string; context: string; turnId: string };
type Task = {
  command: Command;
  context?: string;
  ask?: string;
  hello?: boolean;
  read?: boolean;
  quiet?: boolean;
};
const scopeMessage = 'A consulta venceu ou o acesso mudou. Consulta de novo para conferir os dados atuais.';
const isScope = (e: unknown) => e instanceof RequestFault && e.reason === 'scope';
const safeLabel = (item: Answer) => {
  switch (item.card?.type) {
    case 'agenda':
      return 'Agenda';
    case 'progress':
      return 'Indicadores comerciais';
    case 'lot':
      return 'Mapa Comercial';
    case 'receipt':
      return 'Evento criado';
    case 'source':
      return 'História da Fenasoja';
    case 'venue':
      return 'Restaurante e Arena';
    default:
      return 'Consulta do sistema';
  }
};
export function useConversation({ owner, session, org, post, meeting }: AssistantProps) {
  const navigate = useNavigate();
  const { cycleYear, setCycleYear } = useLogisticsCycle();
  const queryClient = useQueryClient();
  const { pathname, search } = useLocation();
  const route = useRef({ pathname, search });
  useLayoutEffect(() => {
    route.current = { pathname, search };
  }, [pathname, search]);
  const api = useMemo(
    () =>
      transport(post, org, () => ({
        ...screenFor(route.current.pathname, route.current.search),
        logisticsYear: cycleYear,
      })),
    [post, org, cycleYear],
  );
  const screen = useSurface(pathname);
  const [options, setOptions] = useState(() => preferences(owner));
  const [muted, setMuted] = useState(() => options.silent || options.textOnly);
  const [privateRead, setPrivateRead] = useState(false);
  const [mode, setMode] = useState<Panel>('compact');
  const [line, setLine] = useState('');
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<Answer>();
  const [pending, setPending] = useState<Pending>('idle');
  const [problem, setProblem] = useState('');
  const [history, setHistory] = useState<RecordItem[]>([]);
  const [veiled, setVeiled] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [update, setUpdate] = useState('');
  const [revision, setRevision] = useState(0);
  const visible = screen.visible && !disabled;
  const active = visible && mode !== 'compact';
  const sending = useRef<Sent>(undefined);
  const latest = useRef<Answer>(undefined);
  const request = useRef<AbortController>(undefined);
  const lastTask = useRef<Task>(undefined);
  const lastUsed = useRef(false);
  const mounted = useRef(false);
  const inFront = useRef(active);
  const sessionVoice = useRef(false);
  const approved = useRef(false);
  const pressToTalk = useRef(false);
  const interacted = useRef(false);
  const generation = useRef(0);
  const initialized = useRef(false);

  const cache = useRef(new Set<string>());
  const voice = useVoice({
    api,
    options,
    meeting,
    visible: active,
    current: () => latest.current,
    final: heard,
    interrupted: () => {
      if (!sending.current) stopWork();
    },
    expired: () => reset(scopeMessage),
  });
  useLayoutEffect(() => {
    inFront.current = active;
  }, [active]);
  function change(next: Answer | undefined) {
    latest.current = next;
    setReply(next);
  }
  function stopWork() {
    generation.current++;
    request.current?.abort();
    request.current = undefined;
    setPending('idle');
  }
  const { pause } = voice;
  const reset = useCallback(
    (message = '') => {
      stopWork();
      pause();
      sending.current = undefined;
      sessionVoice.current = false;
      approved.current = false;
      pressToTalk.current = false;
      change(undefined);
      setProblem(message);
      setQuestion('');
      setLine('');
      setVeiled(false);
      lastTask.current = undefined;
      setHistory([]);
      setUpdate('');
      setPrivateRead(false);
      setMode((current) => (current === 'compact' ? current : 'chat'));
    },
    [pause],
  );
  function modify(patch: Partial<Preferences>) {
    const next = { ...options, ...patch };
    if (patch.textOnly || patch.silent) next.handsFree = false;
    if (patch.textOnly || patch.silent) {
      voice.pause();
      setMuted(true);
    }
    if (patch.textOnly) setPrivateRead(false);
    if ((patch.silent === false && !next.textOnly) || (patch.textOnly === false && !next.silent))
      setMuted(false);
    setOptions(next);
    if (!storePreferences(owner, next)) voice.setNotice('As preferências vão valer só nesta aba.');
  }
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);
  const go = useRef<(task: Task) => Promise<void>>(async () => {});
  useLayoutEffect(() => {
    go.current = run;
  });
  async function invalidate(id: string) {
    if (cache.current.has(id)) return;
    cache.current.add(id);
    setUpdate('Atualizando as agendas…');
    try {
      await invalidateInstitutionalAgendas(queryClient, org);
      if (mounted.current) setUpdate('');
    } catch {
      cache.current.delete(id);
      if (mounted.current) setUpdate('Evento salvo. Falta atualizar as agendas.');
    }
  }
  function remember(item: Answer) {
    if (!item.context || !item.card || ['draft', 'choice'].includes(item.card.type)) return;
    const record = { label: safeLabel(item), asOf: item.asOf, context: item.context };
    setHistory((prev) => [record, ...prev.filter((r) => r.context !== record.context)].slice(0, 12));
  }
  async function run(task: Task) {
    const { command, ask, hello, read, quiet } = task;
    const confirm = command.kind === 'confirm',
      verify = command.kind === 'verify';
    if (sending.current && !verify) return;
    if (!hello) interacted.current = true;
    const current = latest.current;
    const context = task.context ?? (hello ? undefined : current?.context);
    if (
      confirm &&
      (!context ||
        current?.status !== 'review' ||
        current.card?.type !== 'draft' ||
        current.card.draft.proposalId !== command.proposalId)
    )
      return;
    if (verify && (!sending.current || request.current)) return;
    stopWork();
    voice.releaseOutput();
    voice.reset();
    voice.setNotice('');
    const tx = generation.current;
    const ctrl = new AbortController();
    request.current = ctrl;
    const stale = () => !mounted.current || tx !== generation.current || ctrl.signal.aborted;
    const turn = crypto.randomUUID();
    if (confirm) sending.current = { turnId: turn, context: context!, proposalId: command.proposalId };
    lastTask.current = hello || verify || confirm ? undefined : { ...task, context };
    if (!hello) setMode('chat');
    if (ask !== undefined) setQuestion(ask);
    else if (command.kind !== 'confirm' && command.kind !== 'verify') setQuestion('');
    if (!hello) setLine('');
    setProblem('');
    setUpdate('');
    setPending(verify ? 'verifying' : confirm ? 'saving' : command.kind === 'say' ? 'thinking' : 'loading');
    const loadingTimer = setTimeout(() => {
      if (!stale() && command.kind === 'say') setPending('loading');
    }, 390);
    try {
      let next: Answer;
      try {
        next = await api.send(command, context, ctrl.signal, turn);
        if (confirm && next.status === 'error') throw new RequestFault('network');
      } catch (e) {
        if (stale() || !confirm || isScope(e) || !sending.current) throw e;
        setPending('verifying');
        next = await api.send(
          { kind: 'verify', proposalId: sending.current.proposalId },
          sending.current.context,
          ctrl.signal,
          crypto.randomUUID(),
        );
      }
      if (stale()) return;
      if (next.status === 'expired') {
        reset(scopeMessage);
        return;
      }
      if (next.status === 'error') throw new RequestFault('network');
      if (next.destination) {
        const path = destinationPath(next.destination);
        if (!path) throw new RequestFault('contract');
        voice.pause();
        setMode('compact');
        if (
          next.destination.kind === 'module' &&
          next.destination.slug === 'logistica' &&
          next.destination.year
        )
          setCycleYear(next.destination.year);
        navigate(path);
        return;
      }
      // Never display an unverified protected frame, even if the network reordered calls.
      if (next.card && next.context) await api.check(next.context, ctrl.signal);
      if (stale()) return;
      if (sending.current) sending.current = undefined;
      if (next.status === 'created' && next.card?.type === 'receipt') void invalidate(next.card.eventId);
      if (!next.voice) voice.pause();
      clearTimeout(loadingTimer);
      request.current = undefined;
      setPending('idle');
      if (hello && interacted.current) return;
      change(next);
      remember(next);
      setVeiled(false);
      setRevision((r) => r + 1);
      lastTask.current = undefined;
      const play =
        !quiet &&
        !document.hidden &&
        inFront.current &&
        next.voice &&
        !options.textOnly &&
        (read ||
          (!muted && (hello ? options.greeting && !options.silent : sessionVoice.current || voice.active)));
      if (play) await voice.speak(next, !!next.localReading && (read || privateRead));
      if (
        !stale() &&
        hello &&
        options.handsFree &&
        !options.silent &&
        !options.textOnly &&
        !interacted.current &&
        inFront.current
      ) {
        setMode('chat');
        void voice.listen(true);
      }
    } catch (e) {
      if (stale()) return;
      if (isScope(e)) {
        reset(scopeMessage);
        return;
      }
      if (e instanceof RequestFault && e.reason === 'disabled') {
        reset();
        setDisabled(true);
        return;
      }
      if (sending.current) {
        setProblem('Ainda não consegui verificar o cadastro. Vou consultar a mesma operação.');
        setVeiled(true);
        return;
      }
      if (hello) {
        change(undefined);
        setProblem(networkMessage);
        return;
      }
      setProblem(
        e instanceof RequestFault && e.reason === 'quota'
          ? 'Atingi o limite de consultas. Tenta novamente mais tarde.'
          : networkMessage,
      );
    } finally {
      clearTimeout(loadingTimer);
      if (!stale()) {
        request.current = undefined;
        setPending('idle');
      }
    }
  }
  function send(command: Command, ask?: string) {
    void go.current({ command, ask });
  }
  function say(s: string, via: 'keyboard' | 'voice' = 'keyboard', clean = true) {
    const text = s.trim();
    if (!text || sending.current) return;
    if (text.length > 700) {
      voice.releaseMic();
      setLine(text.slice(0, 700));
      setProblem('A fala ficou longa. Revê a transcrição antes de enviar.');
      return;
    }
    const answer = latest.current;
    if (
      answer?.status === 'review' &&
      answer.card?.type === 'draft' &&
      answer.card.draft.proposalId &&
      confirms(text)
    ) {
      if (!clean) {
        voice.setNotice('Interrompi a fala. Para confirmar, diz “pode criar” mais uma vez.');
        return;
      }
      send({ kind: 'confirm', via, phrase: text, proposalId: answer.card.draft.proposalId }, text);
      return;
    }
    if (
      answer?.localReading &&
      /^(?:sim|pode ler|leia|le os valores|lê os valores|sim,? pode ler)[!.]?$/i.test(text)
    ) {
      if (!clean) {
        voice.setNotice('Para ouvir dados privados, diz “pode ler” depois que eu terminar.');
        return;
      }
      void go.current({ command: { kind: 'action', action: 'private' }, ask: text, read: true });
      return;
    }
    if (answer?.card?.type === 'receipt' && /^(?:sim|abre|pode abrir)[!.]?$/i.test(text)) {
      send({ kind: 'action', action: 'open' }, text);
      return;
    }
    send({ kind: 'say', via, text }, text);
  }
  function heard(h: Heard) {
    if (
      !inFront.current ||
      veiled ||
      document.hidden ||
      h.turn !== latest.current?.turnId ||
      mode === 'edit' ||
      mode === 'options' ||
      mode === 'history' ||
      line.trim()
    )
      return;
    say(h.text, 'voice', h.clean);
  }
  function verify() {
    const op = sending.current;
    if (op) void go.current({ command: { kind: 'verify', proposalId: op.proposalId }, context: op.context });
  }
  function retry() {
    if (sending.current) return verify();
    const task = lastTask.current;
    if (task) void go.current(task);
    else if (!latest.current) send({ kind: 'action', action: 'menu' });
  }
  function open(panel: Panel = 'chat') {
    lastUsed.current = true;
    if (panel !== 'welcome') interacted.current = true;
    if (panel === 'edit' || panel === 'history' || panel === 'options' || panel === 'consent') voice.pause();
    if (mode === 'compact' && latest.current?.context) setVeiled(true);
    setMode(panel);
  }
  const minimize = useCallback(() => {
    if (voice.active) sessionVoice.current = true;
    pause();
    if (!sending.current) stopWork();
    if (latest.current?.context) setVeiled(true);
    setMode('compact');
  }, [voice.active, pause]);
  function close() {
    if (sending.current) {
      minimize();
      return;
    }
    const item = latest.current;
    if (item?.status === 'review' && item.context) {
      const ctrl = new AbortController();
      void api.send({ kind: 'cancel' }, item.context, ctrl.signal, crypto.randomUUID()).catch(() => {});
    }
    reset();
    sessionVoice.current = false;
    setMode('compact');
  }
  function interrupt() {
    voice.releaseOutput();
    if (!sending.current) stopWork();
  }
  function toggleSound() {
    if (muted) {
      setMuted(false);
      sessionVoice.current = true;
      void voice.prime();
    } else {
      setMuted(true);
      sessionVoice.current = false;
      voice.releaseOutput();
    }
  }
  function replay() {
    const item = latest.current;
    if (!item || !item.voice || veiled || meeting || sending.current) return;
    if (mode === 'welcome') interacted.current = true;
    setMuted(false);
    sessionVoice.current = true;
    void voice.speak(item, privateRead && !!item.localReading, true);
  }
  function start(manual = pressToTalk.current) {
    if (meeting || options.textOnly) return;
    if (voice.active) {
      voice.releaseMic();
      return;
    }
    if (!approved.current && !options.handsFree) {
      open('consent');
      return;
    }
    approved.current = true;
    sessionVoice.current = true;
    open('chat');
    setMuted(false);
    void voice.listen(false, manual);
  }
  function consent(manual = false) {
    approved.current = true;
    pressToTalk.current = manual;
    start(manual);
  }
  function type() {
    sessionVoice.current = false;
    voice.pause();
    open('chat');
  }
  function dictate(text: string) {
    voice.pause();
    setLine(text.slice(0, 700));
    open('chat');
  }
  function privateToggle() {
    const next = !privateRead;
    setPrivateRead(next);
    if (!next) voice.releaseOutput();
  }
  function privateOnce() {
    if (!reply?.localReading || meeting) return;
    void voice.prime();
    setMuted(false);
    void go.current({ command: { kind: 'action', action: 'private' }, read: true });
  }
  // The portal's existing hero controls release. Allow dialogs to acquire focus before claiming audio.
  useEffect(() => {
    if (
      !session ||
      !screen.portal ||
      !visible ||
      !screen.focused ||
      mode !== 'compact' ||
      lastUsed.current ||
      initialized.current
    )
      return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void oncePerSession(
        owner,
        session,
        () => !cancelled && document.hasFocus() && !lastUsed.current,
        (returning) => {
          initialized.current = true;
          setMode('welcome');
          void go.current({ hello: true, command: { kind: 'hello', regional: options.regional, returning } });
        },
      );
    }, 310);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, session, screen.focused, screen.portal, owner, mode, options.regional]);
  useEffect(() => {
    if (mode !== 'welcome' || !visible || voice.playback === 'speaking' || voice.active) return;
    const closeOnWork = (event: Event) => {
      const el = event.target;
      if (el instanceof Element && !el.closest('[data-fenasoja-ai]')) minimize();
    };
    const timer = setTimeout(minimize, 16000);
    document.addEventListener('pointerdown', closeOnWork, true);
    document.addEventListener('focusin', closeOnWork, true);
    document.addEventListener('wheel', closeOnWork, { passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', closeOnWork, true);
      document.removeEventListener('focusin', closeOnWork, true);
      document.removeEventListener('wheel', closeOnWork);
    };
  }, [mode, visible, voice.active, voice.playback, minimize]);
  useLayoutEffect(() => {
    if (!visible) {
      if (!sending.current) stopWork();
      if (latest.current?.context) setVeiled(true);
      if (mode === 'welcome') setMode('compact');
    }
  }, [visible, mode]);
  // A hidden tab, refresh or late answer never restores a card without a fresh check.
  const speaking = voice.playback === 'speaking';
  useEffect(() => {
    if (!active || !reply?.context || sending.current) return;
    const ctrl = new AbortController();
    const context = reply.context;
    let checking = false;
    async function check() {
      if (checking || !context || sending.current || request.current || ctrl.signal.aborted) return;
      checking = true;
      try {
        await api.check(context, ctrl.signal);
        if (!ctrl.signal.aborted && context === latest.current?.context) setVeiled(false);
      } catch (e) {
        if (!ctrl.signal.aborted && context === latest.current?.context)
          reset(isScope(e) ? scopeMessage : networkMessage);
      } finally {
        checking = false;
      }
    }
    if (veiled) void check();
    const timer = setInterval(check, speaking || voice.active ? 2500 : 20000);
    const recheck = () => {
      if (!document.hidden && latest.current?.card && !sending.current && !request.current) {
        setVeiled(true);
        void check();
      }
    };
    window.addEventListener('focus', recheck);
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === 'updated' &&
        event.action.type === 'invalidate' &&
        /^(?:my-org-membership|user-capabilities|president-scopes|gastro-context|financial-operational|unit-access|capabilities)$/.test(
          String(event.query.queryKey[0]),
        )
      )
        recheck();
    });
    return () => {
      ctrl.abort();
      clearInterval(timer);
      unsubscribe();
      window.removeEventListener('focus', recheck);
    };
  }, [reply?.context, active, api, queryClient, speaking, voice.active, veiled, revision, reset]);
  useEffect(() => {
    if (!active || !sending.current || pending !== 'idle') return;
    const onOnline = () => verify();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [active, pending, revision]);
  useEffect(() => {
    if (!reply || reply.status !== 'review' || reply.card?.type !== 'draft' || !reply.card.draft.expires)
      return;
    const delay = Math.min(300000, Date.parse(reply.card.draft.expires) - Date.parse(reply.asOf));
    const timer = setTimeout(
      () => {
        if (!sending.current && latest.current === reply)
          reset('A proposta venceu. Prepara a reunião de novo para conferir os dados.');
      },
      Math.max(1000, delay),
    );
    return () => clearTimeout(timer);
  }, [reply, reset]);
  const phase: Orbit = meeting
    ? 'muted'
    : speaking
      ? 'speaking'
      : pending === 'thinking'
        ? 'thinking'
        : pending !== 'idle' || voice.capture === 'connecting' || voice.playback === 'preparing'
          ? 'loading'
          : voice.capture === 'listening' && (!voice.manual || voice.holding)
            ? 'listening'
            : problem || ['denied', 'error', 'unavailable', 'expired'].includes(reply?.status ?? '')
              ? 'muted'
              : reply?.status === 'review'
                ? 'decision'
                : reply?.status === 'created'
                  ? 'done'
                  : 'idle';
  const shown = veiled ? undefined : reply;
  const busy = pending !== 'idle' || !!sending.current;
  return {
    screen,
    mode,
    options,
    modify,
    muted,
    privateRead,
    privateToggle,
    privateOnce,
    question,
    line,
    setLine,
    reply: shown,
    pending,
    phase,
    problem,
    history,
    busy,
    uncertain: !!sending.current,
    update,
    visible,
    veiled,
    revision,
    voice,
    minimizedVoice: sessionVoice.current,
    meeting,
    disabled,
    open,
    minimize,
    close,
    interrupt,
    toggleSound,
    replay,
    start,
    consent,
    type,
    dictate,
    say,
    send,
    retry,
    verify,
    readAgain: (record: RecordItem) => {
      void go.current({ command: { kind: 'refresh' }, context: record.context });
    },
    refresh: () => {
      const c = latest.current?.card;
      if (c?.type === 'receipt') void invalidate(c.eventId);
    },
  };
}
export type Conversation = ReturnType<typeof useConversation>;
