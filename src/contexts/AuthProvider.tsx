import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthError, User, Session } from '@supabase/supabase-js';
import { clearWelcomeUnless, sessionIdentity, startPasswordWelcome } from '@/features/portal-auth/session';
import { onSessionEnded } from '@/features/portal-auth/sessionRejection';
import { SELECTED_COMMISSION_STORAGE_KEY } from '@/modules/commissions/commissionRegistry';

const QUERY_CACHE_KEY = 'fenasoja-query-cache';
const LAST_USER_KEY = 'fenasoja-last-user-id';
const ORG_KEY = 'fenasoja_org_id';
const ENDED_SESSION_KEY = 'fenasoja-ended-session';
// Bounds detection in an idle, online tab. Protected operations check on the server.
const CHECK_INTERVAL_MS = 60_000;
const RESUME_COALESCE_MS = 5_000;
// A verified session survives transient check failures (weak signal, brief offline) until its server deadline.
const RETRY_INTERVAL_MS = 10_000;

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAdmin: boolean;
  verificationError: boolean;
  expired: boolean;
  signedOut: boolean;
  retryVerification: () => void;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signOut: () => Promise<void>;
}

type SessionCheck = { key: string; result: 'valid' | 'error' };
type EndedSession = { key: string; expired: boolean };
const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function rememberedUser() {
  try { return localStorage.getItem(LAST_USER_KEY); } catch { return null; }
}

