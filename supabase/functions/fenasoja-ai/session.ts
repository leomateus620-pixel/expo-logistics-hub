import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { Failure, type Session } from '../_shared/fenasoja-ai/domain.ts';
import { add } from '../_shared/fenasoja-ai/language.ts';
import { weekColumns, weekLimit } from '../_shared/fenasoja-ai/week.ts';
import { databaseFailure } from '../_shared/fenasoja-ai/handler.ts';

const decode = (jwt: string) => JSON.parse(atob(jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')));
function publicKey() {
  const direct =
    Deno.env.get('SUPABASE_PUBLISHABLE_KEY')?.trim() || Deno.env.get('SUPABASE_ANON_KEY')?.trim();
  if (direct?.startsWith('sb_publishable_')) return direct;
  try {
    if (direct?.split('.').length === 3 && decode(direct).role === 'anon') return direct;
    const entries: unknown[] = Object.values(JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}'));
    const k = entries.find((v) => typeof v === 'string' && v.startsWith('sb_publishable_'));
    if (typeof k === 'string') return k;
  } catch {
    /* Deliberately fail closed. */
  }
  throw new Failure('unavailable');
}
const claims = z.object({
  sub: z.string().uuid(),
  role: z.literal('authenticated'),
  session_id: z.string().uuid(),
});
export async function authenticate(bearer: string, signal: AbortSignal): Promise<Session> {
  const url = Deno.env.get('SUPABASE_URL');
  if (!url) throw new Failure('unavailable');
  const client = createClient(url, publicKey(), {
    global: {
      headers: { Authorization: bearer },
      fetch: (url, options) => fetch(url, { ...options, signal, redirect: 'error', cache: 'no-store' }),
    },
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const jwt = bearer.slice(7);
  const { data, error } = await client.auth.getUser(jwt);
  if (error || !data?.user?.id) throw new Failure(error?.status && error.status >= 500 ? 'network' : 'auth');
  if (data.user.is_anonymous || data.user.role !== 'authenticated') throw new Failure('auth');
  // Only consume the claims of the exact token authenticated above.
  const token = claims.safeParse(decode(jwt));
  if (!token.success || token.data.sub !== data.user.id) throw new Failure('auth');
  return {
    actor: data.user.id,
    sessionId: token.data.session_id,
    async visibleWeek(org, from, until) {
      if (!z.string().date().safeParse(from).success || add(from, 7) !== until) throw new Failure('invalid');
      const { data, count, error } = await client
        .from('cronograma_eventos')
        .select(weekColumns, { count: 'exact' })
        .eq('org_id', org)
        .eq('has_exact_date', true)
        .lt('start_date', until)
        .or('start_date.gte.' + add(from, -1) + ',end_date.gte.' + from)
        .order('start_date')
        .order('start_time', { nullsFirst: true })
        .order('id')
        .limit(weekLimit)
        .abortSignal(signal);
      if (error) throw databaseFailure(error.code, error.message);
      if (count === null || count > weekLimit) throw new Failure('unavailable');
      return { count, rows: data };
    },
    async rpc(name, args) {
      const bounded = name.startsWith('fenasoja_ai_daily_')
        ? AbortSignal.any([signal, AbortSignal.timeout(900)])
        : signal;
      const { data, error } = await client.rpc(name, args).abortSignal(bounded);
      if (error) throw databaseFailure(error.code, error.message);
      return data;
    },
  };
}
