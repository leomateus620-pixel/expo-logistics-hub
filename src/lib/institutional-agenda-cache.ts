import type { QueryClient } from '@tanstack/react-query';

/** Revalidate added AND removed units, including inactive cached workspaces. */
export async function invalidateInstitutionalAgendas(client: QueryClient, orgId?: string | null) {
  await Promise.all([
    ...['unit-agenda', 'unit-metrics', 'cronograma-eventos', 'cronograma-agenda-access', 'agenda-meeting-permissions', 'venue-operations', 'restaurant-event-alert']
      .map(key => client.invalidateQueries({ queryKey: orgId ? [key, orgId] : [key] })),
    client.invalidateQueries({ predicate: q => q.queryKey[0] === 'gastronomia' && q.queryKey[3] === 'agenda' && (!orgId || q.queryKey[4] === orgId) }),
    client.invalidateQueries({ queryKey: ['notifications'] }),
  ]);
}
