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
  Keyboard,
  Sunrise as SunriseIcon,
  LoaderCircle,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Play,
  Minus,
  RefreshCcw,
  Settings2,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import symbol from '@/assets/brand/fenasoja-symbol-144.webp';
import { type AssistantProps, useConversation, type Conversation } from './useConversation';
import { Sunrise, Horizon } from './Orb';
import { ActionButton, Tool } from './controls';
import { Replies, ResultCard } from './Cards';
import { DailyCard } from './Daily';
import { useDailyMotion } from './useDailyMotion';
import { ConsentPanel, EditPanel, HistoryPanel, PreferencesPanel } from './Panels';
import './assistant.css';

function status(c: Conversation) {
  if (c.pending === 'verifying') return 'Conferindo se o evento foi salvo';
  if (c.pending === 'saving') return 'Salvando na Agenda';
  if (c.voice.playback === 'speaking') return 'Falando';
  if (c.voice.capture === 'connecting') return 'Conectando o microfone';
  if (c.veiled && !c.uncertain) return 'Conferindo teu acesso';
  if (c.pending === 'thinking') return 'Entendendo';
  if (c.pending === 'loading')
    return /agenda|amanhã|hoje|meu dia/i.test(c.question) ? 'Consultando tua agenda' : 'Consultando';
  if (c.voice.capture === 'listening' && (!c.voice.manual || c.voice.holding)) return 'Te ouvindo';
  if (c.reply?.status === 'review') return 'Aguardando confirmação';
  if (c.reply?.status === 'created') return 'Concluído';
  if (c.reply?.status === 'denied') return 'Acesso restrito';
  if (c.reply?.status === 'unavailable') return 'Consulta indisponível';
  if (c.problem) return 'Preciso conferir';
  if (c.voice.playback === 'blocked' || c.muted || c.options.textOnly) return 'Modo texto';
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
  const mic = c.voice.active;
  const push = mic && c.voice.manual && c.voice.capture === 'listening';
  const audio = !c.options.textOnly && c.reply?.voice !== false;
  const talking = c.voice.playback === 'speaking' || c.voice.playback === 'preparing';
  const stop = !c.uncertain && (talking || c.pending !== 'idle');
  const blocked = audio && c.voice.playback === 'blocked';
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
      {c.voice.partial && !c.veiled && (
        <button
          type="button"
          className="fa-dictation"
          aria-label="Corrigir transcrição"
          onClick={() => {
            c.dictate(c.voice.partial);
            input.current?.focus();
          }}
        >
          <Keyboard aria-hidden size={15} />
          <span>{c.voice.partial}</span>
        </button>
      )}
      {c.voice.notice && <small className="fa-notice">{c.voice.notice}</small>}
      {mic && (
        <div className="fa-listening">
          <span>
            {c.voice.capture === 'connecting'
              ? 'Conectando…'
              : push && !c.voice.holding
                ? 'Segura para falar'
                : 'Microfone ligado'}
          </span>
          <button type="button" onClick={c.voice.releaseMic}>
            Parar escuta
          </button>
        </div>
      )}
      {blocked && c.reply && !c.meeting && (
        <ActionButton className="fa-plain" icon={Volume2} onClick={c.replay}>
          Ativar voz
        </ActionButton>
      )}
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
            onFocus={() => {
              if (mic && c.line) c.voice.releaseMic();
            }}
            onChange={(e) => {
              if (mic) c.voice.releaseMic();
              if (talking) c.interrupt();
              c.setLine(e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                type();
              }
            }}
          />
          {stop && !enabled ? (
            <Tool
              label={talking ? 'Interromper fala' : 'Interromper consulta'}
              className="fa-stop"
              icon={CircleStop}
              onClick={c.interrupt}
            />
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
        {audio && push ? (
          <Tool
            icon={Mic}
            active={c.voice.holding}
            label="Segurar para falar"
            disabled={c.meeting || c.uncertain}
            className="fa-mic fa-hold"
            onPointerDown={(e) => {
              if (e.isPrimary && e.button === 0) {
                e.currentTarget.setPointerCapture(e.pointerId);
                c.voice.hold(true);
              }
            }}
            onPointerUp={() => c.voice.hold(false)}
            onPointerCancel={() => c.voice.hold(false)}
            onLostPointerCapture={() => c.voice.hold(false)}
            onContextMenu={(e) => e.preventDefault()}
            onBlur={() => c.voice.hold(false)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (!e.repeat) c.voice.hold(true);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                c.voice.hold(false);
              }
            }}
          />
        ) : (
          audio && (
            <Tool
              icon={mic ? MicOff : Mic}
              active={mic}
              label={mic ? 'Desligar microfone' : 'Conversar por voz'}
              disabled={c.meeting || c.uncertain}
              className="fa-mic"
              onClick={() => c.start()}
            />
          )
        )}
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
  const showTranscript = c.voice.caption && c.voice.caption === item?.localReading;
  return (
    <>
      <div className="fa-stage" data-short={short || undefined}>
        <Horizon />
        <div className="fa-state">
          {c.phase === 'loading' || c.phase === 'thinking' ? (
            <LoaderCircle aria-hidden size={15} />
          ) : c.phase === 'muted' ? (
            <ShieldAlert aria-hidden size={15} />
          ) : c.phase === 'done' ? (
            <Check aria-hidden size={15} />
          ) : (
            <i />
          )}
          {status(c)}
          {item &&
            !c.meeting &&
            !c.options.textOnly &&
            item.voice &&
            !c.busy &&
            !c.problem &&
            c.voice.playback !== 'blocked' && (
              <Tool
                className="fa-replay"
                label={c.voice.playback === 'speaking' ? 'Interromper resposta' : 'Ouvir resposta'}
                icon={c.voice.playback === 'speaking' ? CircleStop : Play}
                onClick={c.voice.playback === 'speaking' ? c.interrupt : c.replay}
              />
            )}
        </div>
      </div>
      <div className="fa-response" data-short={short || undefined} ref={root}>
        {c.question && !c.veiled && item?.status !== 'review' && (
          <button
            type="button"
            className="fa-prompt"
            title="Editar mensagem"
            aria-label={'Editar mensagem enviada. ' + c.question}
            onClick={() => c.dictate(c.question)}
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
              {showTranscript && <p className="fa-answer">{c.voice.caption}</p>}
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
    const target =
      chat && !c.voice.active
        ? '.fa-composer textarea'
        : c.mode === 'edit'
          ? '.fa-edit input'
          : '.fa-header button';
    element.current?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }, [c.mode, c.visible, c.voice.active, chat, compact, hello]);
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
        else if (c.voice.playback === 'speaking' || c.voice.playback === 'preparing') c.interrupt();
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
        <Sunrise levels={c.voice.levels} phase={c.phase} small />
      </button>,
      slot,
    );
  if (compact && launcher) return launcher;

  const enableVoice = !c.meeting && !c.options.textOnly && c.reply?.voice !== false;
  const daily = c.reply?.card?.type === 'daily' ? c.reply.card : undefined;
  // One live announcement. Keep operational facts out of automatic speech and captions.
  const announce =
    c.problem ||
    (c.pending !== 'idle'
      ? status(c)
      : daily
        ? hello && enableVoice && c.options.greeting && !c.muted
          ? 'Resumo de hoje disponível.'
          : daily.headline + ' ' + daily.body
        : c.reply?.text);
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
          <Sunrise levels={c.voice.levels} phase={c.phase} small={small} />
        </div>
      )}
      {compact ? (
        <button
          type="button"
          aria-keyshortcuts="Control+k Meta+k Alt+j"
          aria-expanded="false"
          className="fa-launch"
          aria-label={'Abrir Fenasoja AI' + (c.minimizedVoice ? ' e retomar a voz' : '')}
          onClick={() => c.open()}
        >
          <span>Fenasoja AI{c.minimizedVoice && <small>Retomar voz</small>}</span>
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
              {chat && enableVoice && (
                <Tool
                  label={c.muted ? 'Ativar som' : 'Silenciar assistente'}
                  active={c.muted}
                  icon={c.muted ? VolumeX : Volume2}
                  onClick={c.toggleSound}
                />
              )}
              {chat && (
                <Tool icon={Settings2} label="Preferências de voz" onClick={() => c.open('options')} />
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
            ) : c.mode === 'consent' ? (
              <ConsentPanel c={c} />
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
