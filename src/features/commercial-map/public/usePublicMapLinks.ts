import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { fetchPublicMapLinks } from './publicMapAdminService';

export function usePublicMapLinks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['public-map-admin', 'links', user?.id],
    queryFn: fetchPublicMapLinks,
    enabled: Boolean(user),
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
}
