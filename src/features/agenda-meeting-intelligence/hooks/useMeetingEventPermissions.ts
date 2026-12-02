import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { agendaMeetingQueryKeys } from './useAgendaMeetingSessions';

export async function fetchMeetingEventPermissions(orgId: string, eventId: string) {
  const { data, error } = await supabase.rpc('agenda_meeting_event_permissions', {
    p_org_id: orgId, p_event_id: eventId,
  }).single();
  if (error) throw error;
  return data;
}

export function useMeetingEventPermissions(orgId?: string | null, eventId?: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;
  const query = useQuery({
    queryKey: ['agenda-meeting-permissions', orgId, userId, eventId],
    enabled: Boolean(userId && orgId && eventId),
    queryFn: () => fetchMeetingEventPermissions(orgId!, eventId!),
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 10_000,
    meta: { persist: false },
  });

  const verified = userId && orgId && eventId && query.isFetchedAfterMount && query.isSuccess && query.fetchStatus !== 'paused'
    ? query.data : undefined;
  useEffect(() => {
    if (orgId && eventId && userId && (query.isError || verified?.can_read === false)) {
      queryClient.removeQueries({ queryKey: agendaMeetingQueryKeys.event(userId, orgId, eventId) });
    }
  }, [eventId, orgId, query.isError, queryClient, userId, verified?.can_read]);
  return verified;
}

export function meetingContext(orgId: string | null, eventId: string | null, access: ReturnType<typeof useMeetingEventPermissions>) {
  if (!orgId || !eventId || !access?.can_read) return undefined;
  return {
    orgId, eventId, persistedEvent: true,
    canRecord: access.can_operate, canReview: access.can_operate, canDelete: access.can_delete,
  };
}
