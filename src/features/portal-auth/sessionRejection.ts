// A revoked request can finish after another account has signed in. Pass its
// credential only to the current provider, in memory, for an equality check.
type Listener = (authorization: string) => void;
const listeners = new Set<Listener>();

export function onSessionEnded(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export async function observeSessionResponse(response: Response, authorization: string | null) {
  if (response.status !== 401 || !authorization || !listeners.size) return;
  try {
    const error = await response.clone().json();
    if (error.code === 'PT401' && error.message === 'FENASOJA_SESSION_ENDED') {
      listeners.forEach(listener => listener(authorization));
    }
  } catch { /* The original response still belongs to the operation. */ }
}
