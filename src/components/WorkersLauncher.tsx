import { Suspense } from 'react';
import { useLocation } from '@/lib/app-router';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { isInternalScreen } from '@/lib/isInternalScreen';
import { useWorkersEligibility } from '@/features/workers/useWorkersEligibility';
const SessionRunner = lazyWithRetry(() => import('@/features/workers/WorkersSessionRunner'));

/** Background routines stay active independently of the protected Equipe IA chat. */
export default function WorkersLauncher() {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  const { pathname } = useLocation();
  // Same database rule the server enforces: accounts outside it never poll the routines service.
  const { eligible } = useWorkersEligibility();
  if (!user || !orgId || !eligible || !isInternalScreen(pathname)) return null;
  const owner = `${user.id}:${orgId}`;
  return (
    <Suspense fallback={null}>
      <SessionRunner key={owner} orgId={orgId} userId={user.id} />
    </Suspense>
  );
}
