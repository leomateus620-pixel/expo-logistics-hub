import { useLayoutEffect, useMemo, useRef } from 'react';
import { useCommercialMapStore } from '../../state/useCommercialMapStore';

/** Keep the existing sky/lamp response curves in sync. The clock traverses
 * those curves in ~750 ms. Local attraction lighting retains its own pace.
 * Remember the source through fade-out, when both flags have already cleared.
 */
export function useNightMotion(night: boolean) {
  const fromClock = useCommercialMapStore((state) => state.lightStep === 'night');
  const speed = useRef(1);
  useLayoutEffect(() => {
    if (night) speed.current = fromClock ? 4.4 : 1;
  }, [fromClock, night]);
  return useMemo(() => {
    const preference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    return {
      get reduced() {
        return Boolean(preference?.matches);
      },
      delta(seconds: number) {
        return Math.min(seconds, 0.05) * speed.current;
      },
    };
  }, []);
}
