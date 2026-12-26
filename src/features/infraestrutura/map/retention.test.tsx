import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useRetainedMap } from "@/features/commercial-map/hooks/useMapPresence";
import { parkRetentionMs } from "./retention";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("mantém o parque pelo menos meia hora e renova a janela ao voltar", () => {
  vi.useFakeTimers();
  const visit = renderHook(
    (active: boolean) => useRetainedMap(active, parkRetentionMs),
    { initialProps: true },
  );
  expect(parkRetentionMs).toBeGreaterThanOrEqual(1_800_000);
  visit.rerender(false);
  act(() => vi.advanceTimersByTime(1_799_999));
  expect(visit.result.current).toBe(true);
  visit.rerender(true);
  visit.rerender(false);
  act(() => vi.advanceTimersByTime(parkRetentionMs - 1));
  expect(visit.result.current).toBe(true);
  act(() => vi.advanceTimersByTime(1));
  expect(visit.result.current).toBe(false);
});
