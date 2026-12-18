import { useEffect, useRef, useState } from 'react';
import { canHandleCommercialMapEscape } from '../../utils/contextualNavigation';

export function useMapFullscreen(suspended = false) {
  const [expanded, setExpanded] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const ownsNative = useRef(false);
  const pending = useRef(false);

  useEffect(() => {
    const sync = () => {
      if (ownsNative.current && !document.fullscreenElement) {
        ownsNative.current = false;
        setExpanded(false);
      }
    };
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      if (ownsNative.current && document.fullscreenElement === document.documentElement) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    if (suspended) {
      if (ownsNative.current && document.fullscreenElement === document.documentElement)
        void document.exitFullscreen().catch(() => {});
      setExpanded(false);
      return;
    }
    const escape = (event: KeyboardEvent) => {
      if (ownsNative.current || !canHandleCommercialMapEscape(event)) return;
      event.preventDefault();
      setExpanded(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [expanded, suspended]);

  async function toggle() {
    if (pending.current) return;
    const root = document.documentElement; // Keeps dialogs portaled to body inside the fullscreen view.
    pending.current = true;
    try {
      if (expanded) {
        if (ownsNative.current && document.fullscreenElement === root) {
          try { await document.exitFullscreen(); }
          catch { if (document.fullscreenElement === root) return; }
        }
        setExpanded(false);
      } else {
        if (root.requestFullscreen && document.fullscreenEnabled && !document.fullscreenElement) {
          try {
            await root.requestFullscreen();
            ownsNative.current = document.fullscreenElement === root;
          } catch { /* Embedded and mobile browsers can still use the whole map viewport. */ }
        }
        if (button.current) setExpanded(true);
        else if (ownsNative.current) await document.exitFullscreen();
      }
    } finally {
      pending.current = false;
    }
  }

  return { expanded, button, toggle };
}
