import { z } from 'zod';

const options = z.object({
  neutral: z.boolean().default(false),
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
