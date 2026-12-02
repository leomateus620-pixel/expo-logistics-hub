import type { Session } from '@supabase/supabase-js';

/** Session identity is used for browser coordination. Authorization comes from the server. */
export function sessionIdentity(session: Session | null): string | null {
  if (!session) return null;
  try {
    const payload = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { session_id: id } = JSON.parse(atob(payload)) as { session_id?: unknown };
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

const WELCOME_KEY = 'fenasoja-welcome';
type WelcomeState = { sessionId: string; seenIn: string[] };
let welcomeState: WelcomeState | null = null;

function readWelcome(): WelcomeState | null {
  try {
    const stored = sessionStorage.getItem(WELCOME_KEY);
    return stored ? JSON.parse(stored) as WelcomeState : welcomeState;
  } catch {
    return welcomeState;
  }
}

function setWelcome(state: WelcomeState | null) {
  welcomeState = state;
  try {
    if (state) sessionStorage.setItem(WELCOME_KEY, JSON.stringify(state));
    else sessionStorage.removeItem(WELCOME_KEY);
  } catch { /* This tab can still coordinate within the current load. */ }
}

export function startPasswordWelcome(sessionId: string) {
  setWelcome({ sessionId, seenIn: [] });
}

export function hasPendingWelcome(sessionId: string | null, orgId: string) {
  const state = readWelcome();
  return Boolean(state && state.sessionId === sessionId && !state.seenIn.includes(orgId));
}

export function markWelcomeSeen(sessionId: string | null, orgId: string) {
  const state = readWelcome();
  if (state && state.sessionId === sessionId && !state.seenIn.includes(orgId)) {
    setWelcome({ sessionId: state.sessionId, seenIn: [...state.seenIn, orgId] });
  }
}

export function clearWelcomeUnless(sessionId: string | null = null) {
  if (readWelcome()?.sessionId !== sessionId) setWelcome(null);
}
