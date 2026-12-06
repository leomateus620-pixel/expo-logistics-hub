import { act, render, screen, waitFor } from '@testing-library/react';
import type { Session } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/contexts/AuthProvider';
import { useAuth } from '@/hooks/useAuth';
import { observeSessionResponse } from './sessionRejection';
import { hasPendingWelcome, markWelcomeSeen, startPasswordWelcome } from './session';

const sdk = vi.hoisted(() => ({
  subscriber: (_event: string, _session: Session | null) => {},
  getSession: vi.fn(), signOut: vi.fn(), rpc: vi.fn(), from: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: sdk.getSession, signOut: sdk.signOut,
      onAuthStateChange: (callback: typeof sdk.subscriber) => {
        sdk.subscriber = callback;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
    from: sdk.from, rpc: (...args: unknown[]) => ({ abortSignal: () => sdk.rpc(...args) }),
  },
}));

function makeSession(user: string, sessionId: string, renewal = false) {
  return { user: { id: user }, access_token: `test.${btoa(JSON.stringify({ session_id: sessionId, renewed: renewal }))}.test` } as Session;
}

function valid(duration = 180_000) {
  return { data: { remaining_ms: duration }, error: null, status: 200 };
}

function Probe() {
  const auth = useAuth();
  return <><output>{auth.verificationError ? 'error' : auth.loading ? 'loading' : auth.user?.id ?? (auth.expired ? 'expired' : 'anonymous')}</output>
    <button onClick={auth.retryVerification}>Retry</button></>;
}
function renderAuth() {
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><AuthProvider><Probe /></AuthProvider></QueryClientProvider>);
  return client;
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  sdk.getSession.mockResolvedValue({ data: { session: makeSession('person-a', 'session-a') }, error: null });
  sdk.signOut.mockResolvedValue({ error: null });
  sdk.rpc.mockResolvedValue(valid());
  sdk.from.mockReturnValue({ select: () => ({ eq: () => ({ eq: async () => ({ data: [] }) }) }) });
});
afterEach(() => vi.useRealTimers());

it('restores identity only after the server has checked the session', async () => {
  let verify!: (value: unknown) => void;
  sdk.rpc.mockReturnValueOnce(new Promise((resolve) => { verify = resolve; }));
  renderAuth();
  await waitFor(() => expect(sdk.rpc).toHaveBeenCalledOnce());
  expect(screen.getByRole('status')).toHaveTextContent('loading');
  await act(async () => { verify(valid()); });
  expect(screen.getByRole('status')).toHaveTextContent('person-a');
});

it('treats connection failure as recoverable and flushes cache on user change and cross-tab logout', async () => {
  sdk.rpc.mockResolvedValueOnce({ data: null, error: { code: '' }, status: 0 });
  const client = renderAuth();
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('error'));
  expect(sdk.signOut).not.toHaveBeenCalled();
  await act(async () => { screen.getByText('Retry').click(); });
  expect(screen.getByRole('status')).toHaveTextContent('person-a');
  client.setQueryData(['private', 'a'], 'previous account');
  await act(async () => { sdk.subscriber('SIGNED_IN', makeSession('person-b', 'session-b')); });
  expect(client.getQueryData(['private', 'a'])).toBeUndefined();
  expect(screen.getByRole('status')).toHaveTextContent('person-b');
  await act(async () => { sdk.subscriber('SIGNED_OUT', null); });
  expect(screen.getByRole('status')).not.toHaveTextContent('person-b');
});

it('keeps the original deadline through a token refresh and expires an open tab', async () => {
  vi.useFakeTimers();
  sdk.rpc.mockResolvedValue(valid(300));
  renderAuth();
  await act(async () => {});
  expect(screen.getByRole('status')).toHaveTextContent('person-a');
  await act(async () => { await vi.advanceTimersByTimeAsync(200); sdk.subscriber('TOKEN_REFRESHED', makeSession('person-a', 'session-a', true)); });
  expect(screen.getByRole('status')).toHaveTextContent('person-a');
  expect(sdk.rpc).toHaveBeenCalledOnce();
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  expect(screen.getByRole('status')).toHaveTextContent('expired');
  expect(sdk.signOut).toHaveBeenCalledWith({ scope: 'local' });
});

it('keeps a verified session mounted through a brief connection drop', async () => {
  vi.useFakeTimers();
  sdk.rpc.mockResolvedValueOnce(valid())
    .mockResolvedValueOnce({ data: null, error: { code: '', message: 'Failed to fetch' }, status: 0 })
    .mockResolvedValue(valid());
  renderAuth();
  await act(async () => {});
  expect(screen.getByRole('status')).toHaveTextContent('person-a');
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(sdk.rpc).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('status')).toHaveTextContent('person-a');
  await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
  expect(sdk.rpc).toHaveBeenCalledTimes(3);
  expect(screen.getByRole('status')).toHaveTextContent('person-a');
  expect(sdk.signOut).not.toHaveBeenCalled();
});

it('consumes the welcome once per login and organization', () => {
  startPasswordWelcome('session-login');
  expect(hasPendingWelcome('session-login', 'org-a')).toBe(true);
  markWelcomeSeen('session-login', 'org-a');
  expect(hasPendingWelcome('session-login', 'org-a')).toBe(false);
  expect(hasPendingWelcome('session-login', 'org-b')).toBe(true);
  expect(hasPendingWelcome('different-session', 'org-a')).toBe(false);
});


it('coalesces resume events and ignores a late result from the preceding session', async () => {
  vi.useFakeTimers();
  renderAuth();
  await act(async () => {});
  await act(async () => { await vi.advanceTimersByTimeAsync(6000); window.dispatchEvent(new Event('focus')); });
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pageshow')); });
  expect(sdk.rpc).toHaveBeenCalledTimes(2);
  let finish!: (value: unknown) => void;
  sdk.rpc.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await act(async () => { await vi.advanceTimersByTimeAsync(6000); window.dispatchEvent(new Event('online')); });
  await act(async () => { sdk.subscriber('SIGNED_IN', makeSession('person-b', 'session-b')); });
  await act(async () => { finish(valid(0)); });
  expect(screen.getByRole('status')).toHaveTextContent('person-b');
  expect(sdk.signOut).not.toHaveBeenCalled();
});

it('enforces the verified deadline even while a background request is hung', async () => {
  vi.useFakeTimers();
  sdk.rpc.mockResolvedValueOnce(valid(61_000)).mockReturnValueOnce(new Promise(() => {}));
  renderAuth();
  await act(async () => {});
  await act(async () => { await vi.advanceTimersByTimeAsync(61_000); });
  expect(screen.getByRole('status')).toHaveTextContent('expired');
});

it('handles a definitive rejection from a protected operation only for the current request owner', async () => {
  const client = renderAuth();
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('person-a'));
  const ended = () => new Response(JSON.stringify({ code: 'PT401', message: 'FENASOJA_SESSION_ENDED' }), { status: 401 });
  const authorization = (user: string, id: string) => 'Bearer ' + makeSession(user, id).access_token;
  await act(async () => { sdk.subscriber('SIGNED_IN', makeSession('person-b', 'session-b')); });
  await act(async () => observeSessionResponse(ended(), authorization('person-a', 'session-a')));
  expect(screen.getByRole('status')).toHaveTextContent('person-b');
  client.setQueryData(['private'], true);
  await act(async () => observeSessionResponse(ended(), authorization('person-b', 'session-b')));
  expect(screen.getByRole('status')).toHaveTextContent('expired');
  expect(client.getQueryData(['private'])).toBeUndefined();
});
