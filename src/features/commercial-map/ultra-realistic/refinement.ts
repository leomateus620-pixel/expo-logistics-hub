import type { Texture } from 'three';
import type { CommercialMapQualityTier } from '../utils/viewport';
import { bitmap, type Detail } from './package';
import { checkDevice, estimateBytes, transferFence, upload } from './textures';
import type { Request } from './runtime';

export const TILE_BUDGET_MIB = { LOW: 6, MEDIUM: 11, HIGH: 19, ULTRA: 25 };
const COST = estimateBytes(512, 512);

export interface Page {
  asset: Detail;
  rank: number;
  used: number;
  opacity: number;
  texture?: Texture;
}

export function createPages(req: Request) {
  const { signal, get } = req;
  const cache = new Set<Page>();
  const failed = new Set<Page>();
  const pending = new Map<Page, AbortController>();
  const decoded = new Map<Page, ImageBitmap>();
  const immediate = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0;
  let lastTime = 0;
  let activity = '';
  let lastPeak = 0;
  let fence: ReturnType<typeof transferFence> | undefined;
  const ready = () => !signal.aborted && req.view().presenting && !document.hidden;

  function load(page: Page) {
    const controller = new AbortController();
    pending.set(page, controller);
    bitmap(page.asset, controller.signal).then(image => {
      if (signal.aborted || controller.signal.aborted) image.close();
      else decoded.set(page, image);
    }).catch(() => {
      if (controller.signal.aborted) return;
      failed.add(page);
      console.warn('Mapa • setor em resolução base', page.asset.file);
    }).finally(() => {
      if (pending.get(page) !== controller) return;
      pending.delete(page);
      if (ready()) get().invalidate();
    });
  }

  function cancelOutstanding() {
    pending.forEach(controller => controller.abort());
    pending.clear();
    decoded.forEach(image => image.close());
    decoded.clear();
  }

  function evict(page: Page) {
    page.texture?.dispose();
    page.texture = undefined;
    page.opacity = 0;
    cache.delete(page);
  }

  return {
    suspend() {
      if (activity === 'suspended') return;
      cancelOutstanding();
      fence?.dispose();
      fence = undefined;
      activity = 'suspended';
      req.report({ phase:'active', suspended:true });
      get().gl.domElement.dataset.ultraState = 'suspended';
    },
    update(candidates: Page[], tier: CommercialMapQualityTier) {
      const now = performance.now();
      const step = immediate ? 1 : Math.min(.32, Math.max(.035, (now - lastTime) / 240));
      lastTime = now;
      frame++;
      const capacity = Math.floor(TILE_BUDGET_MIB[tier] * 1048576 / COST);
      const slots = tier === 'LOW' ? 1 : 2;
      // Hysteresis keeps a nearly tied resident tile ahead of a new candidate.
      const chosen = candidates.sort((a, b) => b.rank - a.rank).slice(0, capacity);
      const wanted = new Set(chosen);
      let moving = false;
      let uploaded = false;
      let waiting = false;
      if (fence?.ready()) {
        fence.dispose();
        fence = undefined;
      }
      for (const [page, image] of decoded) {
        if (!wanted.has(page)) {
          decoded.delete(page);
          image.close();
        }
      }
      for (const [page, controller] of pending) {
        if (wanted.has(page)) continue;
        pending.delete(page);
        controller.abort();
      }
      for (const page of chosen) {
        page.used = frame;
        if (failed.has(page)) continue;
        if (!page.texture) {
          waiting = true;
          const image = decoded.get(page);
          if (!fence && image) {
            decoded.delete(page);
            // At most one upload at a time, including during tier changes.
            if (cache.size >= capacity) {
              const oldest = [...cache].filter(p=>!wanted.has(p)).sort((a,b)=>a.used-b.used);
              while (oldest.length && cache.size >= capacity) evict(oldest.shift()!);
            }
            try {
              page.texture = upload(get().gl, image, true);
            } catch (error) {
              // Only the page failed. The continuous parent is still resident.
              if (signal.aborted || get().gl.getContext().isContextLost()) throw error;
              failed.add(page);
              if (ready()) get().invalidate();
              continue;
            }
            cache.add(page);
            fence = transferFence(get().gl);
            lastPeak = Math.max(lastPeak, cache.size);
            uploaded = true;
          } else if (!image && !pending.has(page) && pending.size + decoded.size < slots) load(page);
        }
        if (page.texture && page.opacity < 1) {
          page.opacity = Math.min(1, page.opacity + step);
          moving ||= page.opacity < 1;
        }
      }
      // Unseen pages survive brief reversals. Retire least-recently used first.
      if (cache.size > capacity) {
        const spare = [...cache].filter(p => !wanted.has(p)).sort((a, b) => a.used - b.used);
        for (const page of spare) {
          if (cache.size <= capacity) break;
          evict(page);
        }
      }
      // The previous transfer must have reached the GPU before another
      // upload. Check memory at the batch boundary only.
      if (fence) waiting = true;
      if (!waiting && activity === 'refining') checkDevice(get().gl);
      if (ready() && (moving || uploaded || decoded.size || fence)) get().invalidate();
      const degraded = failed.size > 0;
      const state = waiting || moving ? 'refining' : degraded ? 'degraded' : 'active';
      if (state !== activity) {
        activity = state;
        req.report(state === 'refining' ? { phase: 'refining' } : { phase: 'active', degraded });
        get().gl.domElement.dataset.ultraState = state === 'refining' ? 'refining' : 'active';
      }
    },
    stats: () => ({
      downloaded: cache.size, peak: lastPeak, pending: pending.size, decoded: decoded.size,
      failed: failed.size, textureBytes: cache.size * COST,
    }),
    dispose() {
      cancelOutstanding();
      fence?.dispose();
      fence = undefined;
      cache.forEach(evict);
    },
  };
}
