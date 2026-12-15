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
import { firstFrame, offerDaily } from './dailyDelivery';
import { onMeetingRequested } from '@/lib/microphone';
import { preferences, storePreferences, type Preferences } from './preferences';
import { useLogisticsCycle } from '@/contexts/LogisticsCycleProvider';
import { screenFor, destinationPath } from './routes';
import { useSurface } from './useSurface';
import type { Orbit } from './Orb';

export interface AssistantProps {
  owner: string;
  session: string | null;
  org: string | null;
  post: AssistantFetch;
  meeting: boolean;
}
export type Panel = 'compact' | 'welcome' | 'chat' | 'options' | 'history' | 'edit';
type Pending = 'idle' | 'loading' | 'saving' | 'verifying' | 'thinking';
type RecordItem = { label: string; context: string; asOf: string };
type Sent = { proposalId: string; context: string; turnId: string };
type Task = {
  command: Command;
  context?: string;
  ask?: string;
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
  const [preferenceNotice, setPreferenceNotice] = useState('');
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
  const offered = useRef(false);
  const reception = useRef<AbortController>(undefined);
  const automatic = useRef<Answer>(undefined);
  const mounted = useRef(false);
  const inFront = useRef(active);

  const generation = useRef(0);

  const cache = useRef(new Set<string>());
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
  const reset = useCallback((message = '') => {
    stopWork();
    sending.current = undefined;
    automatic.current = undefined;
    change(undefined);
    setProblem(message);
    setQuestion('');
    setLine('');
    setVeiled(false);
    lastTask.current = undefined;
    setHistory([]);
    setUpdate('');
    setMode((current) => (current === 'compact' ? current : 'chat'));
  }, []);
  function modify(patch: Partial<Preferences>) {
    const next = { ...options, ...patch };
    setOptions(next);
    setPreferenceNotice(storePreferences(owner, next) ? '' : 'As preferências vão valer só nesta aba.');
  }
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
      reception.current?.abort();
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
    const { command, ask } = task;
    const confirm = command.kind === 'confirm',
      verify = command.kind === 'verify';
    if (sending.current && !verify) return;
    offered.current = true;
    reception.current?.abort();
    const current = latest.current;
    const context =
      task.context ?? (command.kind === 'daily' && command.step === 'summary' ? undefined : current?.context);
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
    const tx = generation.current;
    const ctrl = new AbortController();
    request.current = ctrl;
    const stale = () => !mounted.current || tx !== generation.current || ctrl.signal.aborted;
    const turn = crypto.randomUUID();
    if (confirm) sending.current = { turnId: turn, context: context!, proposalId: command.proposalId };
    lastTask.current = verify || confirm ? undefined : { ...task, context };
    const opening = command.kind === 'daily' && command.step === 'open';
    if (!opening) setMode('chat');
    if (ask !== undefined) setQuestion(ask);
    else if (command.kind !== 'confirm' && command.kind !== 'verify') setQuestion('');
    setLine('');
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
        if (current?.card?.type === 'daily') change(undefined);
        const path = destinationPath(next.destination);
        if (!path) throw new RequestFault('contract');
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
      if (opening) setMode('chat');
      // Never display an unverified protected frame, even if the network reordered calls.
      if (next.card && next.context) await api.check(next.context, ctrl.signal);
      if (stale()) return;
      if (sending.current) sending.current = undefined;
      if (next.status === 'created' && next.card?.type === 'receipt') void invalidate(next.card.eventId);
      clearTimeout(loadingTimer);
      request.current = undefined;
      setPending('idle');

      change(next);
      remember(next);
      setVeiled(false);
      setRevision((r) => r + 1);
      lastTask.current = undefined;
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
      if (opening) setMode('chat');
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
  function daily(step: 'summary' | 'open' | 'explain', index?: number) {
    if (index !== undefined && index !== 0 && index !== 1) return;
    send({ kind: 'daily', step, index, regional: options.regional, neutral: options.neutral });
  }
  function send(command: Command, ask?: string) {
    void go.current({ command, ask });
  }
  function say(s: string) {
    const text = s.trim();
    if (!text || sending.current || text.length > 700) return;
    const answer = latest.current;
    if (
      answer?.status === 'review' &&
      answer.card?.type === 'draft' &&
      answer.card.draft.proposalId &&
      confirms(text)
    ) {
      send(
        { kind: 'confirm', via: 'keyboard', phrase: text, proposalId: answer.card.draft.proposalId },
        text,
      );
      return;
    }
    if (answer?.card?.type === 'receipt' && /^(?:sim|abre|pode abrir)[!.]?$/i.test(text)) {
      send({ kind: 'action', action: 'open' }, text);
      return;
    }
    send({ kind: 'say', via: 'keyboard', text }, text);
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
    offered.current = true;
    reception.current?.abort();
    if (mode === 'compact' && latest.current?.context) setVeiled(true);
    setMode(panel);
  }
  const minimize = useCallback(() => {
    if (!sending.current) stopWork();
    if (latest.current?.context) setVeiled(true);
    setMode('compact');
  }, []);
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
    setMode('compact');
  }
  function interrupt() {
    if (!sending.current) stopWork();
  }
  function editMessage(text: string) {
    setLine(text.slice(0, 700));
    open('chat');
  }
  // Eligibility belongs to a portal entry, not to a session or a timer at midnight.
  useLayoutEffect(() => {
    if (!screen.portal) {
      offered.current = false;
      reception.current?.abort();
    }
    if (mode === 'welcome' && (!screen.portal || meeting || !screen.focused)) minimize();
  }, [screen.portal, screen.focused, mode, meeting, minimize]);
  useEffect(() => {
    if (
      !session ||
      !screen.portal ||
      !visible ||
      !screen.focused ||
      mode !== 'compact' ||
      offered.current ||
      meeting ||
      sending.current ||
      request.current ||
      latest.current?.card?.type === 'draft'
    )
      return;
    const ctrl = new AbortController();
    reception.current = ctrl;
    const stop = () => {
      offered.current = true;
      ctrl.abort();
    };
    const cancelMeeting = onMeetingRequested(stop);
    const frame = requestAnimationFrame(() => {
      if (ctrl.signal.aborted) return;
      offered.current = true;
      void offerDaily(
        owner,
        api,
        options,
        ctrl.signal,
        () =>
          mounted.current &&
          !inFront.current &&
          !request.current &&
          !sending.current &&
          route.current.pathname.replace(/\/+$/, '') === '/portal',
        (item) => {
          automatic.current = item;
          change(item);
          setVeiled(false);
          setLine('');
          setQuestion('');
          setProblem('');
          setUpdate('');
          lastTask.current = undefined;
          setMode('welcome');
        },
      ).catch(() => {
        /* fail closed. The manual capsule stays available. */
      });
    });
    window.addEventListener('pointerdown', stop, true);
    window.addEventListener('keydown', stop, true);
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('blur', stop);
    return () => {
      ctrl.abort();
      cancelMeeting();
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', stop, true);
      window.removeEventListener('keydown', stop, true);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('blur', stop);
    };
  }, [api, owner, session, visible, screen.focused, screen.portal, mode, meeting, options]);
  useEffect(() => {
    if (mode !== 'welcome' || !visible || meeting || !reply || reply !== automatic.current) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (
          document.hidden ||
          !document.hasFocus() ||
          !inFront.current ||
          latest.current !== reply ||
          !document.querySelector('[data-fenasoja-ai][data-mode="welcome"]') ||
          !firstFrame(reply.turnId)
        )
          return;
        if (reply.context) void api.mark('presented', reply.context).catch(() => false);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [mode, visible, reply, meeting, api]);
  useEffect(() => {
    if (mode !== 'welcome' || !visible) return;
    const panel = document.querySelector('[data-fenasoja-ai]');
    let timer: ReturnType<typeof setTimeout>;
    const hold = () => clearTimeout(timer);
    const arm = () => {
      hold();
      if (pending !== 'idle' || panel?.matches(':focus-within,:hover')) return;
      // A complex report stays available until dismissed or work resumes.
      if (reply?.card?.type === 'daily' && reply.card.sections.length > 1) return;
      timer = setTimeout(minimize, 32000);
    };
    const outside = (e: Event) => {
      if (e.target instanceof Node && !panel?.contains(e.target)) minimize();
      else hold();
    };
    arm();
    panel?.addEventListener('pointerenter', hold);
    panel?.addEventListener('pointerleave', arm);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    document.addEventListener('wheel', outside, { passive: true });
    const release = onMeetingRequested(minimize);
    return () => {
      release();
      hold();
      panel?.removeEventListener('pointerenter', hold);
      panel?.removeEventListener('pointerleave', arm);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      document.removeEventListener('wheel', outside);
    };
  }, [mode, visible, pending, reply, minimize]);
  useLayoutEffect(() => {
    if (!visible) {
      if (!sending.current) stopWork();
      if (latest.current?.context) setVeiled(true);
      if (mode === 'welcome') setMode('compact');
    }
  }, [visible, mode]);
  // A hidden tab, refresh or late answer never restores a card without a fresh check.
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
    const timer = setInterval(check, 20000);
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
  }, [reply?.context, active, api, queryClient, veiled, revision, reset]);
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
  const phase: Orbit =
    pending === 'thinking'
      ? 'thinking'
      : pending !== 'idle'
        ? 'loading'
        : problem || ['denied', 'error', 'unavailable', 'expired'].includes(reply?.status ?? '')
          ? 'unavailable'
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
    preferenceNotice,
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
    meeting,
    disabled,
    open,
    minimize,
    close,
    interrupt,
    editMessage,
    say,
    send,
    daily,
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
