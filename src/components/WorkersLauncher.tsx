import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from '@/lib/app-router';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { isInternalScreen } from '@/lib/isInternalScreen';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  PasswordPrompt,
  useWorkersUnlock,
  useWorkersEligibility,
} from '@/features/workers/WorkersAccessGate';
import { WorkersLauncherButton } from './WorkersLauncherButton';
import { subscribeWorkersLauncherPlacement, workersLauncherSlot } from './workersLauncherPlacement';

const SessionRunner = lazyWithRetry(() => import('@/features/workers/WorkersSessionRunner'));
const Copilot = lazyWithRetry(() => import('@/features/workers/WorkersCopilot'));

function LauncherDialog({ path, close }: { path: string; close: () => void }) {
  const { unlocked, unlock } = useWorkersUnlock();
  if (!unlocked)
    return (
      <Dialog
        open
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogContent className="max-w-sm border-0 bg-transparent p-0 shadow-none">
          <DialogTitle className="sr-only">Senha do BOT FENASOJA</DialogTitle>
          <DialogDescription className="sr-only">Confirme sua senha</DialogDescription>
          <PasswordPrompt compact onUnlock={unlock} />
        </DialogContent>
      </Dialog>
    );
  return (
    <Suspense fallback={null}>
      <Copilot
        open
        onOpenChange={(value) => {
          if (!value) close();
        }}
        context={{ route: path }}
      />
    </Suspense>
  );
}

function HeaderControl({ path }: { path: string }) {
  const surface = path.endsWith('/mapa-comercial')
    ? 'map'
    : path === '/cronograma-eventos'
      ? 'agenda'
      : 'module';
  const slot = useSyncExternalStore(
    subscribeWorkersLauncherPlacement,
    () => workersLauncherSlot(surface),
    () => null,
  );
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  function show(origin: Element | null = document.activeElement) {
    // Tapping a button in WebKit need not move focus to it.
    opener.current = origin instanceof HTMLElement ? origin : null;
    setOpen(true);
  }
  function close() {
    setOpen(false);
    const previous = opener.current;
    requestAnimationFrame(() => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    });
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.repeat) {
        event.preventDefault();
        if (open) close();
        else show();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      {path !== '/portal' && slot && createPortal(<WorkersLauncherButton open={open} onOpen={show} />, slot)}
      {open && <LauncherDialog path={path} close={close} />}
    </>
  );
}

/** Chat, Motion and map stores load only on demand. No floating fallback while headers change. */
export default function WorkersLauncher() {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  const { pathname } = useLocation();
  const { eligible } = useWorkersEligibility();
  if (!user || !orgId || !isInternalScreen(pathname)) return null;
  const owner = `${user.id}:${orgId}`;
  const isWorkers = /^\/(?:equipe-ia|admin\/workers)(?:\/|$)/.test(pathname);
  return (
    <>
      <Suspense fallback={null}>
        <SessionRunner key={owner} orgId={orgId} userId={user.id} />
      </Suspense>
      {!isWorkers && eligible && <HeaderControl key={owner} path={pathname.replace(/\/+$/, '')} />}
    </>
  );
}
