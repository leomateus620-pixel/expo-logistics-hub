import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { fetchMeetingEventPermissions, useMeetingEventPermissions } from '../hooks/useMeetingEventPermissions';
import { BINDING_KEY, meetingRecoveryStorage, recoverLegacyMeeting } from './recoveryStorage';
import type { AgendaMeetingCaptureController, AgendaMeetingCapturePhase, AgendaMeetingStartInput } from '../types';
import {
  MEETING_CAPTURE_OWNED_PHASES,
  MeetingCaptureContext,
  type MeetingCaptureContextValue,
  type MeetingCaptureTarget,
} from './meetingCaptureContext';
import type { PendingMeetingStart } from './MeetingCaptureEngine';

const MeetingCaptureEngine = lazy(() => import('./MeetingCaptureEngine'));

export const MEETING_CAPTURE_BINDING_KEY = BINDING_KEY;
const RECOVERY_PREFIX = 'fenasoja:agenda-meeting:recovery:v1:';
const CAPTURE_LOCK = 'fenasoja-agenda-meeting-capture';

function readStoredTarget(storage?: Storage): MeetingCaptureTarget | null {
  if (!storage) return null;
  try {
    const raw = JSON.parse(storage.getItem(MEETING_CAPTURE_BINDING_KEY) ?? 'null');
    if (raw && typeof raw.eventId === 'string' && typeof raw.orgId === 'string') {
      return { eventId: raw.eventId, orgId: raw.orgId, eventTitle: typeof raw.eventTitle === 'string' ? raw.eventTitle : 'Reunião' };
    }
    // A recovery record without binding (older client): rebind to its event.
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key?.startsWith(RECOVERY_PREFIX)) continue;
      const record = JSON.parse(storage.getItem(key) ?? 'null');
      if (record && typeof record.eventId === 'string' && typeof record.orgId === 'string') {
        return { eventId: record.eventId, orgId: record.orgId, eventTitle: 'Reunião em andamento' };
      }
    }
  } catch {
    // Storage unavailable: no persisted binding.
  }
  return null;
}

function writeStoredTarget(storage: Storage | undefined, target: MeetingCaptureTarget | null) {
  try {
    if (target) storage?.setItem(MEETING_CAPTURE_BINDING_KEY, JSON.stringify(target));
    else storage?.removeItem(MEETING_CAPTURE_BINDING_KEY);
  } catch {
    // Binding persistence is best effort; recovery records remain authoritative.
  }
}

const RELEASE_PHASES = new Set<AgendaMeetingCapturePhase>(['analysis_queued', 'review_required', 'completed']);

/**
 * App-level owner of Fenasoja Meeting capture. Mounted above routes, drawers and
 * modals; the heavy engine is loaded only when a meeting starts or must be recovered.
 */
export function MeetingCaptureProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  return <AccountCaptureProvider key={`${user?.id}/${orgId}`} userId={user?.id} orgId={orgId}>{children}</AccountCaptureProvider>;
}

