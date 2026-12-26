import { expect, it, vi } from "vitest";
import { createSceneHydrationQueue } from "./progressiveSceneBoot";

it("retoma o trabalho gráfico pendente sem agendar quadros durante a pausa", () => {
  let scheduled: (() => void) | undefined;
  let finish: (() => void) | undefined;
  const request = vi.fn((run: () => void) => {
    scheduled = run;
    return () => {
      scheduled = undefined;
    };
  });
  const queue = createSceneHydrationQueue({ request, canRun: () => true });
  const first = vi.fn((done: () => void) => {
    finish = done;
  });
  const second = vi.fn((done: () => void) => done());
  queue.add({ id: "materials", priority: 0, run: first });
  queue.add({ id: "interior", priority: 1, run: second });
  queue.start();
  queue.pause();
  expect(scheduled).toBeUndefined();
  queue.start();
  scheduled!();
  queue.pause();
  finish!();
  expect(request).toHaveBeenCalledTimes(2);
  expect(second).not.toHaveBeenCalled();
  queue.start();
  scheduled!();
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
  queue.dispose();
});
