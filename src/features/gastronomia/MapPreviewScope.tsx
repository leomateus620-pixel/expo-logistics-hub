import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useQueryClient } from '@tanstack/react-query';
import { useGastroContext } from './context';
import { readPeriod } from './period';
import type { MenuProps } from './shared';

const DashboardMap = lazy(() => import('./DashboardMap'));
const MapSlot = createContext<((node: HTMLDivElement | null) => void) | null>(null);

export function DashboardMapSlot() {
  const attach = useContext(MapSlot);
  return <div className="gastro-live-map-slot" ref={attach} />;
}

function MountedPreview({ scope, children }: { scope: MenuProps; children: ReactNode }) {
  const client = useQueryClient();
  const [container] = useState(() => document.createElement('div'));
  const [parking, setParking] = useState<HTMLDivElement | null>(null);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const attach = useCallback((element: HTMLDivElement | null) => setSlot(element), []);
  const park = useCallback((element: HTMLDivElement | null) => {
    if (element) element.inert = true;
    setParking(element);
  }, []);
  useLayoutEffect(() => {
    (slot || parking)?.appendChild(container);
    return () => container.remove();
  }, [slot, parking, container]);
  useEffect(
    () => () => {
      client.removeQueries({
        predicate: (q) =>
          q.queryKey[0] === 'gastronomia' &&
          q.queryKey[1] === scope.userId &&
          q.queryKey[2] === scope.projectId &&
          q.queryKey.includes('aerial-preview'),
      });
    },
    [client, scope.projectId, scope.userId],
  );
  return (
    <MapSlot.Provider value={attach}>
      {children}
      {/* A parked WebGL canvas needs a measurable box to initialize from any menu. */}
      <div
        aria-hidden="true"
        ref={park}
        style={{ position: 'fixed', left: -10000, top: 0, width: 320, visibility: 'hidden', pointerEvents: 'none' }}
      />
      {createPortal(
        <Suspense fallback={<p role="status">Carregando prévia aérea…</p>}>
          <DashboardMap {...scope} />
        </Suspense>,
        container,
      )}
    </MapSlot.Provider>
  );
}
function AuthorizedPreview({ children }: { children: ReactNode }) {
  const context = useGastroContext();
  const { user } = useAuth();
  const { search } = useLocation();
  const allowed =
    !!user && !!context.data && context.isSuccess && (context.isFetchedAfterMount || !context.isFetching);
  if (!allowed || !context.data || !user) return <>{children}</>;
  const period = readPeriod(new URLSearchParams(search), context.data);
  const scope = {
    projectId: context.data.project_id,
    userId: user.id,
    day: period.day,
    from: period.from,
    to: period.to,
  };
  return (
    <MountedPreview key={user.id + '/' + context.data.project_id} scope={scope}>
      {children}
    </MountedPreview>
  );
}
/** Shares one aerial view between the operational, team, agenda and map routes. */
export function GastroMapPreviewScope({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return /^\/comissoes\/gastronomia(?:\/|$)/.test(pathname) ? (
    <AuthorizedPreview>{children}</AuthorizedPreview>
  ) : (
    <>{children}</>
  );
}
