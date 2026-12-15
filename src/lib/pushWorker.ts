export const pushWorkerPath = "/firebase-messaging-sw.js";

function isPushWorker(worker: ServiceWorker | null) {
  return !!worker && new URL(worker.scriptURL).pathname === pushWorkerPath;
}

export function hasPushWorker(registration: ServiceWorkerRegistration) {
  return [
    registration.active,
    registration.installing,
    registration.waiting,
  ].some(isPushWorker);
}

// A valid subscription can still belong to the root scope while an old
// Workbox worker handles push. Do not report success until FCM is active.
export async function ensurePushWorker(
  registration: ServiceWorkerRegistration,
) {
  if (
    isPushWorker(registration.active) &&
    registration.active?.state === "activated"
  )
    return;

  // A pre-upgrade FCM script may be waiting indefinitely for other tabs to
  // close. Fetch its replacement, which can activate without closing them.
  if (!registration.installing && isPushWorker(registration.waiting)) {
    await registration.update();
  }

  const candidate = [
    registration.installing,
    registration.waiting,
    registration.active,
  ].find(isPushWorker);
  if (!candidate) throw new Error("push_worker_missing");
  await new Promise<void>((resolve, reject) => {
    const finish = (ok: boolean) => {
      clearTimeout(timeout);
      candidate.removeEventListener("statechange", check);
      if (ok) resolve();
      else reject(new Error("push_worker_inactive"));
    };
    const check = () => {
      if (candidate.state === "activated")
        finish(isPushWorker(registration.active));
      else if (candidate.state === "redundant") finish(false);
    };
    const timeout = setTimeout(() => finish(false), 12_000);
    candidate.addEventListener("statechange", check);
    check();
  });
}
