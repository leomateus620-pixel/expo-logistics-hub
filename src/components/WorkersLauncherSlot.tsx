import { useLayoutEffect, useRef } from 'react';
import { registerWorkersLauncherSlot, type WorkersLauncherSurface } from './workersLauncherPlacement';
import './workers-launcher.css';

/** Placement only. Authorization and the dialog stay in WorkersLauncher. */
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
