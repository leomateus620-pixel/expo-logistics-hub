import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { HOUR, type Reading, type Run } from './series';

const time = z.string().refine((s) => Number.isFinite(Date.parse(s)));
const value = z.number().finite().nullable();
const run = z
  .object({
    capturedAt: time,
    sourceTime: time,
    source: z.literal('MET Norway'),
    model: z.literal('ECMWF'),
    hours: z.array(
      z.object({
        start: z.number().int(),
        mm: value,
        chance: value,
        temp: value,
        feels: value,
        humidity: value,
        wind: value,
        gust: value,
        symbol: z.string().nullable(),
      }),
    ),
  })
  .nullable();
const rain = z.object({ through: time, rows: z.array(z.object({ endedAt: time, mm: value })) });
const contracts = { current: run, history: z.array(time), run, rain };
interface Data {
  current: Run | null;
  history: string[];
  run: Run | null;
  rain: { through: string; rows: Reading[] };
}
export function useWeatherRead<K extends keyof typeof contracts>(
  owner: string,
  view: K,
  enabled: boolean,
  at?: string,
) {
  return useQuery({
    meta: { persist: false },
    queryKey: ['park-weather', owner, view, at ?? null],
    queryFn: async (): Promise<Data[K]> => {
      const { data, error } = await supabase.rpc('park_weather_read', {
        p_view: view,
        ...(at ? { p_at: at } : {}),
      });
      if (error) throw error;
      return contracts[view].parse(data) as Data[K];
    },
    enabled,
    staleTime: HOUR,
    gcTime: HOUR,
    refetchInterval: enabled && view !== 'run' ? HOUR : false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}
