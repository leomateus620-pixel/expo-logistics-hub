import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { AuthStatus, SessionVerificationError } from '@/features/portal-auth/AuthStatus';
import { recognizeLoginReturn } from '@/features/portal-auth/loginReturn';

export default function AuthGuard({ children }: { children: ReactNode }) {
  const { user, loading, verificationError, signedOut } = useAuth();
  const location = useLocation();

  if (verificationError) return <SessionVerificationError />;
  if (loading) return <AuthStatus />;
  if (!user) {
    const returnTo = signedOut ? null : recognizeLoginReturn(location.pathname + location.search + location.hash);
    return <Navigate to="/login" replace state={{ returnTo }} />;
  }
  return <>{children}</>;
}
