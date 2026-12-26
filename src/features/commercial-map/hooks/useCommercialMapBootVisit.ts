import { useEffect, useRef } from 'react';
import { useLocation } from '@/lib/app-router';
import { claimCommercialMapBootVisit, releaseCommercialMapBootVisit } from '../utils/performanceDiagnostics';

/** A route identity survives a discarded pre-commit Suspense attempt. A newly
 * allocated object would restart the external loader store on every retry. */
export function useCommercialMapBootVisit(enabled = true) {
  const location = useLocation();
  const owner = useRef(`${location.key}:${location.pathname}`);
  const commit = useRef(0);
  // A retained background route cannot reclaim the visible route’s progress.
  const fresh = enabled && claimCommercialMapBootVisit(owner.current);
  useEffect(() => {
    const generation = ++commit.current;
    return () => queueMicrotask(() => {
      // StrictMode reconnects the same effect before this microtask.
      if (commit.current === generation) releaseCommercialMapBootVisit(owner.current);
    });
  }, []);
  return fresh;
}
