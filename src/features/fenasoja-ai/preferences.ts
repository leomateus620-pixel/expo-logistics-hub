import { z } from 'zod';

const options = z.object({
  greeting: z.boolean().default(true),
  silent: z.boolean().default(false),
  textOnly: z.boolean().default(false),
  handsFree: z.boolean().default(false),
  regional: z.boolean().default(false),
  speed: z.number().min(0.75).max(1.35).default(1),
});
export type Preferences = z.infer<typeof options>;
const prefix = 'fenasoja-ai:v1:';
export function preferences(owner: string): Preferences {
  try {
    return options.parse(JSON.parse(localStorage.getItem(prefix + owner) ?? '{}'));
  } catch {
    return options.parse({});
  }
}
export function storePreferences(owner: string, preferences: Preferences) {
  try {
    localStorage.setItem(prefix + owner, JSON.stringify(options.parse(preferences)));
    return true;
  } catch {
    return false;
  }
}
const seen = new Map<string, string>();
const read = (key: string) => {
  try {
    return localStorage.getItem(key) ?? seen.get(key);
  } catch {
    return seen.get(key);
  }
};
export const wasGreeted = (owner: string, sid: string) => read(prefix + 'hello:' + owner) === sid;
export async function oncePerSession(
  owner: string,
  sid: string,
  live: () => boolean,
  show: (returning: boolean) => void,
) {
  const key = prefix + 'hello:' + owner;
  const showIfFirst = () => {
    if (!live() || document.visibilityState === 'hidden' || wasGreeted(owner, sid)) return;
    const returning = !!read(key);
    try {
      localStorage.setItem(key, sid);
    } catch {
      /* fallback in memory */
    }
    seen.set(key, sid);
    show(returning);
  };
  if (navigator.locks?.request) {
    try {
      await navigator.locks.request(key, showIfFirst);
      return;
    } catch {
      /* restricted storage */
    }
  }
  // Older webviews without locks choose the focused tab.
  if (document.hasFocus()) showIfFirst();
}
