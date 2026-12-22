import { Navigate, useLocation } from '@/lib/app-router';
import { isLoginResume } from '@/features/portal-auth/loginReturn';
import type { ReactNode } from 'react';
import { AuthStatus } from '@/features/portal-auth/AuthStatus';
import { useModuleAccess } from '@/hooks/useModuleAccess';
import type { CommissionModule } from '@/modules/commissions/commissionRegistry';
import ModuleNotAuthorizedPage from './ModuleNotAuthorizedPage';

interface ModuleAccessGuardProps {
  module?: CommissionModule;
  adminArea?: boolean;
  children: ReactNode;
}

export default function ModuleAccessGuard({ module, adminArea = false, children }: ModuleAccessGuardProps) {
  const { state } = useLocation();
  const { canAccess, isLoading } = useModuleAccess(module, adminArea);

  if (isLoading) return <AuthStatus settled message="Verificando seus acessos…" />;

  if (!canAccess) {
    if (isLoginResume(state)) return <Navigate to="/portal" replace />;
    return <ModuleNotAuthorizedPage module={module} adminArea={adminArea} />;
  }

  return <>{children}</>;
}
