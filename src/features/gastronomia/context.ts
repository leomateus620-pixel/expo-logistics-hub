import { useQuery } from '@tanstack/react-query';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { useAuth } from '@/hooks/useAuth';
import { isAccessRejection, isTemporaryAccessFailure } from '@/features/portal-auth/accessFailure';
import { supabase } from '@/integrations/supabase/client';

export interface GastroContext {
  project_id: string;
  org_id: string;
  edition: number;
  starts_on: string | null;
  ends_on: string | null;
  version: number;
}
export function useGastroContext(enabled = true) {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  const query = useQuery({
    queryKey: ['gastronomia', user?.id, 'context', orgId],
    queryFn: async ({ signal }) => {
      const { data, error, status } = await supabase.rpc('gastro_context', { p_org: orgId! }).abortSignal(signal);
      if (error && isAccessRejection(error)) return null;
      if (error) throw Object.assign(error, { status });
      return data as unknown as GastroContext | null;
    },
    enabled: enabled && Boolean(user && orgId),
    meta: { persist: false },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 30000,
    retry: 1,
  });
  return { ...query, data: query.isError && !isTemporaryAccessFailure(query.error) ? undefined : query.data };
}
