import { z } from 'zod';

const options = z.object({
  neutral: z.boolean().default(false),
  regional: z.boolean().default(false),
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
