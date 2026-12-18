import { useEffect, useLayoutEffect, useState } from 'react';

export const MAP_IDLE_MS = 10 * 60_000;

// A BFCache restore need not mount React again. Change the admission generation
// even when the browser skipped visibilitychange during pagehide.
export function useMapDocument() {
  const [state, setState] = useState(() => ({ visible: !document.hidden, generation: 0 }));
  useLayoutEffect(() => {
    const update = (visible: boolean) =>
      setState((old) =>
        old.visible === visible ? old : { visible, generation: old.generation + Number(visible) },
      );
    const hide = () => update(false);
    const read = () => update(!document.hidden);
    document.addEventListener('visibilitychange', read);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', read);
    read();
    return () => {
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', read);
    };
  }, []);
  return state;
}

export function useRetainedMap(active: boolean, ttl = MAP_IDLE_MS) {
  const [retained, setRetained] = useState(active);
  useEffect(() => {
    if (active) {
      setRetained(true);
      return;
    }
    if (!retained) return;
    const timeout = window.setTimeout(() => setRetained(false), ttl);
    return () => window.clearTimeout(timeout);
  }, [active, retained, ttl]);
  return active || retained;
}
