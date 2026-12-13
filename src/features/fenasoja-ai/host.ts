import { useLayoutEffect, useSyncExternalStore } from 'react';

// Display hints only. No grants, names or records pass through this bridge.
function source<T>(empty: T) {
  const listeners = new Set<() => void>();
  let value = empty;
  function publish(next: T) {
    if (value === next) return;
    value = next;
    for (const notify of listeners) notify();
  }
  return {
    current: () => value,
    subscribe: (notify: () => void) => {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    useValue(next: T) {
      useLayoutEffect(() => {
        publish(next);
        return () => publish(empty);
      }, [next]);
    },
  };
}
const portal = source(false);
const lot = source<string | undefined>(undefined);
export const usePortalReady = portal.useValue;
export const useMapSelection = lot.useValue;
export const usePortalReleased = () => useSyncExternalStore(portal.subscribe, portal.current, () => false);
export const selectedLotHint = lot.current;

export { isInternalScreen } from '@/lib/isInternalScreen';
