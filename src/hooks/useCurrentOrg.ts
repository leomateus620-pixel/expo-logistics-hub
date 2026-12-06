import { isAccessRejection, isTemporaryAccessFailure } from '@/features/portal-auth/accessFailure';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

const ORG_KEY = 'fenasoja_org_id';
/** Vínculos restaurados do cache persistido (antes desta carga da página) não contam como verificados. */
const PAGE_SESSION_STARTED_AT = Date.now();

function readOrgKey(): string | null {
  try {
    return localStorage.getItem(ORG_KEY);
  } catch {
    return null;
  }
}

function writeOrgKey(value: string) {
  try {
    localStorage.setItem(ORG_KEY, value);
  } catch {
    /* Safari private mode pode bloquear o storage */
  }
}

function clearOrgKey() {
  try {
    localStorage.removeItem(ORG_KEY);
  } catch {
    /* noop */
  }
}

export function useCurrentOrg() {
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: membership,
    isError,
    error: queryError,
    dataUpdatedAt,
    refetch,
  } = useQuery({
    queryKey: ['my-org-membership', user?.id],
    queryFn: async ({ signal }) => {
      if (!user) return null;
      const { data, error, status } = await (supabase as any)
        .from('org_members')
        .select('id, org_id, role, nome_exibicao, cargo, organizations(id, nome)')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .abortSignal(signal);
      if (signal.aborted) throw new DOMException('Consulta cancelada', 'AbortError');

      // Falha de rede/serviço: propaga o erro para o react-query tentar de novo.
      // Nunca tratar como "usuário sem organização".
      if (error && !isAccessRejection(error)) throw Object.assign(error, { status });

      if (!data || data.length === 0) {
        // Confirmado com sucesso que não há vínculo: só aqui limpamos o cache local.
        clearOrgKey();
        return null;
      }

      const savedOrgId = readOrgKey();
      const preferred = savedOrgId ? data.find((m: any) => m.org_id === savedOrgId) : null;
      const selected = preferred || data[0];
      writeOrgKey(selected.org_id);
      return selected;
    },
    enabled: !!user,
    staleTime: 60000,
    meta: { persist: false },
    // Cache restaurado de outra carga da página não libera acesso: confirma no servidor.
    refetchOnMount: (query) => (query.state.dataUpdatedAt < PAGE_SESSION_STARTED_AT ? 'always' : true),
    // Falhas de rede/servidor ocupado: até 6 novas tentativas (~30 s) antes de mostrar erro.
    retry: (failureCount, error) => failureCount < 6 && isTemporaryAccessFailure(error),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000) * (0.8 + Math.random() * 0.4),
  });

  const createOrgMutation = useMutation({
    mutationFn: async (nome: string) => {
      if (!user) throw new Error('Not authenticated');
      const { data, error, status } = await (supabase as any).rpc('create_org_with_member', { org_nome: nome });
      if (error) throw error;
      writeOrgKey(data);
      return { id: data };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-org-membership'] });
    },
  });

  const confirmedThisPage = dataUpdatedAt > 0 && dataUpdatedAt >= PAGE_SESSION_STARTED_AT;
  const available = confirmedThisPage && (!isError || isTemporaryAccessFailure(queryError));
  const current = available ? membership : null;
  const orgId = current?.org_id ?? null;
  const orgName = current?.organizations?.nome ?? '';
  const myRole = current?.role ?? null;

  return {
    orgId,
    orgName,
    myRole,
    membership: current,
    isLoading: authLoading || (!!user && !confirmedThisPage && !isError),
    isError,
    verificationError: !!user && isError && !available,
    retryVerification: () => refetch(),
    hasOrg: !!current,
    createOrg: createOrgMutation.mutateAsync,
    isCreating: createOrgMutation.isPending,
  };
}
