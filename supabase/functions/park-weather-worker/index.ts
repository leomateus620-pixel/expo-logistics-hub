import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { collect, type Source, type Result } from './collect.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('PARK_WEATHER_WORKER_TOKEN');
  if (req.method !== 'POST' || !secret || req.headers.get('x-park-weather-token') !== secret)
    return new Response(null, { status: 403 });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const store = {
    async claim(source: Source) {
      const { data, error } = await db.rpc('park_weather_claim', { p_source: source });
      if (error) throw Error('claim_failed');
      return data;
    },
    async finish(source: Source, token: string, r: Result) {
      const { error } = await db.rpc('park_weather_finish', {
        p_source: source,
        p_token: token,
        p_status: r.status,
        p_next: r.next,
        p_modified: r.modified,
        p_source_time: r.sourceTime,
        p_payload: r.payload,
      });
      if (error) throw Error('finish_failed');
    },
  };
  const results = await Promise.allSettled(
    (['forecast', 'station'] as const).map((source) =>
      collect(source, store, fetch, Date.now(), Deno.env.get('INMET_STATION_TOKEN')),
    ),
  );
  const metrics = results.map((r, i) =>
    r.status === 'fulfilled' ? r.value : { source: ['forecast', 'station'][i], outcome: 'storage_failure' },
  );
  console.info('park_weather_cycle', metrics);
  return Response.json(metrics, { status: results.some((r) => r.status === 'rejected') ? 503 : 200 });
});
