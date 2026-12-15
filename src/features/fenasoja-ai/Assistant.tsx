import { createPortal } from 'react-dom';
import { useLocation } from '@/lib/app-router';
import {
  subscribeWorkersLauncherPlacement,
  workersLauncherSlot,
} from '@/components/workersLauncherPlacement';
import { useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  CalendarDays,
  Check,
  ChevronDown,
  CircleStop,
  History,
  Sunrise as SunriseIcon,
  LoaderCircle,
  Maximize2,
  MessageCircle,
  Minimize2,
  Minus,
  RefreshCcw,
  Settings2,
  ShieldAlert,
  X,
} from 'lucide-react';
import symbol from '@/assets/brand/fenasoja-symbol-144.webp';
import { type AssistantProps, useConversation, type Conversation } from './useConversation';
import { Sunrise, Horizon } from './Orb';
import { ActionButton, Tool } from './controls';
import { Replies, ResultCard } from './Cards';
import { DailyCard } from './Daily';
import { useDailyMotion } from './useDailyMotion';
import { EditPanel, HistoryPanel, PreferencesPanel } from './Panels';
import './assistant.css';

function status(c: Conversation) {
  if (c.pending === 'verifying') return 'Conferindo se o evento foi salvo';
  if (c.pending === 'saving') return 'Salvando na Agenda';
  if (c.veiled && !c.uncertain) return 'Conferindo teu acesso';
  if (c.pending === 'thinking') return 'Entendendo';
  if (c.pending === 'loading')
    return /agenda|amanhã|hoje|meu dia/i.test(c.question) ? 'Consultando tua agenda' : 'Consultando';
  if (c.reply?.status === 'review') return 'Aguardando confirmação';
  if (c.reply?.status === 'created') return 'Concluído';
  if (c.reply?.status === 'denied') return 'Acesso restrito';
  if (c.reply?.status === 'unavailable') return 'Consulta indisponível';
  if (c.problem) return 'Preciso conferir';
  return 'Disponível';
}
function Welcome({ c }: { c: Conversation }) {
  if (c.reply?.card?.type === 'daily') return <DailyCard card={c.reply.card} c={c} />;
  return (
    <div className="fa-welcome-content">
      <strong>Fenasoja AI</strong>
      <p>{c.problem || c.reply?.text || status(c)}</p>
      <Tool label="Recolher saudação" icon={ChevronDown} onClick={c.minimize} className="fa-retract" />
    </div>
  );
}
function Composer({ c }: { c: Conversation }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const stop = !c.uncertain && c.pending !== 'idle';
  const enabled = !!c.line.trim() && !c.uncertain && !c.veiled;
  const type = () => {
    if (!enabled) return;
    c.say(c.line);
    input.current?.focus({ preventScroll: true });
  };
  function send(e: FormEvent) {
    e.preventDefault();
    type();
  }
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = Math.min(el.scrollHeight, 100) + 'px';
  }, [c.line]);
  return (
    <footer className="fa-footer">
      <form className="fa-composer" onSubmit={send}>
        <div className="fa-input">
          <textarea
            ref={input}
            placeholder="Escreve aqui…"
            aria-label="Mensagem para a Fenasoja AI"
            rows={1}
            maxLength={700}
            disabled={c.uncertain}
            value={c.line}
            onChange={(e) => c.setLine(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                type();
              }
            }}
          />
          {stop && !enabled ? (
            <Tool label="Interromper consulta" className="fa-stop" icon={CircleStop} onClick={c.interrupt} />
          ) : (
            <Tool
              type="submit"
              label="Enviar mensagem"
              icon={ArrowUp}
              disabled={!enabled}
              className="fa-send"
            />
          )}
        </div>
      </form>
    </footer>
  );
}
function Chat({ c }: { c: Conversation }) {
  const item = c.reply;
  const root = useRef<HTMLDivElement>(null);
  const short = !!item?.card;
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!el.animate) return;
    const motion = el.animate(
      { opacity: [0.48, 1], transform: ['translateY(5px)', 'translateY(0px)'] },
      { duration: 210, easing: 'ease-out' },
    );
    return () => motion.cancel();
  }, [c.revision]);
  const ready = !item && !c.problem && !c.busy && !c.veiled;
  return (
    <>
      <div className="fa-stage" data-short={short || undefined}>
        <Horizon />
        <div className="fa-state">
          {c.phase === 'loading' || c.phase === 'thinking' ? (
            <LoaderCircle aria-hidden size={15} />
          ) : c.phase === 'unavailable' ? (
            <ShieldAlert aria-hidden size={15} />
          ) : c.phase === 'done' ? (
            <Check aria-hidden size={15} />
          ) : (
            <i />
          )}
          {status(c)}
        </div>
      </div>
      <div className="fa-response" data-short={short || undefined} ref={root}>
        {c.question && !c.veiled && item?.status !== 'review' && (
          <button
            type="button"
            className="fa-prompt"
            title="Editar mensagem"
            aria-label={'Editar mensagem enviada. ' + c.question}
            onClick={() => c.editMessage(c.question)}
          >
            {c.question}
          </button>
        )}
        {ready && (
          <>
            <h2>Por onde a gente começa?</h2>
            <p>Sou a Fenasoja AI, tua assistente virtual.</p>
            <div className="fa-actions">
              <ActionButton icon={SunriseIcon} onClick={() => c.daily('summary')}>
                Resumo de hoje
              </ActionButton>
              <ActionButton icon={CalendarDays} onClick={() => c.send({ kind: 'action', action: 'today' })}>
                Minha agenda hoje
              </ActionButton>
              <ActionButton icon={MessageCircle} onClick={() => c.send({ kind: 'action', action: 'menu' })}>
                Ver menus
              </ActionButton>
            </div>
          </>
        )}
        {c.problem && (
          <div className="fa-problem">
            <p>{c.problem}</p>
            <ActionButton icon={RefreshCcw} onClick={c.retry} disabled={c.pending !== 'idle'}>
              {c.uncertain ? 'Conferir cadastro' : 'Tentar de novo'}
            </ActionButton>
          </div>
        )}
        {item &&
          !c.problem &&
          (item.card?.type === 'daily' ? (
            <DailyCard key={item.card.sections.map((s) => s.kind).join('-')} card={item.card} c={c} />
          ) : (
            <>
              <p className={item.status === 'review' ? 'fa-reader' : 'fa-answer'}>{item.text}</p>
              <fieldset className="fa-results" disabled={c.busy} key={item.turnId}>
                <ResultCard item={item} c={c} />
                <Replies item={item} c={c} />
              </fieldset>
            </>
          ))}
        {c.update && (
          <div className="fa-notice">
            {c.update}
            {c.update.startsWith('Evento salvo') && (
              <button type="button" onClick={c.refresh}>
                Atualizar
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
export default function Assistant(props: AssistantProps) {
  const c = useConversation(props);
  const path = useLocation().pathname.replace(/\/+$/, '');
  const surface = path.endsWith('/mapa-comercial')
    ? 'map'
    : path === '/cronograma-eventos'
      ? 'agenda'
      : 'module';
  const slot = useSyncExternalStore(
    subscribeWorkersLauncherPlacement,
    () => (path === '/portal' ? null : workersLauncherSlot(surface)),
    () => null,
  );
  const headerButton = useRef<HTMLButtonElement>(null);
  const compact = c.mode === 'compact',
    hello = c.mode === 'welcome',
    chat = c.mode === 'chat';
  const panel = !compact && !hello;
  const small = !chat || !!c.reply?.card;
  const [wide, setWide] = useState(false);
  const element = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const previousMode = useRef(c.mode);
  const focused = useRef(false);
  useDailyMotion(element, c.mode, c.visible);
  useLayoutEffect(() => {
    const previous = previousMode.current;
    previousMode.current = c.mode;
    if (!c.visible || hello || previous === c.mode) return;
    if (compact && previous === 'welcome' && !focused.current) return;
    if (compact) {
      (headerButton.current ?? element.current?.querySelector<HTMLElement>('.fa-launch'))?.focus({
        preventScroll: true,
      });
      return;
    }
    const target = chat
      ? '.fa-composer textarea'
      : c.mode === 'edit'
        ? '.fa-edit input'
        : '.fa-header button';
    element.current?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }, [c.mode, c.visible, chat, compact, hello]);
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
    if (!hello) element.current?.style.removeProperty('--daily-scroll');
  }, [c.mode, c.revision, hello]);
  useLayoutEffect(() => {
    const view = window.visualViewport,
      node = element.current;
    if (!view || !node || compact) return;
    const move = () => {
      node.style.setProperty('--view-h', view.height + 'px');
      node.style.setProperty(
        '--keyboard',
        Math.max(0, window.innerHeight - view.height - view.offsetTop) + 'px',
      );
    };
    move();
    view.addEventListener('resize', move);
    view.addEventListener('scroll', move);
    return () => {
      node.style.removeProperty('--view-h');
      node.style.removeProperty('--keyboard');
      view.removeEventListener('resize', move);
      view.removeEventListener('scroll', move);
    };
  }, [compact, c.visible]);
  useLayoutEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (!c.visible || e.defaultPrevented || e.repeat || e.isComposing) return;
      if (
        (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyJ') ||
        (!e.altKey && !e.shiftKey && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        if (panel) c.minimize();
        else c.open();
        return;
      }
      const ownsFocus = element.current?.contains(document.activeElement);
      if (
        e.key === 'Escape' &&
        ((panel && ownsFocus) || (hello && (ownsFocus || document.activeElement === document.body)))
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!chat && !hello) c.open();
        else c.minimize();
      }
    }
    window.addEventListener('keydown', shortcut, true);
    return () => window.removeEventListener('keydown', shortcut, true);
  }, [c, hello, panel, chat]);
  if (!c.visible) return null;
  const launcher =
    slot &&
    createPortal(
      <button
        ref={headerButton}
        type="button"
        className="workers-launcher-button workers-launcher-button--docked"
        aria-keyshortcuts="Control+k Meta+k Alt+j"
        aria-expanded={panel}
        aria-label={panel ? 'Minimizar Fenasoja IA' : 'Abrir Fenasoja IA'}
        title="Fenasoja IA (Ctrl/⌘ + K)"
        onClick={() => (panel ? c.minimize() : c.open())}
      >
        <Sunrise phase={c.phase} small />
      </button>,
      slot,
    );
  if (compact && launcher) return launcher;

  const announce = c.problem || (c.pending !== 'idle' ? status(c) : c.reply?.text);
  return (
    <aside
      lang="pt-BR"
      data-sentry-block=""
      data-private=""
      data-fenasoja-ai=""
      aria-label="Fenasoja AI"
      ref={element}
      onFocusCapture={() => {
        focused.current = true;
      }}
      onBlurCapture={(event) => {
        focused.current =
          event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget);
      }}
      className="fa-shell"
      data-review={c.reply?.status === 'review' || undefined}
      data-mode={c.mode}
      data-panel={panel || undefined}
      data-phase={c.phase}
      data-short={small || undefined}
      data-wide={wide || c.mode === 'edit' || undefined}
      data-meeting={c.meeting || undefined}
      data-map={c.screen.map || undefined}
    >
      {launcher}
      <div className="fa-reader" role="status" aria-live="polite" aria-atomic="true">
        {!compact && announce}
      </div>
      {(chat || compact || hello) && (
        <div className="fa-orb" aria-hidden="true">
          <Sunrise phase={c.phase} small={small} />
        </div>
      )}
      {compact ? (
        <button
          type="button"
          aria-keyshortcuts="Control+k Meta+k Alt+j"
          aria-expanded="false"
          className="fa-launch"
          aria-label="Abrir Fenasoja AI"
          onClick={() => c.open()}
        >
          <span>Fenasoja AI</span>
        </button>
      ) : hello ? (
        <Welcome c={c} />
      ) : (
        <>
          <header className="fa-header">
            {!chat ? (
              <Tool label="Voltar à conversa" icon={ArrowLeft} onClick={() => c.open()} />
            ) : (
              <div className="fa-brand">
                <img src={symbol} alt="" width={24} height={24} />
                <span>Fenasoja AI</span>
              </div>
            )}
            <div>
              {chat && (
                <Tool
                  icon={History}
                  label="Histórico da sessão"
                  disabled={c.busy || c.reply?.card?.type === 'draft'}
                  onClick={() => c.open('history')}
                />
              )}
              {chat && (
                <Tool icon={Settings2} label="Preferências de linguagem" onClick={() => c.open('options')} />
              )}
              {chat && (
                <Tool
                  className="fa-widen"
                  icon={wide ? Minimize2 : Maximize2}
                  label={wide ? 'Reduzir painel' : 'Ampliar painel'}
                  aria-expanded={wide}
                  onClick={() => setWide(!wide)}
                />
              )}
              <Tool label="Minimizar assistente" icon={Minus} onClick={c.minimize} />
              <Tool
                label={c.uncertain ? 'Recolher enquanto confere' : 'Encerrar conversa'}
                icon={X}
                onClick={c.close}
              />
            </div>
          </header>
          <div
            ref={scroll}
            className="fa-scroll"
            onScroll={(e) => {
              const top = e.currentTarget.scrollTop;
              if (element.current) element.current.style.setProperty('--orb-scroll', -top + 'px');
            }}
          >
            {chat ? (
              <Chat c={c} />
            ) : c.mode === 'options' ? (
              <PreferencesPanel c={c} />
            ) : c.mode === 'history' ? (
              <HistoryPanel c={c} />
            ) : c.reply?.card?.type === 'draft' ? (
              <EditPanel c={c} draft={c.reply.card.draft} />
            ) : null}
          </div>
          {chat && <Composer c={c} />}
        </>
      )}
    </aside>
  );
}
