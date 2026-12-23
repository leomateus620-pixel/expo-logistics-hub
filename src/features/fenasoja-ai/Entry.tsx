import { Component, lazy, Suspense, useCallback, type ReactNode } from 'react';
import { useLogisticsCycle } from '@/contexts/LogisticsCycleProvider';
import { useLocation } from '@/lib/app-router';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { sessionIdentity } from '@/features/portal-auth/session';
import { useOptionalMeetingCapture } from '@/features/agenda-meeting-intelligence/provider/meetingCaptureContext';
import { supabase } from '@/integrations/supabase/client';
import { isInternalScreen } from './host';
import type { AssistantFetch } from './transport';

// Keep async component failures inside the assistant, without reloading the user's work.
const Assistant = lazy(() => import('./Assistant'));
class Boundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override render() {
    return this.state.broken ? null : this.props.children;
  }
}
export function Entry() {
  const { session, user } = useAuth();
  const { cycleYear } = useLogisticsCycle();
  const sid = sessionIdentity(session);
  const { orgId, isLoading, verificationError } = useCurrentOrg();
  const location = useLocation();
  const capture = useOptionalMeetingCapture();
  const actor = user?.id;
  const post = useCallback<AssistantFetch>(
    async (body, signal) => {
      const { data } = await supabase.auth.getSession();
      const auth = data.session;
      if (!auth || auth.user.id !== actor || sessionIdentity(auth) !== sid || signal.aborted)
        return new Response(null, { status: 401 });
      return fetch(import.meta.env.VITE_SUPABASE_URL + '/functions/v1/fenasoja-ai', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        headers: {
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: 'Bearer ' + auth.access_token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal,
      });
    },
    [actor, sid],
  );
  if (
    import.meta.env.VITE_FENASOJA_AI === 'false' ||
    !actor ||
    !session ||
    isLoading ||
    /^\/(?:equipe-ia|admin\/workers)(?:\/|$)/.test(location.pathname) ||
    /^\/comissoes\/infraestrutura(?:-e-seguranca-do-trabalho)?(?:\/|$)/.test(
      location.pathname,
    ) ||
    !isInternalScreen(location.pathname)
  )
    return null;
  const org = verificationError ? null : orgId;
  const scope = location.pathname.match(/^\/comissoes\/([^/]+)/)?.[1] ?? '';
  const params = new URLSearchParams(location.search);
  const owner = actor + '.' + (org ?? 'unlinked');
  const key = [
    owner,
    sid,
    scope,
    params.get('presidencia'),
    params.get('edicao'),
    params.get('timelineYear'),
    cycleYear,
  ].join('|');
  return (
    <Boundary key={key}>
      <Suspense fallback={null}>
        <Assistant
          owner={owner}
          session={sid}
          org={org}
          post={post}
          meeting={Boolean(capture?.isActive || capture?.panelOpen)}
        />
      </Suspense>
    </Boundary>
  );
}
