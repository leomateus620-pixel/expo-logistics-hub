import type { PackedRoads } from "./territoryRoadBuffers";

type RoadWorker = Pick<
  Worker,
  "onmessage" | "onerror" | "onmessageerror" | "terminate" | "postMessage"
>;

/** A single bounded CPU result per module. Failure is optional and never
 * fails map navigation. The original synchronous builder remains available. */
export function createRoadPreparation(
  createWorker: () => RoadWorker,
  timeoutMs = 4000,
) {
  let users = 0;
  let data: PackedRoads | undefined;
  let pending: Promise<void> | undefined;
  let cancel: (() => void) | undefined;

  function start() {
    let worker: RoadWorker | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let resolve!: () => void;
    pending = new Promise<void>((done) => {
      resolve = done;
    });
    const finish = (value?: PackedRoads) => {
      if (cancel !== finish) return;
      clearTimeout(timer);
      if (worker) {
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        worker.terminate();
      }
      cancel = pending = undefined;
      data = value;
      resolve();
    };
    cancel = finish;
    try {
      worker = createWorker();
      worker.onmessage = ({ data }: MessageEvent<PackedRoads | null>) =>
        finish(data ?? undefined);
      worker.onerror = (e) => {
        e.preventDefault();
        finish();
      };
      worker.onmessageerror = () => finish();
      timer = setTimeout(finish, timeoutMs);
      worker.postMessage("prepare");
    } catch {
      finish();
    }
  }

  return {
    retain() {
      users++;
      if (!pending && !data) start();
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        users--;
        // React can repeat an effect setup in the same turn.
        queueMicrotask(() => {
          if (!users) cancel?.();
        });
      };
    },
    wait: () => pending,
    current: () => data,
  };
}

export const roadPreparation = createRoadPreparation(
  () =>
    new Worker(new URL("./territoryRoadWorker.ts", import.meta.url), {
      type: "module",
      name: "fenasoja-regional-roads",
    }),
);