function endedSession(): EndedSession | null {
  try {
    return JSON.parse(localStorage.getItem(ENDED_SESSION_KEY) ?? 'null') as EndedSession | null;
  } catch { return null; }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [candidate, setCandidate] = useState<Session | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [initialError, setInitialError] = useState(false);
  const [expired, setExpired] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [checked, setChecked] = useState<SessionCheck | null>(null);
  const [administrator, setAdministrator] = useState<{ userId: string; allowed: boolean } | null>(null);
  const currentKey = useRef<string | null>(null);
  const owner = useRef(rememberedUser());
  const generation = useRef(0);
  const latestToken = useRef<string>(undefined);
  const verifyCurrent = useRef<() => void>(undefined);
  const ignoredSession = useRef<string | null>(null);

  const clearPrivateState = useCallback(() => {
    void client.cancelQueries();
    client.clear();
    try {
      localStorage.removeItem(QUERY_CACHE_KEY);
      localStorage.removeItem(ORG_KEY);
      localStorage.removeItem(LAST_USER_KEY);
      localStorage.removeItem(SELECTED_COMMISSION_STORAGE_KEY);
      sessionStorage.removeItem('fenasoja-workers-unlock');
    } catch { /* Private queries also live in the scoped in-memory cache. */ }
  }, [client]);

  const receiveSession = useCallback((next: Session | null, isInitial = false) => {
    let key = sessionIdentity(next);
    const ended = endedSession();
    if (key && (ignoredSession.current === key || ended?.key === key)) {
      if (currentKey.current && currentKey.current !== key) return;
      setExpired(ended?.expired === true);
      setSignedOut(ended?.expired !== true);
      key = null;
      next = null;
    }
    generation.current++;
    latestToken.current = next?.access_token;
    const userId = next?.user.id ?? null;
    if (isInitial && !next && owner.current && !ended) setExpired(true);
    if (owner.current !== userId || (currentKey.current && currentKey.current !== key)) {
      clearPrivateState();
      owner.current = userId;
    }
    if (currentKey.current !== key) {
      setChecked(null);
      setAdministrator(null);
      currentKey.current = key;
      if (key) {
        setSignedOut(false);
        setExpired(false);
      }
    }
    clearWelcomeUnless(key);
    setCandidate(next);
    setRestoring(false);
    setInitialError(false);
  }, [clearPrivateState]);

  const restore = useCallback(async () => {
    setRestoring(true);
    setInitialError(false);
    const request = ++generation.current;
    const { data, error } = await supabase.auth.getSession();
    if (request !== generation.current) return;
    if (error && (error.name === 'AuthRetryableFetchError' || (error.status ?? 0) >= 500)) {
      setRestoring(false);
      setInitialError(true);
      return;
    }
    receiveSession(data.session, true);
  }, [receiveSession]);

  useEffect(() => {
    let observed = false;
    try { localStorage.removeItem(QUERY_CACHE_KEY); } catch { /* Optional legacy cache. */ }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'INITIAL_SESSION' && !next) {
        // The SDK reports a null initial event even if storage/refresh failed.
        // Its explicit result distinguishes an unavailable service from a signed-out browser.
        return;
      }
      observed = true;
      if (event === 'SIGNED_OUT' && currentKey.current) {
        const ended = endedSession();
        const explicit = ended?.key === currentKey.current && !ended.expired;
        setSignedOut(explicit);
        setExpired(!explicit);
      }
      receiveSession(next, event === 'INITIAL_SESSION');
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (observed) return;
      if (error && (error.name === 'AuthRetryableFetchError' || (error.status ?? 0) >= 500)) {
        setInitialError(true);
        setRestoring(false);
      } else receiveSession(data.session, true);
    });
    const syncSignOut = (event: StorageEvent) => {
      if (event.key !== ENDED_SESSION_KEY || !currentKey.current) return;
      const ended = endedSession();
      if (!ended || ended.key !== currentKey.current) return;
      setExpired(ended.expired);
      setSignedOut(!ended.expired);
      receiveSession(null);
    };
    window.addEventListener('storage', syncSignOut);
    return () => {
      observed = true;
      generation.current++;
      subscription.unsubscribe();
      window.removeEventListener('storage', syncSignOut);
    };
  }, [receiveSession]);

  const terminate = useCallback(async (wasExpired: boolean) => {
    ignoredSession.current = currentKey.current;
    if (ignoredSession.current) {
      try {
        localStorage.setItem(ENDED_SESSION_KEY, JSON.stringify({ key: ignoredSession.current, expired: wasExpired }));
      } catch { /* The SDK also synchronizes successful sign-out. */ }
    }
    clearWelcomeUnless();
    clearPrivateState();
    setChecked(null);
    setExpired(wasExpired);
    setSignedOut(!wasExpired);
    receiveSession(null);
    await supabase.auth.signOut(wasExpired ? { scope: 'local' } : undefined);
  }, [clearPrivateState, receiveSession]);

  useEffect(() => onSessionEnded(authorization => {
    if (currentKey.current && authorization === `Bearer ${latestToken.current}`) void terminate(true);
  }), [terminate]);

  const key = sessionIdentity(candidate);
  useEffect(() => {
    if (!key) return;
    let active = true;
    let busy = false;
    let verified = false;
    let failures = 0;
    let nextResumeAt = 0;
    let deadline = Infinity;
    let wallDeadline = Infinity;
    let expiryTimer: ReturnType<typeof setTimeout>;
    let request: AbortController | undefined;
    const remainingTime = () => Math.min(deadline - performance.now(), wallDeadline - Date.now());
    const expire = () => {
      if (!active || currentKey.current !== key) return;
      const remaining = remainingTime();
      if (remaining <= 0) void terminate(true);
      else expiryTimer = setTimeout(expire, Math.min(remaining, 2_147_483_647));
    };
    let timer: ReturnType<typeof setTimeout>;

    const verify = async () => {
      if (!active || currentKey.current !== key) return;
      if (remainingTime() <= 0) {
        void terminate(true);
        return;
      }
      if (busy) return;
      busy = true;
      const token = latestToken.current;
      request = new AbortController();
      const timeout = setTimeout(() => request?.abort(), 15_000);
      clearTimeout(timer);
      try {
        const started = performance.now();
        const wallStarted = Date.now();
        const { data, error, status } = await supabase.rpc('fenasoja_session_status').abortSignal(request.signal);
        if (!active || currentKey.current !== key) return;
        if (status === 401 || error?.code === 'PGRST301' || error?.code === 'PGRST303') {
          // A rotated access token can be rejected after a successful SDK refresh.
          if (latestToken.current === token) {
            if (error?.code === 'PT401') { void terminate(true); return; }
            const refreshed = await supabase.auth.refreshSession();
            if (!active || currentKey.current !== key) return;
            if (refreshed.error && (refreshed.error.status === 400 || refreshed.error.status === 401 || refreshed.error.status === 403)) {
              void terminate(true);
              return;
            }
          }
          throw new Error('Session needs verification');
        }
        const remaining = data && typeof data === 'object' && !Array.isArray(data) ? data.remaining_ms : null;
        if (error || typeof remaining !== 'number' || !Number.isFinite(remaining)) throw new Error('Session verification failed');
        deadline = Math.min(deadline, started + remaining);
        wallDeadline = Math.min(wallDeadline, wallStarted + remaining);
        if (remainingTime() <= 0) {
          void terminate(true);
          return;
        }
        verified = true;
        clearTimeout(expiryTimer);
        expire();
        failures = 0;
        setChecked(previous => previous?.key === key && previous.result === 'valid' ? previous : { key, result: 'valid' });
        try { if (owner.current) localStorage.setItem(LAST_USER_KEY, owner.current); } catch { /* storage is optional */ }
      } catch {
        failures++;
        // Keep an already verified session mounted: the local deadline still ends it on time,
        // and explicit rejections (401/PGRST301/PGRST303) still terminate it above.
        if (active && currentKey.current === key && !verified) setChecked({ key, result: 'error' });
      } finally {
        clearTimeout(timeout);
        busy = false;
        if (active && currentKey.current === key) {
          const interval = failures ? Math.min(CHECK_INTERVAL_MS, RETRY_INTERVAL_MS * 2 ** Math.min(failures - 1, 3)) : CHECK_INTERVAL_MS;
          nextResumeAt = performance.now() + (failures ? interval : RESUME_COALESCE_MS);
          timer = setTimeout(verify, interval);
        }
      }
    };

    const recheck = () => {
      if (document.visibilityState !== 'hidden' && (remainingTime() <= 0 || performance.now() >= nextResumeAt)) void verify();
    };
    verifyCurrent.current = verify;
    void verify();
    window.addEventListener('focus', recheck);
    window.addEventListener('online', recheck);
    window.addEventListener('pageshow', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      active = false;
      verifyCurrent.current = undefined;
      request?.abort();
      clearTimeout(expiryTimer);
      clearTimeout(timer);
      window.removeEventListener('focus', recheck);
      window.removeEventListener('online', recheck);
      window.removeEventListener('pageshow', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [key, terminate]);

  const session = checked?.key === key && checked?.result === 'valid' ? candidate : null;
  const user = session?.user ?? null;
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').then(({ data }) => {
      if (active) setAdministrator({ userId, allowed: Boolean(data?.length) });
    });
    return () => { active = false; };
  }, [userId]);

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    const newKey = sessionIdentity(data.session);
    if (!error && data.session && newKey) {
      setExpired(false);
      startPasswordWelcome(newKey);
      receiveSession(data.session);
    }
    return { error };
  };

  const verificationError = initialError || Boolean(candidate && (!key || (checked?.key === key && checked.result === 'error')));
  const retryVerification = () => {
    if (!key) { void restore(); return; }
    verifyCurrent.current?.();
  };

  return (
    <AuthContext.Provider value={{
      user, session,
      isAdmin: Boolean(administrator?.userId === userId && administrator?.allowed),
      loading: restoring || (!!candidate && !verificationError && !session),
      verificationError, expired, signedOut, retryVerification, signIn, signOut: () => terminate(false),
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuthContext must be used within AuthProvider');
  return ctx;
}
