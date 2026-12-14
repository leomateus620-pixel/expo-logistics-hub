import { useLayoutEffect, useRef } from 'react';
import { registerWorkersLauncherSlot, type WorkersLauncherSurface } from './workersLauncherPlacement';
import './workers-launcher.css';

/** Shared header slot. Fenasoja IA owns visibility, shortcuts and the conversation. */
export function WorkersLauncherSlot({ surface = 'module' }: { surface?: WorkersLauncherSurface }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (ref.current) return registerWorkersLauncherSlot(surface, ref.current);
  }, [surface]);

  return (
    <span
      ref={ref}
      className={`workers-launcher-slot workers-launcher-slot--${surface}`}
      data-workers-launcher-slot={surface}
    />
  );
}
