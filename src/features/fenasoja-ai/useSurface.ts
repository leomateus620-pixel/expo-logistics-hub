import { useLayoutEffect, useState } from 'react';
import { usePortalReleased } from './host';

export function useSurface(path: string) {
  const introReady = usePortalReleased();
  const portal = path === '/portal';
  const allowed = !portal || introReady;
  const [screen, setScreen] = useState({ visible: false, focused: false, other: false });
  useLayoutEffect(() => {
    if (!allowed) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const active =
        !document.hidden &&
        !document.querySelector(
          '[role="alertdialog"][data-state="open"],[role="dialog"][data-state="open"],[aria-modal="true"],dialog[open],.president-welcome[data-state="closed"]',
        );
      const focused = document.hasFocus();
      const other = !!document.querySelector('.workers-launcher-button--floating');
      setScreen((s) =>
        s.visible === active && s.focused === focused && s.other === other
          ? s
          : { visible: active, focused, other },
      );
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const observer = new MutationObserver((entries) => {
      if (
        entries.some(
          (e) =>
            e.type === 'attributes' ||
            [...e.addedNodes, ...e.removedNodes].some(
              (n) =>
                n instanceof HTMLElement &&
                (n.matches(
                  '[role="dialog"],[role="alertdialog"],[aria-modal],dialog,[data-workers-launcher]',
                ) ||
                  n.querySelector('[role="dialog"],[aria-modal],dialog,[data-workers-launcher]')),
            ),
        )
      )
        soon();
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ['aria-modal', 'data-state', 'open'],
    });
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    soon();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
    };
  }, [allowed, path]);
  return {
    portal,
    visible: allowed && screen.visible,
    focused: screen.focused,
    other: screen.other,
    map: path.includes('/mapa-comercial'),
  };
}
