import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';

/** Admins, CCPF e Comissão Central — decided in the database, never in the browser. */
export function useWorkersEligibility() {
  const { user } = useAuth(); const { orgId } = useCurrentOrg();
  const query = useQuery({
    queryKey: ['workers-eligibility', user?.id, orgId],
    enabled: Boolean(user?.id && orgId),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ai_workers_can_access', { _org_id: orgId! });
      if (error) throw error;
      return data === true;
    },
  });
  return { eligible: query.data === true, isLoading: query.isLoading };
}
