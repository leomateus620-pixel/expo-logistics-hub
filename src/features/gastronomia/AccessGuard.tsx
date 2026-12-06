import { Navigate, useLocation } from 'react-router-dom';
import { isLoginResume } from '@/features/portal-auth/loginReturn';
import { useEffect, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import ModuleNotAuthorizedPage from '@/components/commissions/ModuleNotAuthorizedPage';
import { type CommissionModule } from '@/modules/commissions/commissionRegistry';
import { useGastroContext } from './context';

export default function GastroAccessGuard({
  children,
  module,
}: {
  children: ReactNode;
  module: CommissionModule;
}) {
  const context = useGastroContext();
  const { state } = useLocation();
  const client = useQueryClient();
  const revoked = context.isSuccess && context.data === null;
  useEffect(() => {
    if (revoked || (context.isError && !context.data))
      client.removeQueries({
        predicate: (q) => q.queryKey[0] === 'gastronomia' && q.queryKey[2] !== 'context',
      });
  }, [revoked, context.isError, context.data, client]);
  if (context.isError && context.data === undefined)
    return (
      <main className="p-6">
        <h1>Erro ao consultar o acesso à Gastronomia</h1>
        <Button onClick={() => context.refetch()}>Tentar novamente</Button>
      </main>
    );
  if (context.isPending)
    return (
      <p role="status" className="p-6">
        Consultando acesso à Gastronomia…
      </p>
    );
  if (!context.data) return isLoginResume(state) ? <Navigate to="/portal" replace /> : <ModuleNotAuthorizedPage module={module} />;
  return <>{children}</>;
}
