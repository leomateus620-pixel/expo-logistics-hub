import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import {
  MAP_IDLE_MS,
  useMapDocument,
  useRetainedMap,
} from "@/features/commercial-map/hooks/useMapPresence";
import {
  forgetNavigation,
  navigationKey,
  readPublicNavigation,
  savePublicNavigation,
} from "@/features/commercial-map/public/publicNavigation";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("Retomada do mapa", () => {
  it("não abre na lista, renova a janela ao voltar e libera a sessão inativa", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      (active: boolean) => useRetainedMap(active),
      { initialProps: false },
    );
    expect(result.current).toBe(false);
    rerender(true);
    rerender(false);
    act(() => vi.advanceTimersByTime(5 * 60_000));
    expect(result.current).toBe(true);
    rerender(true);
    rerender(false);
    act(() => vi.advanceTimersByTime(MAP_IDLE_MS - 1));
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(false);
  });

  it("retomar um documento solicita uma única nova admissão", () => {
    const { result } = renderHook(useMapDocument);
    act(() => window.dispatchEvent(new Event("pagehide")));
    expect(result.current.visible).toBe(false);
    act(() => {
      window.dispatchEvent(new Event("pageshow"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current).toEqual({ visible: true, generation: 1 });
  });

  it("separa tokens e entradas, remove chaves antigas e grava somente a consulta visual", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const token = "synthetic-credential-for-test";
    sessionStorage.setItem(
      "public-map-navigation:/areas/pavilhao-8/" + token,
      "{}",
    );
    sessionStorage.setItem("outra-chave", "ok");
    const key = await navigationKey("pavilhao-8", token, "one");
    const pose = {
      position: [1, 2, 3] as [number, number, number],
      target: [4, 5, 6] as [number, number, number],
      fov: 38,
      zoom: 1.5,
      token,
    };
    savePublicNavigation(key, pose);
    savePublicNavigation(key, { selectedLotId: "sample", viewMode: "list" });
    expect(sessionStorage.length).toBe(2);
    expect(sessionStorage.getItem("outra-chave")).toBe("ok");
    expect(sessionStorage.getItem(key)).toBeTruthy();
    expect(JSON.stringify(sessionStorage)).not.toContain(token);
    expect(await navigationKey("pavilhao-8", token, "two")).not.toBe(key);
    expect(await navigationKey("pavilhao-8", token + "2", "one")).not.toBe(key);
    expect(await navigationKey("pavilhao-8", token, "one")).toBe(key);
    expect(readPublicNavigation(key)?.position).toEqual([1, 2, 3]);
    expect(readPublicNavigation(key)?.selectedLotId).toBe("sample");
    forgetNavigation(key);
    expect(readPublicNavigation(key)).toBeNull();
  });

  it("recupera em memória se o navegador bloquear o armazenamento e respeita a validade", () => {
    vi.useFakeTimers();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const key = "public-map-navigation:v2:blocked";
    savePublicNavigation(key, { zoom: 2 });
    expect(readPublicNavigation(key)?.zoom).toBe(2);
    vi.advanceTimersByTime(MAP_IDLE_MS + 1);
    expect(readPublicNavigation(key)).toBeNull();
  });

  it.each([
    { zoom: -1 },
    { fov: 190 },
    { position: "abc" },
    { scroll: -1 },
    { viewMode: "checkout" },
    { target: [1, 2, 3] },
  ])("descarta registros inválidos %o", (part) => {
    const key = "public-map-navigation:v2:invalid";
    sessionStorage.setItem(
      key,
      JSON.stringify({ savedAt: Date.now(), ...part }),
    );
    expect(readPublicNavigation(key)).toBeNull();
    expect(sessionStorage.getItem(key)).toBeNull();
  });
});
