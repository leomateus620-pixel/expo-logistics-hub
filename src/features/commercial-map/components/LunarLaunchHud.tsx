import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Rocket, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useParkExtension, useParkStore } from "../state/useCommercialMapStore";
import { useChristmasSession } from "../christmas/christmasSession";
import { useVisitStore } from "../visit/useVisitStore";
import { canHandleCommercialMapEscape } from "../utils/contextualNavigation";
import {
  LUNAR_LAUNCH_TIMELINE,
  lunarCountdownAt,
  lunarLaunchPhaseLabel,
} from "../utils/lunarLaunch";
import "./lunar-launch-hud.css";

export function LunarLaunchHud({ active }: { active: boolean }) {
  const store = useParkStore();
  const phase = store((s) => s.lunarLaunchPhase);
  const returning = store((s) => s.lunarLaunchReturning);
  const available = store((s) => s.lunarLaunchReturnAvailable);
  const useSceneVisitStore = useParkExtension(useVisitStore);
  const useSceneChristmas = useParkExtension(useChristmasSession);
  const visit = useSceneVisitStore((s) => s.enabled);
  const christmas = useSceneChristmas((s) => s.phase);
  const [count, setCount] = useState(5);
  const [muted, setMuted] = useState(false);
  const progress = useRef<HTMLElement>(null);
  const controls = useRef<{
    toggle: () => void;
    present: (value: boolean) => void;
  } | null>(null);

  useLayoutEffect(() => {
    let presenting = true;
    let sound: HTMLAudioElement | null = null;
    let silent = false;
    let frame = 0;
    let lastCount = -1;
    const elapsed = () => {
      const start = store.getState().lunarLaunchStartedAt;
      return start === null
        ? 0
        : Math.max(0, (performance.now() - start) / 1000);
    };
    const tick = () => {
      const t = elapsed();
      const digit = lunarCountdownAt(t);
      if (lastCount !== digit) {
        lastCount = digit;
        setCount(digit);
      }
      if (progress.current)
        progress.current.style.transform =
          "scaleX(" + Math.min(1, t / LUNAR_LAUNCH_TIMELINE.end) + ")";
      // Align on slow first loads and tab resumption. Playback can never hold the camera.
      if (
        sound &&
        sound.readyState >= 2 &&
        !sound.paused &&
        !sound.seeking &&
        Math.abs(t - sound.currentTime) > 0.18 &&
        t < sound.duration
      )
        sound.currentTime = t;
      if (t < LUNAR_LAUNCH_TIMELINE.end) frame = requestAnimationFrame(tick);
    };
    const play = () => {
      if (!presenting || document.hidden || silent) return;
      if (typeof Audio === "undefined") {
        silent = true;
        setMuted(true);
        return;
      }
      const track = (sound ??= new Audio("/map-audio/lancamento.mp3"));
      track.muted = false;
      track.volume = 0.85;
      // Run synchronously in the intentional second tap/click, including on iOS.
      if (track.paused && !track.ended) {
        track.currentTime = elapsed();
        void track.play().catch(() => {
          if (
            track === sound &&
            presenting &&
            !document.hidden &&
            track.paused
          ) {
            silent = true;
            setMuted(true);
          }
        });
      }
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      if (!sound) return;
      sound.pause();
      sound.removeAttribute("src");
      sound.load();
      sound = null;
    };
    const sync = () => {
      const state = store.getState();
      if (state.lunarLaunchPhase === "idle" || state.lunarLaunchSkipRequested)
        return stop();
      cancelAnimationFrame(frame);
      if (!presenting || document.hidden) {
        sound?.pause();
        return;
      }
      // Visibility handlers adjust the camera's epoch before the next frame.
      frame = requestAnimationFrame(() => {
        play();
        tick();
      });
    };
    controls.current = {
      present(value) {
        presenting = value;
        sync();
      },
      toggle() {
        silent = !silent;
        setMuted(silent);
        if (sound) sound.muted = silent;
        if (!silent) play();
      },
    };
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.lunarLaunchSequence !== previous.lunarLaunchSequence) {
        stop();
        if (
          state.lunarLaunchStartedAt === null ||
          !presenting ||
          document.hidden
        )
          return;
        play();
        tick();
      } else if (
        state.lunarLaunchSkipRequested ||
        (state.lunarLaunchPhase === "idle" &&
          previous.lunarLaunchPhase !== "idle")
      ) {
        stop();
      }
    });
    document.addEventListener("visibilitychange", sync);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", sync);
      controls.current = null;
      stop();
    };
  }, [store]);

  useLayoutEffect(() => {
    controls.current?.present(active);
  }, [active]);
  const running = phase !== "idle";
  useEffect(() => {
    if (!active || !running) return;
    const escape = (event: KeyboardEvent) => {
      if (!canHandleCommercialMapEscape(event)) return;
      event.preventDefault();
      event.stopPropagation();
      store.getState().requestLunarLaunchSkip();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [active, running, store]);

  if (!active) return null;
  if (returning)
    return (
      <div className="commercial-map-lunar-return-status" role="status">
        Restaurando a vista anterior…
      </div>
    );
  if (!running)
    return available &&
      !visit &&
      christmas !== "preparing" &&
      christmas !== "flying" ? (
      <button
        type="button"
        className="commercial-map-lunar-return"
        data-lunar-launch-return
        onClick={store.getState().requestLunarLaunchReturn}
      >
        <ArrowLeft aria-hidden="true" /> Voltar à vista anterior
      </button>
    ) : null;
  const soundLabel = muted
    ? "Ativar som do lançamento"
    : "Silenciar lançamento";
  return (
    <div
      className="commercial-map-lunar-launch-hud"
      data-phase={phase}
      role="group"
      aria-label="Lançamento do Foguete Lunar"
    >
      <div
        className="commercial-map-lunar-launch-status"
        role="status"
        aria-atomic="true"
      >
        <span className="commercial-map-lunar-launch-mark" data-lunar-count>
          {count || <Rocket aria-hidden="true" />}
        </span>
        <span>
          <small>Foguete Lunar · Apollo XIV</small>
          <strong>{lunarLaunchPhaseLabel(phase)}</strong>
        </span>
      </div>
      <div className="commercial-map-lunar-launch-progress" aria-hidden="true">
        <i ref={progress} />
      </div>
      <button
        type="button"
        className="commercial-map-lunar-launch-skip"
        data-lunar-sound
        onClick={() => controls.current?.toggle()}
        aria-label={soundLabel}
        title={soundLabel}
      >
        {muted ? (
          <VolumeX aria-hidden="true" />
        ) : (
          <Volume2 aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        className="commercial-map-lunar-launch-skip"
        data-lunar-launch-skip
        onClick={store.getState().requestLunarLaunchSkip}
        aria-label="Pular animação e restaurar a vista anterior"
      >
        <SkipForward aria-hidden="true" />
        <span>Pular animação</span>
        <kbd>Esc</kbd>
      </button>
    </div>
  );
}
