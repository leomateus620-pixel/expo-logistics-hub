import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { DEFAULT_MAP_PREFERENCES, type MapPreferences } from './mapPreferences';

const columns = 'quality,appearance,rain_enabled,night_enabled,hydrology_enabled';

function preferences(row: { quality: string; appearance: string; rain_enabled: boolean; night_enabled: boolean; hydrology_enabled: boolean }): MapPreferences {
  if (row.quality !== 'auto' && row.quality !== 'fluidity' && row.quality !== 'detail') throw new Error('Qualidade de mapa desconhecida.');
  if (row.appearance !== 'classic' && row.appearance !== 'warm-natural') throw new Error('Aparência de mapa desconhecida.');
  return { quality: row.quality, appearance: row.appearance, rain_enabled: row.rain_enabled, night_enabled: row.night_enabled, hydrology_enabled: row.hydrology_enabled };
}

export function useMapPreferences() {
  const { user } = useAuth();
  const client = useQueryClient();
  const userId = user?.id;
  const key = ['commercial-map-preferences', userId];
  const query = useQuery({
    queryKey: key, enabled: Boolean(userId),
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('commercial_map_user_preferences')
        .select(columns).eq('user_id', userId!).limit(1).abortSignal(signal);
      if (error) throw error;
      return data?.length ? preferences(data[0]) : DEFAULT_MAP_PREFERENCES;
    },
    staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: false, retry: 1, meta: { persist: false },
  });
  const save = async (draft: MapPreferences, signal: AbortSignal) => {
    if (!userId) throw new Error('Entre na sua conta para salvar.');
    const { data, error } = await supabase.from('commercial_map_user_preferences')
      .upsert({ ...draft, user_id: userId }, { onConflict: 'user_id' }).select(columns).abortSignal(signal).single();
    if (error || !data) throw error ?? new Error('Resposta vazia ao salvar.');
    if (!signal.aborted) client.setQueryData(key, preferences(data));
  };
  return { query, save };
}
