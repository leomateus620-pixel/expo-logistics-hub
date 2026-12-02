import { useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AgendaMeetingEdgeClient } from '../api/AgendaMeetingEdgeClient';
import { createMeetingMutationId } from '../capture/identity';
import type {
  AgendaMeetingSessionDetail,
  AgendaMeetingSessionSummary,
  AgendaMeetingMemberOption,
} from '../types';

export const agendaMeetingQueryKeys = {
  all: ['agenda-meeting-intelligence'] as const,
  event: (userId: string | null, orgId: string | null, eventId: string | null) =>
    [...agendaMeetingQueryKeys.all, userId, orgId, eventId] as const,
  sessions: (userId: string | null, orgId: string | null, eventId: string | null) =>
    [...agendaMeetingQueryKeys.event(userId, orgId, eventId), 'sessions'] as const,
  detail: (userId: string | null, orgId: string | null, eventId: string | null, sessionId: string | null) =>
    [...agendaMeetingQueryKeys.event(userId, orgId, eventId), 'detail', sessionId] as const,
};

export function useAgendaMeetingMemberOptions(orgId: string | null, enabled = true) {
  const { user } = useAuth();
  return useQuery<AgendaMeetingMemberOption[]>({
    queryKey: [...agendaMeetingQueryKeys.all,'member-options',user?.id,orgId],
    enabled: Boolean(enabled && orgId),
    queryFn: async () => {
      if (!orgId) return [];
      const { data,error } = await supabase
        .from('org_members_safe')
        .select('user_id,nome_exibicao')
        .eq('org_id',orgId)
        .eq('is_active',true)
        .order('nome_exibicao');
      if (error) throw error;
      return (data ?? []).flatMap((member) =>
        member.user_id && member.nome_exibicao
          ? [{ userId: member.user_id,name: member.nome_exibicao }]
          : []
      );
    },
    staleTime: 30_000,
    meta: { persist: false },
  });
}

export interface UseAgendaMeetingSessionsOptions {
  orgId: string | null;
  eventId: string | null;
  enabled?: boolean;
  staleTime?: number;
  client?: AgendaMeetingEdgeClient;
  refetchInterval?: number | false | ((sessions: AgendaMeetingSessionSummary[] | undefined) => number | false);
}

export interface UseAgendaMeetingSessionDetailOptions extends Omit<UseAgendaMeetingSessionsOptions, 'refetchInterval'> {
  sessionId: string | null;
  /** Poll while the backend is still transcribing or generating the report. */
  refetchInterval?: (detail: AgendaMeetingSessionDetail | undefined) => number | false;
}

function buildSessionDetail(
  result: Awaited<ReturnType<AgendaMeetingEdgeClient['detail']>>,
): AgendaMeetingSessionDetail {
  const versions = result.transcriptVersions.map((version) => ({
    ...version,
    segments: result.transcriptSegments.filter(
      (segment) => segment.transcriptVersionId === version.id,
    ),
  }));
  return {
    ...result.session,
    transcriptVersions: versions,
    minutesVersions: result.minutesVersions,
    insights: result.insights,
    actionItems: result.actions,
    artifacts: result.artifacts ?? [],
  };
}

export function useAgendaMeetingSessions(options: UseAgendaMeetingSessionsOptions) {
  const client = useMemo(() => options.client ?? new AgendaMeetingEdgeClient(), [options.client]);
  const enabled = Boolean(options.enabled !== false && options.orgId && options.eventId);

  const { user } = useAuth();
  const interval = options.refetchInterval;
  return useQuery<AgendaMeetingSessionSummary[]>({
    queryKey: agendaMeetingQueryKeys.sessions(user?.id ?? null, options.orgId, options.eventId),
    enabled: enabled && Boolean(user),
    queryFn: async () => {
      if (!options.orgId || !options.eventId) return [];
      const result = await client.list({
        mutationId: createMeetingMutationId(),
        orgId: options.orgId,
        eventId: options.eventId,
      });
      return result.sessions;
    },
    staleTime: options.staleTime ?? 15_000,
    retry: 1,
    refetchInterval: typeof interval === 'function' ? (query) => interval(query.state.data) : interval ?? false,
    meta: { persist: false },
  });
}

export function useAgendaMeetingSessionDetail(options: UseAgendaMeetingSessionDetailOptions) {
  const client = useMemo(() => options.client ?? new AgendaMeetingEdgeClient(), [options.client]);
  const enabled = Boolean(
    options.enabled !== false && options.orgId && options.eventId && options.sessionId,
  );

  const { user } = useAuth();
  return useQuery<AgendaMeetingSessionDetail>({
    queryKey: agendaMeetingQueryKeys.detail(user?.id ?? null, options.orgId, options.eventId, options.sessionId),
    enabled: enabled && Boolean(user),
    queryFn: async () => {
      if (!options.orgId || !options.eventId || !options.sessionId) {
        throw new Error('meeting_detail_context_required');
      }
      return buildSessionDetail(
        await client.detail({
          mutationId: createMeetingMutationId(),
          orgId: options.orgId,
          eventId: options.eventId,
          sessionId: options.sessionId,
        }),
      );
    },
    staleTime: options.staleTime ?? 10_000,
    retry: 1,
    refetchInterval: options.refetchInterval ? (query) => options.refetchInterval?.(query.state.data) ?? false : false,
    meta: { persist: false },
  });
}
