import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LunarLaunchHud } from "@/features/commercial-map/components/LunarLaunchHud";
import {
  createParkStore,
  ParkStoreContext,
} from "@/features/commercial-map/state/useCommercialMapStore";
import {
  isDeliberateLunarSecondTap,
  lunarCountdownAt,
  lunarLaunchAltitudeAt,
  lunarLaunchPhaseAt,
  sampleLunarLaunchMotion,
} from "@/features/commercial-map/utils/lunarLaunch";

describe("FENASOJA · lançamento no memorial lunar", () => {
  it("mantém a base até o fim da contagem e começa a subir aos cinco segundos", () => {
    expect([0, 1, 2, 3, 4, 4.999, 5].map(lunarCountdownAt)).toEqual([
      5, 4, 3, 2, 1, 1, 0,
    ]);
    expect(sampleLunarLaunchMotion(3.8, 120, 3.8)).toMatchObject({
      phase: "countdown",
      altitude: 0,
      thrust: 0,
    });
    expect(sampleLunarLaunchMotion(4.95, 120, 3.8)).toMatchObject({
      phase: "ignition",
      altitude: 0,
    });
    expect(sampleLunarLaunchMotion(4.95, 120, 3.8).thrust).toBeGreaterThan(0.8);
    expect(lunarLaunchPhaseAt(5)).toBe("liftoff");
    expect(lunarLaunchAltitudeAt(5.05, 120, 3.8)).toBeGreaterThan(0);
    expect(lunarLaunchPhaseAt(11.32)).toBe("idle");
  });

  it("ganha altura sem interrupção ao trocar o enquadramento", () => {
    const altitude = (t: number) => lunarLaunchAltitudeAt(t, 165, 3.8);
    for (const t of [6.7, 8]) {
      const incoming = (altitude(t) - altitude(t - 0.0001)) * 10000;
      const outgoing = (altitude(t + 0.0001) - altitude(t)) * 10000;
      expect(incoming).toBeGreaterThan(0);
      expect(Math.abs(incoming - outgoing)).toBeLessThan(0.02);
    }
  });

  it("rejeita toques distantes ou demorados", () => {
    const first = { clientX: 100, clientY: 100, timeMs: 100 };
    expect(isDeliberateLunarSecondTap(first, { ...first, timeMs: 400 })).toBe(
      true,
    );
    expect(isDeliberateLunarSecondTap(first, { ...first, timeMs: 600 })).toBe(
      false,
    );
    expect(
      isDeliberateLunarSecondTap(first, {
        ...first,
        timeMs: 400,
        clientX: 160,
      }),
    ).toBe(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function mount() {
    vi.useFakeTimers();
    const sound = document.createElement("audio");
    let paused = true;
    vi.spyOn(sound, "paused", "get").mockImplementation(() => paused);
    const play = vi.spyOn(sound, "play").mockImplementation(async () => {
      paused = false;
    });
    const pause = vi.spyOn(sound, "pause").mockImplementation(() => {
      paused = true;
    });
    const load = vi.spyOn(sound, "load").mockImplementation(() => {});
    const audio = vi.fn(function () {
      return sound;
    });
    vi.stubGlobal("Audio", audio);
    const store = createParkStore();
    const view = (active: boolean) => (
      <ParkStoreContext.Provider value={store}>
        <LunarLaunchHud active={active} />
      </ParkStoreContext.Provider>
    );
    const ui = render(view(true));
    return { sound, store, ui, view, audio, play, pause, load };
  }

  it("abre o áudio no gesto da cena certa e libera a faixa ao pular ou desmontar", () => {
    const { sound, store, ui, view, audio, play, pause, load } = mount();
    act(() => createParkStore().getState().requestLunarLaunch());
    expect(audio).not.toHaveBeenCalled();
    act(() => {
      store.getState().requestLunarLaunch();
      store.getState().requestLunarLaunch();
      expect(play).toHaveBeenCalledOnce();
    });
    expect(audio).toHaveBeenCalledWith("/map-audio/lancamento.mp3");
    fireEvent.click(ui.getByRole("button", { name: "Silenciar lançamento" }));
    expect(sound.muted).toBe(true);
    fireEvent.click(
      ui.getByRole("button", { name: "Ativar som do lançamento" }),
    );
    expect(sound.muted).toBe(false);
    ui.rerender(view(false));
    expect(pause).toHaveBeenCalledOnce();
    ui.rerender(view(true));
    act(() => vi.advanceTimersByTime(33));
    expect(play).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(store.getState().lunarLaunchSkipRequested).toBe(true);
    expect(load).toHaveBeenCalledOnce();
    act(() => {
      store.getState().completeLunarLaunch(true);
      store.getState().requestLunarLaunch();
    });
    ui.unmount();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("continua em silêncio se o navegador bloquear o áudio e permite ativá-lo com outro gesto", async () => {
    const { store, ui, play } = mount();
    play.mockRejectedValueOnce(new Error("NotAllowedError"));
    await act(async () => store.getState().requestLunarLaunch());
    expect(store.getState().lunarLaunchPhase).toBe("countdown");
    fireEvent.click(
      ui.getByRole("button", { name: "Ativar som do lançamento" }),
    );
    expect(play).toHaveBeenCalledTimes(2);
    ui.unmount();
  });
});
