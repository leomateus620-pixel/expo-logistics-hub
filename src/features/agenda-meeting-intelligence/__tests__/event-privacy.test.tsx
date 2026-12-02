import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { meetingContext, useMeetingEventPermissions } from '../hooks/useMeetingEventPermissions';
import { agendaMeetingQueryKeys } from '../hooks/useAgendaMeetingSessions';
import { BINDING_KEY, meetingRecoveryStorage, recoverLegacyMeeting } from '../provider/recoveryStorage';

const api = vi.hoisted(() => ({ actor: 'creator', single: vi.fn(), from: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: api.actor } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: () => ({ single: api.single }), from: api.from },
}));

function Entry() {
  const permissions = useMeetingEventPermissions('org', 'event');
  const meeting = meetingContext('org', 'event', permissions);
  return meeting ? <button>Fenasoja Meeting</button> : null;
}

const allowed = { data: { can_read: true, can_operate: true, can_delete: false, can_edit_links: true }, error: null };
const denied = { data: { can_read: false, can_operate: false, can_delete: false, can_edit_links: false }, error: null };

afterEach(() => {
  api.actor = 'creator';
  vi.resetAllMocks();
  localStorage.clear();
});

describe('privacy of meeting data already held by the browser', () => {
  it('closes the entry and drops the event cache on revocation; another account verifies its own grant', async () => {
    const client = new QueryClient();
    api.single.mockResolvedValue(allowed);
    const app = () => <QueryClientProvider client={client}><Entry /></QueryClientProvider>;
    const view = render(app());
    expect(screen.queryByRole('button')).toBeNull();
    await screen.findByRole('button');
    const key = agendaMeetingQueryKeys.detail('creator', 'org', 'event', 'session');
    client.setQueryData(key, { transcript: 'private fixture' });
    api.single.mockResolvedValue(denied);
    await act(async () => { await client.invalidateQueries({ queryKey: ['agenda-meeting-permissions'] }); });
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    expect(client.getQueryData(key)).toBeUndefined();

    api.single.mockResolvedValue(allowed);
    await act(async () => { await client.invalidateQueries({ queryKey: ['agenda-meeting-permissions'] }); });
    await screen.findByRole('button');
    api.actor = 'outside';
    api.single.mockResolvedValue({ data: null, error: new Error('offline') });
    view.rerender(app());
    expect(screen.queryByRole('button')).toBeNull();
    await waitFor(() => expect(client.getQueryState(['agenda-meeting-permissions','org','outside','event'])?.status).toBe('error'));
    expect(screen.queryByRole('button')).toBeNull();
    view.unmount();
    client.clear();
  });

  it('adopts a legacy recording only for its verified owner and keeps separate account and organization stores', async () => {
    const key = 'fenasoja:agenda-meeting:recovery:v1:org:event';
    const raw = JSON.stringify({ sessionId: 'session', orgId: 'org', eventId: 'event' });
    localStorage.setItem(key, raw);
    localStorage.setItem(BINDING_KEY, JSON.stringify({ orgId: 'org', eventId: 'event', eventTitle: 'Private' }));
    const other = meetingRecoveryStorage('other', 'org')!;
    const owner = meetingRecoveryStorage('owner', 'org')!;
    const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), maybeSingle: vi.fn() };
    api.from.mockReturnValue(query);
    query.maybeSingle.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({ data: { id: 'session' } });
    await recoverLegacyMeeting('other', 'org', other);
    expect(other.length).toBe(0);
    expect(localStorage.getItem(key)).toBe(raw);
    await recoverLegacyMeeting('owner', 'org', owner);
    expect(query.eq).toHaveBeenCalledWith('started_by','owner');
    expect(owner.getItem(key)).toBe(raw);
    expect(other.getItem(key)).toBeNull();
    expect(meetingRecoveryStorage('owner','another-org')!.getItem(key)).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem(BINDING_KEY)).toBeNull();
    other.clear();
    expect(owner.getItem(key)).toBe(raw);
  });
});
