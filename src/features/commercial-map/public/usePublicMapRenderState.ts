import { useEffect, useState, type RefObject } from 'react';
import {
  COMMERCIAL_MAP_READY_EVENT,
  COMMERCIAL_MAP_RENDER_HEALTH_EVENT,
  COMMERCIAL_MAP_PREPARING_EVENT,
  readLatestCommercialMapRenderHealth,
} from '../utils/renderingHealth';

export type PublicMapRenderState = 'preparing' | 'recovering' | 'slow' | 'ready' | 'failed';

/** Tempo máximo tolerado até a primeira imagem antes de oferecer alternativa. */
const SLOW_AFTER_MS = 12_000;

/**
 * Estado real de apresentação do mapa público: só vira `ready` depois que o
 * renderizador confirma quadros apresentados. Nenhuma tela preta silenciosa:
 * a demora vira `slow` e a falha do contexto gráfico vira `failed`.
 */
export function usePublicMapRenderState(host: RefObject<HTMLDivElement | null>, enabled: boolean, attempt = 0, suspended = false): PublicMapRenderState {
  const [state, setState] = useState<PublicMapRenderState>('preparing');

  useEffect(() => {
    if (suspended) return;
    setState(previous => previous === 'ready' && host.current?.querySelector('canvas[data-commercial-map-ready=true]') ? previous : 'preparing');
    if (!enabled) {
      return undefined;
    }
    let slowTimer: number | null = window.setTimeout(() => {
      setState((current) => (current === 'preparing' ? 'slow' : current));
    }, SLOW_AFTER_MS);

    const read = (event?: Event) => {
      const canvas = host.current?.querySelector('canvas') ?? null;
      if (event && event.target !== canvas) return;
      if (canvas?.dataset.commercialMapPreparationError) { setState('failed'); return; }
      const health = readLatestCommercialMapRenderHealth(canvas);
      if (!health) return;
      if (health.status === 'failed') {
        setState('failed');
        return;
      }
      if (health.presentedFrames > 0 && canvas?.dataset.commercialMapReady === 'true' && (health.status === 'ready' || health.status === 'degraded')) {
        if (slowTimer !== null) { window.clearTimeout(slowTimer); slowTimer = null; }
        setState('ready');
      } else if (health.status === 'context-lost' || health.status === 'recovering') {
        setState('recovering');
      } else if (canvas?.dataset.commercialMapPreparing) {
        setState(current => current === 'ready' ? 'preparing' : current);
      }
    };

    window.addEventListener(COMMERCIAL_MAP_READY_EVENT, read);
    window.addEventListener(COMMERCIAL_MAP_RENDER_HEALTH_EVENT, read);
    window.addEventListener(COMMERCIAL_MAP_PREPARING_EVENT, read);
    const poll = window.setInterval(read, 500);
    read();

    return () => {
      if (slowTimer !== null) window.clearTimeout(slowTimer);
      window.clearInterval(poll);
      window.removeEventListener(COMMERCIAL_MAP_READY_EVENT, read);
      window.removeEventListener(COMMERCIAL_MAP_RENDER_HEALTH_EVENT, read);
      window.removeEventListener(COMMERCIAL_MAP_PREPARING_EVENT, read);
    };
  }, [attempt, enabled, host, suspended]);

  return state;
}
