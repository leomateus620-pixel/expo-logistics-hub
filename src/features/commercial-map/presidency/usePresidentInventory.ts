import { isAccessRejection, isTemporaryAccessFailure } from '@/features/portal-auth/accessFailure';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { presidentRpc, type PresidentScope, type ScopedInventory } from './access';

export interface PresidentOwner { userId: string; orgId: string; scope: PresidentScope }

export function usePresidentInventory({ userId, orgId, scope }: PresidentOwner) {
  const client = useQueryClient();
  const key = ['president-inventory', userId, orgId, scope.project_id, scope.commission_id, scope.slug];
  const args = { p_org_id: orgId, p_project_id: scope.project_id, p_slug: scope.slug };
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }): Promise<ScopedInventory | null> => {
      const previous = client.getQueryData<ScopedInventory | null>(key);
      try {
        const result = await presidentRpc('president_map_inventory', { ...args, p_known_revision: previous?.revision ?? null }, signal);
        if (result.lots !== null && result.contexts !== null) return result;
        if (previous && result.revision === previous.revision) return previous;
        throw new Error('Revisão do inventário inconsistente.');
      } catch (error) {
        if (!isAccessRejection(error)) throw error;
        void client.invalidateQueries({ queryKey: ['president-scopes', userId, orgId] });
        return null;
      }
    }, gcTime: 0, staleTime: 0, retry: false, refetchInterval: 60_000, meta: { persist: false },
  });
  return { ...query, data: query.isError && !isTemporaryAccessFailure(query.error) ? undefined : query.data };
}
