import { useQuery } from '@tanstack/react-query';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { useAuth } from '@/hooks/useAuth';
import { gastroRpc } from './shared';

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
  return useQuery({
    queryKey: ['gastronomia', user?.id, 'context', orgId],
    queryFn: () => gastroRpc<GastroContext | null>('gastro_context', { p_org: orgId }),
    enabled: enabled && Boolean(user && orgId),
    meta: { persist: false },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 30000,
    retry: 1,
  });
}
