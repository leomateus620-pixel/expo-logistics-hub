import { Suspense } from 'react';
import { useLocation } from '@/lib/app-router';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { isInternalScreen } from '@/lib/isInternalScreen';
const SessionRunner = lazyWithRetry(() => import('@/features/workers/WorkersSessionRunner'));

/** Background routines stay active independently of the protected Equipe IA chat. */
export default function WorkersLauncher() {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  const { pathname } = useLocation();
  if (!user || !orgId || !isInternalScreen(pathname)) return null;
  const owner = `${user.id}:${orgId}`;
  return (
    <Suspense fallback={null}>
      <SessionRunner key={owner} orgId={orgId} userId={user.id} />
    </Suspense>
  );
}
