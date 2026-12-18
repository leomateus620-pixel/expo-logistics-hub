import { MAP_IDLE_MS } from '../hooks/useMapPresence';

export const PUBLIC_NAVIGATION_SAVE_EVENT = 'public-map-save-navigation';
export interface PublicNavigation {
  savedAt: number;
  position?: [number, number, number];
  target?: [number, number, number];
  zoom?: number;
  fov?: number;
  selectedLotId?: string | null;
  viewMode?: 'map' | 'list';
  scroll?: number;
}

const prefix = 'public-map-navigation:v2:';
const memory = new Map<string, PublicNavigation>();

export async function navigationKey(slug: string, token: string, entry: string) {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith('public-map-navigation:/')) sessionStorage.removeItem(key);
      else if (key?.startsWith(prefix)) readPublicNavigation(key);
    }
  } catch {
    /* storage may be blocked */
  }
  try {
    const bytes = new TextEncoder().encode(JSON.stringify([slug, token, entry]));
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return prefix + Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Without Web Crypto never substitute the raw URL as a storage key.
    return 'volatile:' + Math.random().toString(36).slice(2);
  }
}

export function forgetNavigation(key: string) {
  memory.delete(key);
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* memory only */
  }
}

export function readPublicNavigation(key: string): PublicNavigation | null {
  let value: PublicNavigation | null = memory.get(key) ?? null;
  try {
    if (!value && key.startsWith(prefix)) value = JSON.parse(sessionStorage.getItem(key) ?? 'null');
  } catch {
    /* malformed or unavailable */
  }
  const vector = (v: unknown) =>
    Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n) && Math.abs(n) < 100_000);
  if (
    !value ||
    !Number.isFinite(value.savedAt) ||
    value.savedAt > Date.now() ||
    Date.now() - value.savedAt > MAP_IDLE_MS ||
    ((value.position !== undefined || value.target !== undefined) &&
      (!vector(value.position) || !vector(value.target))) ||
    (value.zoom !== undefined && !(Number.isFinite(value.zoom) && value.zoom > 0 && value.zoom <= 10)) ||
    (value.fov !== undefined && !(Number.isFinite(value.fov) && value.fov >= 1 && value.fov < 180)) ||
    (value.scroll !== undefined && !(Number.isFinite(value.scroll) && value.scroll >= 0 && value.scroll < 1e7)) ||
    (value.viewMode !== undefined && value.viewMode !== 'list' && value.viewMode !== 'map') ||
    (value.selectedLotId != null && (typeof value.selectedLotId !== 'string' || value.selectedLotId.length > 128))
  ) {
    forgetNavigation(key);
    return null;
  }
  return value;
}

export function savePublicNavigation(key: string, part: Partial<PublicNavigation>) {
  const { position, target, zoom, fov, selectedLotId, viewMode, scroll } = {
    ...readPublicNavigation(key),
    ...part,
  };
  const value = { position, target, zoom, fov, selectedLotId, viewMode, scroll, savedAt: Date.now() };
  memory.set(key, value);
  if (memory.size > 32) memory.delete(memory.keys().next().value!);
  if (key.startsWith(prefix)) {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* memory only */
    }
  }
}