function AccountCaptureProvider({ userId, orgId, children }: { userId?: string; orgId: string | null; children: ReactNode }) {
  const storage = useMemo(() => userId && orgId ? meetingRecoveryStorage(userId, orgId) : undefined, [userId, orgId]);
  const [target, setTarget] = useState<MeetingCaptureTarget | null>(() => readStoredTarget(storage));
  const access = useMeetingEventPermissions(orgId, target?.eventId);
  const [verifiedEvent, setVerifiedEvent] = useState<string | null>(null);
  useEffect(() => {
    if (!userId || !orgId || !storage) return;
    let current = true;
    void recoverLegacyMeeting(userId, orgId, storage).then(() => {
      if (current) setTarget(existing => existing ?? readStoredTarget(storage));
    }).catch(() => undefined);
    return () => { current = false; };
  }, [userId, orgId, storage]);
  const [controller, setController] = useState<AgendaMeetingCaptureController | null>(null);
  const [pendingStart, setPendingStart] = useState<PendingMeetingStart | null>(null);
  const [dockHost, setDockHost] = useState<HTMLElement | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [visiblePanels, setVisiblePanels] = useState<ReadonlySet<string>>(() => new Set());
  const pendingIdRef = useRef(0);
  const lockReleaseRef = useRef<(() => void) | null>(null);
  const previousPhaseRef = useRef<AgendaMeetingCapturePhase>('idle');
  const releasingRef = useRef(false);

  const phase = controller?.state.phase ?? 'idle';
  const isActive = Boolean(target && access?.can_operate && controller && MEETING_CAPTURE_OWNED_PHASES.has(phase));

  const releaseLock = useCallback(() => {
    lockReleaseRef.current?.();
    lockReleaseRef.current = null;
  }, []);

  const unbind = useCallback(() => {
    setTarget(null);
    setController(null);
    setPanelOpen(false);
    setVerifiedEvent(null);
    writeStoredTarget(storage, null);
    releaseLock();
  }, [releaseLock, storage]);

  useEffect(() => releaseLock, [releaseLock]);
  useEffect(() => {
    if (!target || !access) return;
    if (access.can_operate) { setVerifiedEvent(target.eventId); return; }
    pendingStart?.reject(new Error('meeting_forbidden'));
    setPendingStart(null);
    unbind();
  }, [access, pendingStart, target, unbind]);

  const acquireLock = useCallback(async () => {
    if (lockReleaseRef.current) return true;
    const locks = (navigator as Navigator & { locks?: LockManager }).locks;
    if (!locks?.request) return true;
    return await new Promise<boolean>((resolve) => {
      void locks.request(CAPTURE_LOCK, { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(false);
          return undefined;
        }
        resolve(true);
        return new Promise<void>((release) => {
          lockReleaseRef.current = release;
        });
      }).catch(() => resolve(true));
    });
  }, []);

  const startFor = useCallback(async (next: MeetingCaptureTarget, input: AgendaMeetingStartInput) => {
    if (!userId || next.orgId !== orgId) throw new Error('meeting_forbidden');
    if (target && controller && MEETING_CAPTURE_OWNED_PHASES.has(phase)) throw new Error('meeting_capture_already_active');
    const currentAccess = await fetchMeetingEventPermissions(next.orgId, next.eventId);
    if (!currentAccess?.can_operate) throw new Error('meeting_forbidden');
    if (!(await acquireLock())) throw new Error('meeting_capture_active_other_tab');
    setVerifiedEvent(next.eventId);
    writeStoredTarget(storage, next);
    setTarget(next);
    await new Promise<void>((resolve, reject) => {
      pendingIdRef.current += 1;
      setPendingStart({ id: pendingIdRef.current, target: next, input, resolve, reject });
    }).catch((error) => {
      releaseLock();
      throw error;
    });
  }, [acquireLock, controller, orgId, phase, releaseLock, storage, target, userId]);

  const handlePending = useCallback((id: number) => {
    setPendingStart((current) => (current?.id === id ? null : current));
  }, []);

  // Release the binding once the client no longer owns anything: every part reached
  // the server after "Finalizar", or the capture was cancelled.
  useEffect(() => {
    if (!controller || !target || releasingRef.current) return;
    const previous = previousPhaseRef.current;
    previousPhaseRef.current = phase;
    const uploadsDone = controller.state.backlog.segments === 0;
    const finalized = (phase === 'awaiting_transcripts' && uploadsDone) || RELEASE_PHASES.has(phase);
    const cancelled = phase === 'idle' && previous !== 'idle' && !pendingStart;
    // A start that failed before any session existed (e.g. microphone denied) owns nothing.
    const failedBeforeSession = !controller.state.sessionId && (phase === 'fatal_error' || phase === 'recoverable_error') && !pendingStart;
    if (!finalized && !cancelled && !failedBeforeSession) return;
    releasingRef.current = true;
    void (finalized ? controller.purge().catch(() => undefined) : Promise.resolve()).finally(() => {
      releasingRef.current = false;
      previousPhaseRef.current = 'idle';
      unbind();
    });
  }, [controller, pendingStart, phase, target, unbind]);

  // Lock re-acquisition after a reload that recovered an owned session.
  useEffect(() => {
    if (isActive && !lockReleaseRef.current) void acquireLock();
  }, [acquireLock, isActive]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') unbind();
    });
    return () => data.subscription.unsubscribe();
  }, [unbind]);

  const registerVisiblePanel = useCallback((eventId: string) => {
    setVisiblePanels((current) => new Set(current).add(eventId));
    return () => setVisiblePanels((current) => {
      const next = new Set(current);
      next.delete(eventId);
      return next;
    });
  }, []);

  const value = useMemo<MeetingCaptureContextValue>(() => ({
    target,
    controller,
    isActive,
    startFor,
    openPanel: () => setPanelOpen(true),
    closePanel: () => setPanelOpen(false),
    panelOpen,
    registerVisiblePanel,
    dockHost, setDockHost,
    visiblePanelEventIds: visiblePanels,
  }), [controller, dockHost, isActive, panelOpen, registerVisiblePanel, startFor, target, visiblePanels]);

  return (
    <MeetingCaptureContext.Provider value={value}>
      {children}
      {target && (access?.can_operate || (access === undefined && target.eventId === verifiedEvent)) && (
        <Suspense fallback={null}>
          <MeetingCaptureEngine
            key={`${target.orgId}:${target.eventId}`}
            onController={setController}
            onPendingHandled={handlePending}
            pendingStart={pendingStart}
            recoveryStorage={storage ?? null}
            target={target}
          />
        </Suspense>
      )}
    </MeetingCaptureContext.Provider>
  );
}
