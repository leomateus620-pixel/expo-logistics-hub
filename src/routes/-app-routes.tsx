/* Route elements, access guards and providers of the management system (ported from App.tsx). */
import "@/styles/cronograma-operational-overrides.css";
import "@/styles/cronograma-mobile.css";
import "@/styles/cronograma-mobile-overlays.css";
import "@/components/loading/loading.css";
import { InfrastructureMapSession } from '@/features/infraestrutura/map/retention';
import { InstitutionalPeopleProvider } from '@/features/volunteers/InstitutionalPeopleProvider';
import { useMapDocument, useRetainedMap } from '@/features/commercial-map/hooks/useMapPresence';
import { Fragment, lazy, Suspense, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { CommercialMapBootLoader } from '@/features/commercial-map/components/CommercialMapBootLoader';
import { beginCommercialMapBoot, captureCommercialMapStageRecorder } from '@/features/commercial-map/utils/performanceDiagnostics';
import { preloadHeadquartersGeometry } from '@/features/commercial-map/components/canvas/headquarters/headquartersPreparationResource';
import { loadCommercialMapRouteModule } from '@/features/commercial-map/utils/loadCommercialMapRouteModule';
import { Toaster } from '@/components/ui/toaster';
import PushPermissionPrompt from '@/components/notifications/PushPermissionPrompt';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, Outlet, Route, RouteBase, Routes, useParams, useLocation } from '@/lib/app-router';
import { AuthProvider } from '@/contexts/AuthProvider';
import { MeetingCaptureProvider } from '@/features/agenda-meeting-intelligence/provider/MeetingCaptureProvider';
import { useOptionalMeetingCapture } from '@/features/agenda-meeting-intelligence/provider/meetingCaptureContext';
import { CapabilitiesProvider } from '@/contexts/CapabilitiesProvider';
import { LogisticsCycleProvider } from '@/contexts/LogisticsCycleProvider';
import { useAuth } from '@/hooks/useAuth';
import { useCapabilities } from '@/hooks/useCapabilities';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { sessionIdentity } from '@/features/portal-auth/session';
import { AuthStatus } from '@/features/portal-auth/AuthStatus';
import { isLoginResume } from '@/features/portal-auth/loginReturn';
import AuthGuard from '@/components/AuthGuard';
import OrgGuard from '@/components/OrgGuard';
import CapabilityGuard from '@/components/CapabilityGuard';
import Layout from '@/components/Layout';
import { Entry as FenasojaAIEntry } from '@/features/fenasoja-ai/Entry';
import WorkersLauncher from '@/components/WorkersLauncher';
import { GastroMapPreviewScope } from '@/features/gastronomia/MapPreviewScope';
import GastroAccessGuard from '@/features/gastronomia/AccessGuard';
import CommissionLayout from '@/components/commissions/CommissionLayout';
import ModuleAccessGuard from '@/components/commissions/ModuleAccessGuard';
import { CronogramaModuleShell } from '@/components/cronograma-eventos/CronogramaModuleShell';
import {
  CronogramaPermissionDenied,
  CronogramaRouteBoundary,
  CronogramaRouteLoading,
} from '@/components/cronograma-eventos/CronogramaRouteState';
import { VenueModuleShell } from '@/components/venue-events/VenueModuleShell';
import {
  VenuePermissionDenied,
  VenueRouteBoundary,
  VenueRouteLoading,
} from '@/components/venue-events/VenueRouteState';
import LoginPage from '@/pages/LoginPage';
import OAuthConsent from '@/pages/OAuthConsent';
import { resolveCommissionRouteModule, resolveOfficialUnit } from '@/modules/commissions/officialCommissionCatalog';
import {
  getCommissionModule,
} from '@/modules/commissions/commissionRegistry';
import { standardPresidentMap, usePresidentScopes } from '@/features/commercial-map/presidency/access';
import PresidentEntry from '@/features/commercial-map/presidency/PresidentEntry';
import type { CommercialMapSegmentId } from '@/features/commercial-map/data/commercialMapSegments';
import { resolveMapPermissions } from '@/features/commercial-map/utils/permissions';
import { getCommissionMapPortal } from '@/modules/commissions/commissionMapPortalRegistry';

const Dashboard = lazyWithRetry(() => import('@/pages/Dashboard'));
const WorkersRoot = lazyWithRetry(() => import('@/features/workers/WorkersRoot'));
const WorkersAdminGuard = lazyWithRetry(() => import('@/features/workers/WorkersAdminGuard'));
const VehiclesPage = lazyWithRetry(() => import('@/pages/VehiclesPage'));
const ElectricCartsPage = lazyWithRetry(() => import('@/pages/ElectricCartsPage'));
const ElectricCartsReportPage = lazyWithRetry(() => import('@/pages/ElectricCartsReportPage'));
const ScootersPage = lazyWithRetry(() => import('@/pages/ScootersPage'));
const TransportsPage = lazyWithRetry(() => import('@/pages/TransportsPage'));
const GuestsPage = lazyWithRetry(() => import('@/pages/GuestsPage'));
const AgendaPage = lazyWithRetry(() => import('@/pages/AgendaPage'));
const ChecklistPage = lazyWithRetry(() => import('@/pages/ChecklistPage'));
const TeamPage = lazyWithRetry(() => import('@/pages/TeamPage'));
const SettingsPage = lazyWithRetry(() => import('@/pages/SettingsPage'));
const VerEscalaPage = lazyWithRetry(() => import('@/pages/VerEscalaPage'));
const KmEmissoesPage = lazyWithRetry(() => import('@/pages/KmEmissoesPage'));
const SystemReportPage = lazyWithRetry(() => import('@/pages/SystemReportPage'));
const ExpensesPage = lazyWithRetry(() => import('@/pages/ExpensesPage'));
const MobilityAuthPage = lazyWithRetry(() => import('@/pages/MobilityAuthPage'));
const FenasojaEventsPage = lazyWithRetry(() => import('@/pages/FenasojaEventsPage'));
const CronogramaEventosPage = lazyWithRetry(() => import('@/pages/CronogramaEventosPage'));
const VenueEventsPage = lazyWithRetry(() => import('@/pages/VenueEventsPage'));
const GoogleCalendarCallbackPage = lazyWithRetry(() => import('@/pages/GoogleCalendarCallbackPage'));
const FenasojaCountdownExperiencePage = lazyWithRetry(
  () => import('@/pages/FenasojaCountdownExperiencePage'),
);
const CommercialMapPage = lazyWithRetry(async () => {
  beginCommercialMapBoot();
  const record = captureCommercialMapStageRecorder();
  void preloadHeadquartersGeometry().catch(() => undefined);
  const module = await loadCommercialMapRouteModule();
  record('module-ready');
  return module;
});
const ExhibitorOriginsPage = lazyWithRetry(
  () => import('@/features/commercial-map/origins/ExhibitorOriginsPage'),
);
const CommercialMapRenderingDiagnosticsPage = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(async () => {
    beginCommercialMapBoot();
    const record = captureCommercialMapStageRecorder();
    void preloadHeadquartersGeometry().catch(() => undefined);
    const module = await import('@/features/commercial-map/diagnostics/CommercialMapRenderingDiagnosticsPage');
    record('module-ready');
    return module;
  })
  : null;
const ExteriorCatalogQa = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(() => import('@/features/commercial-map/diagnostics/ExteriorCatalogQa'))
  : null;
const CommercialMapPrewarmDiagnosticsPage = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(() => import('@/features/commercial-map/diagnostics/CommercialMapPrewarmDiagnosticsPage')) : null;
const CommercialMapInterfaceDiagnosticsPage = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(async () => {
    beginCommercialMapBoot();
    const record = captureCommercialMapStageRecorder();
    void preloadHeadquartersGeometry().catch(() => undefined);
    const module = await import('@/features/commercial-map/diagnostics/CommercialMapInterfaceDiagnosticsPage');
    record('module-ready');
    return module;
  })
  : null;
const PublicAreaMapPage = lazyWithRetry(async () => {
  beginCommercialMapBoot();
  const record = captureCommercialMapStageRecorder();
  const module = await import('@/features/commercial-map/public/PublicAreaMapPage');
  record('module-ready');
  return module;
});
const NotFound = lazyWithRetry(() => import('@/pages/NotFound'));
const UnsubscribePage = lazyWithRetry(() => import('@/pages/UnsubscribePage'));
const CommissionVolunteerTeamPage = lazyWithRetry(() => import('@/pages/commissions/CommissionVolunteerTeamPage'));
const TeamsDirectoryPage = lazyWithRetry(() => import('@/pages/commissions/TeamsDirectoryPage'));
const CommissionPortalPage = lazyWithRetry(() => import('@/pages/commissions/CommissionPortalPage'));
const InfrastructurePage = lazyWithRetry(
  () => import("@/features/infraestrutura/InfrastructurePage"),
);
const GastronomiaPage = lazyWithRetry(() => import('@/features/gastronomia/GastronomiaPage'));
const CommissionDashboardPlaceholder = lazyWithRetry(() => import('@/pages/commissions/CommissionDashboardPlaceholder'));
const CommissionWorkspacePage = lazyWithRetry(() => import('@/pages/commissions/CommissionWorkspacePage'));
const SoySummitVisitPage = lazyWithRetry(() => import('@/features/soy-summit/SoySummitVisitPage'));
const CommissionAgendaPreviewPage = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(() => import('@/features/commission-agenda/dev/CommissionAgendaPreviewPage'))
  : null;
const FinancialManagementPage = lazyWithRetry(() => import('@/pages/commissions/FinancialManagementPage'));
const CommissionCommercialMapPage = lazyWithRetry(async () => {
  beginCommercialMapBoot();
  const record = captureCommercialMapStageRecorder();
  void preloadHeadquartersGeometry().catch(() => undefined);
  const module = await import('@/pages/commissions/CommissionCommercialMapPage');
  record('module-ready');
  return module;
});
const AdminPortalPage = lazyWithRetry(() => import('@/pages/admin/AdminPortalPage'));
const AdminOverviewPage = lazyWithRetry(() => import('@/pages/admin/AdminOverviewPage'));
const AdminCommissionPage = lazyWithRetry(() => import('@/pages/admin/AdminCommissionPage'));


const FullAccessRoute = ({ children }: { children: ReactNode }) => (
  <CapabilityGuard capability="full_access">{children}</CapabilityGuard>
);

function RouteFallback() {
  const path = window.location.pathname;
  if (/mapa-comercial|commercial-map/.test(path) && !/origem-expositores/.test(path)) {
    return <CommercialMapBootLoader force />;
  }
  return /^\/portal\/?$/.test(path)
    ? <AuthStatus scene="portal" message="Abrindo o portal…" />
    : <AuthStatus scene="module" settled message="Carregando…" />;
}

export function Suspended({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>;
}

function AuthenticatedLogisticsLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <OrgGuard>
        <Layout>
          <Suspended>{children}</Suspended>
        </Layout>
      </OrgGuard>
    </AuthGuard>
  );
}

export function RootRoute() {
  const location = useLocation();
  return <Navigate to={{ pathname: '/portal', search: location.search, hash: location.hash }} replace />;
}

export function InternalRoutesBoundary() {
  return <AuthGuard><InternalMapHost /><InfrastructureMapSession><Outlet /></InfrastructureMapSession><FenasojaAIEntry /></AuthGuard>;
}

export function LoginResumeNotFound() {
  return isLoginResume(useLocation().state) ? <Navigate to="/portal" replace /> : <NotFound />;
}

/** Clear organization-bound state before mounting the next workspace. */
function SessionScope({ children }: { children: ReactNode }) {
  const { user, session } = useAuth();
  const { orgId } = useCurrentOrg();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const publicArea = pathname.startsWith('/areas/');
  const scope = [sessionIdentity(session), user?.id, orgId].join('/');
  const [mountedScope, setMountedScope] = useState(scope);
  useLayoutEffect(() => {
    if (scope === mountedScope) return;
    const onlyThisOrganization = { predicate: (query: { queryKey: readonly unknown[] }) => query.queryKey[0] !== 'my-org-membership' };
    void queryClient.cancelQueries(onlyThisOrganization);
    queryClient.removeQueries(onlyThisOrganization);
    setMountedScope(scope);
  }, [scope, mountedScope, queryClient]);
  if (publicArea) return <Fragment key="public-area">{children}</Fragment>;
  return scope === mountedScope ? <Fragment key={scope}>{children}</Fragment> : <AuthStatus />;
}


// The route owns admission and presentation, the authenticated session owns
// the WebGL tree. A direct visit to another menu never mounts the map.
function InternalMapHost() {
  const location = useLocation();
  const documentState = useMapDocument();
  const onMap = /^\/mapa-comercial\/?$/.test(location.pathname);
  const active = onMap && documentState.visible;
  const keep = useRetainedMap(active);
  // These routes own a different store and renderer.
  if (!keep || (!onMap && /\/(mapa-comercial|commercial-map)(?:\/|$)/.test(location.pathname)
    && !location.pathname.startsWith('/mapa-comercial/origem-expositores'))) return null;
  return <RetainedWorkspace active={active} />;
}

function RetainedWorkspace({ active }: { active: boolean }) {
  const client = useQueryClient();
  const { user } = useAuth();
  const { orgId, myRole } = useCurrentOrg();
  const { hasCapability } = useCapabilities();
  const { search } = useLocation();
  const president = new URLSearchParams(search).get('presidencia');
  const needsPresident = Boolean(president) || !hasCapability('map.view');
  const [admission, setAdmission] = useState<'ready' | 'checking' | 'failed'>('ready');
  const host = useRef<HTMLDivElement>(null);
  const focus = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!active) {
      if (document.activeElement instanceof HTMLElement && host.current?.contains(document.activeElement)) {
        focus.current = document.activeElement;
        focus.current.blur();
      }
      setAdmission('checking');
      return;
    }
    if (admission !== 'checking') return;
    let current = true;
    const check = async (queryKey: readonly unknown[]) => {
      await client.refetchQueries({ queryKey, exact: true }, { throwOnError: true, cancelRefetch: false });
      const state = client.getQueryState(queryKey);
      if (!state || state.status !== 'success' || state.fetchStatus !== 'idle') throw Error('Acesso não confirmado');
    };
    void Promise.all([
      check(['my-org-membership', user?.id]),
      ...(myRole === 'admin' || myRole === 'gestor' ? [] : [check(['user-capabilities', user?.id, orgId])]),
      ...(needsPresident ? [check(['president-scopes', user?.id, orgId])] : []),
    ]).then(() => { if (current) setAdmission('ready'); }, () => { if (current) setAdmission('failed'); });
    return () => { current = false; };
  }, [active, admission, client, myRole, needsPresident, orgId, user?.id]);
  const suspended = !active || admission !== 'ready';
  useLayoutEffect(() => {
    if (!suspended && focus.current?.isConnected) {
      focus.current.focus({ preventScroll: true });
      focus.current = null;
    }
  }, [suspended]);
  return <>
    <div ref={host} inert={suspended} aria-hidden={suspended || undefined}
      style={suspended ? { position: 'fixed', inset: 0, visibility: 'hidden', opacity: 0, pointerEvents: 'none', overflow: 'hidden' } : undefined}>
      <CommercialMapRoute suspended={suspended} />
    </div>
    {active && admission === 'failed' && <main role="alert">Não foi possível confirmar o acesso ao mapa.
      <button onClick={() => setAdmission('checking')}>Tentar novamente</button>
    </main>}
  </>;
}

export function CommercialMapLayoutRoute() {
  return <Outlet />;
}

export function ExhibitorOriginsRoute() {
  return (
    <AuthGuard>
      <OrgGuard>
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-[#050c18] text-[#eef4fa]">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#2dd4bf]/25 border-t-[#f9c121]" />
            </div>
          }
        >
          <ExhibitorOriginsPage />
        </Suspense>
      </OrgGuard>
    </AuthGuard>
  );
}

export function CommercialMapRoute({ suspended = false }: { suspended?: boolean } = {}) {
  return <AuthGuard><OrgGuard><CommercialMapAdmission suspended={suspended} /></OrgGuard></AuthGuard>;
}

function CommercialMapAdmission({ suspended = false }: { suspended?: boolean }) {
  const { hasCapability, isLoading } = useCapabilities();
  const access = usePresidentScopes();
  const { search } = useLocation();
  const lastSearch = useRef(search);
  if (!suspended) lastSearch.current = search;
  const requested = new URLSearchParams(lastSearch.current).get('presidencia');
  if (isLoading) return <CommercialMapBootLoader force />;
  if (!requested && hasCapability('map.view')) return <Suspended><CommercialMapPage suspended={suspended} /></Suspended>;
  if (access.isPending) return <CommercialMapBootLoader force />;
  if (access.isError && !access.data) return <main className="p-6"><p role="alert">Não foi possível verificar o acesso ao mapa.</p>
    <button className="min-h-11 underline" onClick={() => void access.refetch()}>Tentar novamente</button></main>;
  const scopes = access.data ?? [];
  const scope = requested ? scopes.find(item => item.slug === requested) : scopes[0];
  if (scope && access.userId && access.orgId) return <Suspended><CommercialMapPage
    key={[access.userId, access.orgId, scope.project_id, scope.commission_id].join('/')}
    suspended={suspended}
    president={{ userId: access.userId, orgId: access.orgId, scope }} /></Suspended>;
  if (suspended) return null;
  if (requested) return <Navigate to="/portal" replace />;
  return <CapabilityGuard capability="map.view"><Suspended><CommercialMapPage suspended={suspended} /></Suspended></CapabilityGuard>;
}

export function LogisticaModuleRoutes() {
  const logistica = getCommissionModule('logistica');
  const location = useLocation();
  const institutional = resolveOfficialUnit('logistica');
  if (logistica && institutional && /^\/comissoes\/[^/]+\/(?:agenda|documentos)(?:\/|$)/.test(location.pathname)) {
    return <AuthGuard><OrgGuard><ModuleAccessGuard module={logistica}><Suspended>
      <CommissionWorkspacePage module={logistica} entry={institutional.entry} />
    </Suspended></ModuleAccessGuard></OrgGuard></AuthGuard>;
  }

  return (
    <AuthGuard>
      <OrgGuard>
        <ModuleAccessGuard module={logistica}>
          <Layout>
            <Suspended>
              <Routes>
                <Route index element={<Dashboard />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="transportes" element={<TransportsPage />} />
                <Route path="veiculos" element={<VehiclesPage />} />
                <Route path="carrinhos-eletricos" element={<ElectricCartsPage />} />
                <Route path="hospedes" element={<GuestsPage />} />
                <Route path="agenda-operacional" element={<AgendaPage />} />
                <Route path="checklist" element={<ChecklistPage />} />
                <Route path="equipe" element={<TeamPage />} />
                <Route path="despesas" element={<ExpensesPage />} />
                <Route path="relatorio" element={<SystemReportPage />} />
                <Route path="*" element={<LoginResumeNotFound />} />
              </Routes>
            </Suspended>
          </Layout>
        </ModuleAccessGuard>
      </OrgGuard>
    </AuthGuard>
  );
}

/**
 * Quem tem `map.view` explícito (leitura do mapa completo da organização) entra
 * pela comissão direto no mapa normal, sem o segmento travado. Não concede nada:
 * só encaminha para a rota já protegida pela mesma capability.
 */
function FullMapViewerRedirect({ children }: { children: import('react').ReactNode }) {
  const { search } = useLocation();
  const { hasCapability, isLoading } = useCapabilities();
  if (isLoading) return <CommercialMapBootLoader force />;
  if (hasCapability('map.view')) return <Navigate to={{pathname:'/mapa-comercial', search}} replace />;
  return <>{children}</>;
}

function CommissionMapEntry({ slug, children }: { slug: CommercialMapSegmentId; children: ReactNode }) {
  const { hasCapability, capSet, isLoading } = useCapabilities();
  const org = useCurrentOrg();
  if (isLoading || org.isLoading) return <CommercialMapBootLoader force />;
  const permissions = resolveMapPermissions(org.myRole, capSet);
  if (hasCapability('map.view') || permissions.canManageSales || permissions.canManageContracts || permissions.canEdit
    || permissions.canEditGeometry || permissions.canManageLots || permissions.canManageLayers) return <>{children}</>;
  return <PresidentEntry slug={slug} surface="consulta" fallback={children} />;
}

export function CommissionModuleRoutes() {
  const location = useLocation();
  const { moduleSlug } = useParams();
  const module = resolveCommissionRouteModule(moduleSlug);
  const officialUnit = resolveOfficialUnit(moduleSlug);
  const isDerivedFront = Boolean(officialUnit && !officialUnit.reusesExistingModule);
  const mapPortal = getCommissionMapPortal(moduleSlug);

  if (!module) {
    return (
      <Suspended>
        <LoginResumeNotFound />
      </Suspended>
    );
  }

  // During a client-side transition the wildcard route may still render once
  // with the new pathname. Do not let map.view redirect the team to the map.
  if (
    (mapPortal || module.slug === "infraestrutura") &&
    /^\/comissoes\/[^/]+\/equipe\/?$/.test(location.pathname)
  ) {
    return <CommissionVolunteerTeamRoute />;
  }

  // Institutional agenda has a canonical destination even in specialized/legacy portals.
  if (
    officialUnit &&
    (/^\/comissoes\/[^/]+\/(?:agenda|documentos)(?:\/|$)/.test(
      location.pathname,
    ) ||
      (module.slug === "infraestrutura" &&
        /^\/comissoes\/[^/]+\/tarefas(?:\/|$)/.test(location.pathname)))
  ) {
    const AgendaGuard = module.slug === 'gastronomia' ? GastroAccessGuard : ModuleAccessGuard;
    return <AuthGuard><OrgGuard><AgendaGuard module={module}><Suspended>
      <CommissionWorkspacePage module={module} entry={officialUnit.entry} />
    </Suspended></AgendaGuard></OrgGuard></AuthGuard>;
  }

  if (module.slug === 'logistica') {
    return <Navigate to="/comissoes/logistica/dashboard" replace />;
  }

  const commercialSlug = mapPortal?.id ?? (module.slug === 'gastronomia' ? 'gastronomia' : null);
  const presidentSurface = location.pathname.match(/\/mapa-comercial\/(consulta|dashboard)\/?$/)?.[1];
  if (commercialSlug && (presidentSurface === 'consulta' || presidentSurface === 'dashboard')) {
    return <AuthGuard><OrgGuard><Navigate replace to={standardPresidentMap(commercialSlug, presidentSurface, location.search)} /></OrgGuard></AuthGuard>;
  }

  if (module.slug === 'gastronomia' && /\/mapa-comercial\/?$/.test(location.pathname)) {
    return <AuthGuard><OrgGuard><CommissionMapEntry slug="gastronomia"><FullMapViewerRedirect><GastroAccessGuard module={module}>
      <CommissionLayout module={module} variant="map"><Suspended>
        <CommissionCommercialMapPage portal={{id:'gastronomia',segmentId:'gastronomia'}} />
      </Suspended></CommissionLayout>
    </GastroAccessGuard></FullMapViewerRedirect></CommissionMapEntry></OrgGuard></AuthGuard>;
  }

  if (mapPortal) {
    const existingMap = <FullMapViewerRedirect>
      <ModuleAccessGuard module={module}>
        <CommissionLayout module={module} variant="map">
          <Suspended><Routes>
            <Route index element={<Navigate to="mapa-comercial" replace />} />
            <Route path="mapa-comercial" element={<CommissionCommercialMapPage portal={mapPortal} />} />
            <Route path="*" element={<LoginResumeNotFound />} />
          </Routes></Suspended>
        </CommissionLayout>
      </ModuleAccessGuard>
    </FullMapViewerRedirect>;
    const mapEntry = [module.basePath, mapPortal.basePath, `/comissoes/${moduleSlug}`].some(base =>
      [base, base + '/mapa-comercial'].includes(location.pathname.replace(/\/$/, '')));
    return <AuthGuard><OrgGuard>{mapEntry
      ? <CommissionMapEntry slug={mapPortal.id}>{existingMap}</CommissionMapEntry>
      : existingMap}</OrgGuard></AuthGuard>;
  }

  if (isDerivedFront && officialUnit) {
    return (
      <AuthGuard>
        <OrgGuard>
          <ModuleAccessGuard module={module}>
            <Suspended>
              {officialUnit.entry.id === 'soy-summit' ? <Routes>
                <Route path="centro-civico-3d" element={<SoySummitVisitPage />} />
                <Route path="*" element={<CommissionWorkspacePage module={module} entry={officialUnit.entry} />} />
              </Routes> : <CommissionWorkspacePage module={module} entry={officialUnit.entry} />}
            </Suspended>
          </ModuleAccessGuard>
        </OrgGuard>
      </AuthGuard>
    );
  }

  if (module.slug === "infraestrutura") {
    const isMap = /\/mapa-da-infraestrutura\/?$/.test(location.pathname);
    return (
      <AuthGuard>
        <OrgGuard>
          <ModuleAccessGuard module={module}>
            <CommissionLayout
              module={module}
              variant={isMap ? "map" : "standard"}
              animateContent={false}
            >
              <Suspended>
                <InfrastructurePage />
              </Suspended>
            </CommissionLayout>
          </ModuleAccessGuard>
        </OrgGuard>
      </AuthGuard>
    );
  }

  const Access = module.slug === 'gastronomia' ? GastroAccessGuard : ModuleAccessGuard;
  return (
    <AuthGuard>
      <OrgGuard>
        <Access module={module}>
          <CommissionLayout module={module}>
            <Suspended>
              {module.slug === 'financeiro-gerencial' ? (
                <FinancialManagementPage module={module} />
              ) : module.slug === 'gastronomia' ? (
                <GastronomiaPage />
              ) : (
                <CommissionDashboardPlaceholder module={module} />
              )}
            </Suspended>
          </CommissionLayout>
        </Access>
      </OrgGuard>
    </AuthGuard>
  );
}

export function AdminRoutes() {
  return (
    <AuthGuard>
      <OrgGuard>
        <ModuleAccessGuard adminArea>
          <Suspended>
            <Routes>
              <Route index element={<AdminPortalPage />} />
              <Route path="geral" element={<AdminOverviewPage />} />
              <Route path="comissoes/:moduleSlug" element={<AdminCommissionPage />} />
              <Route path="workers/design" element={<WorkersAdminGuard><WorkersRoot /></WorkersAdminGuard>} />
              <Route path="workers/uso" element={<WorkersAdminGuard><WorkersRoot /></WorkersAdminGuard>} />
              <Route path="*" element={<LoginResumeNotFound />} />
            </Routes>
          </Suspended>
        </ModuleAccessGuard>
      </OrgGuard>
    </AuthGuard>
  );
}

export function CronogramaModuleRoute() {
  return (
    <CronogramaRouteBoundary>
      <AuthGuard>
        <OrgGuard>
          <CapabilityGuard capability="cronograma_eventos_access" fallback={<CronogramaPermissionDenied />}>
            <CronogramaModuleShell>
              <Suspense fallback={<CronogramaRouteLoading />}>
                <CronogramaEventosPage />
              </Suspense>
            </CronogramaModuleShell>
          </CapabilityGuard>
        </OrgGuard>
      </AuthGuard>
    </CronogramaRouteBoundary>
  );
}

export function CronogramaCountdownExperienceRoute() {
  return (
    <CronogramaRouteBoundary>
      <AuthGuard>
        <OrgGuard>
          <CapabilityGuard capability="cronograma_eventos_access" fallback={<CronogramaPermissionDenied />}>
            <Suspense fallback={<CronogramaRouteLoading label="Preparando a Contagem Oficial…" />}>
              <FenasojaCountdownExperiencePage />
            </Suspense>
          </CapabilityGuard>
        </OrgGuard>
      </AuthGuard>
    </CronogramaRouteBoundary>
  );
}

export function VenueEventsModuleRoute() {
  return (
    <VenueRouteBoundary>
      <AuthGuard>
        <OrgGuard>
          <CapabilityGuard capability="venue_events_access" fallback={<VenuePermissionDenied />}>
            <VenueModuleShell>
              <Suspense fallback={<VenueRouteLoading />}>
                <VenueEventsPage />
              </Suspense>
            </VenueModuleShell>
          </CapabilityGuard>
        </OrgGuard>
      </AuthGuard>
    </VenueRouteBoundary>
  );
}

export function LegacyLogisticsRoutes() {
  return (
    <AuthenticatedLogisticsLayout>
      <Routes>
        <Route path="/dashboard" element={<FullAccessRoute><Dashboard /></FullAccessRoute>} />
        <Route path="/vehicles" element={<FullAccessRoute><VehiclesPage /></FullAccessRoute>} />
        <Route path="/electric-carts" element={<FullAccessRoute><ElectricCartsPage /></FullAccessRoute>} />
        <Route path="/electric-carts/report" element={<FullAccessRoute><ElectricCartsReportPage /></FullAccessRoute>} />
        <Route path="/scooters" element={<FullAccessRoute><ScootersPage /></FullAccessRoute>} />
        <Route path="/transports" element={<FullAccessRoute><TransportsPage /></FullAccessRoute>} />
        <Route path="/guests" element={<FullAccessRoute><GuestsPage /></FullAccessRoute>} />
        <Route path="/agenda" element={<FullAccessRoute><AgendaPage /></FullAccessRoute>} />
        <Route path="/fenasoja-events" element={<FullAccessRoute><FenasojaEventsPage /></FullAccessRoute>} />
        <Route path="/checklist" element={<FullAccessRoute><ChecklistPage /></FullAccessRoute>} />
        <Route path="/team" element={<FullAccessRoute><TeamPage /></FullAccessRoute>} />
        <Route path="/ver-escala" element={<FullAccessRoute><VerEscalaPage /></FullAccessRoute>} />
        <Route path="/km-emissoes" element={<FullAccessRoute><KmEmissoesPage /></FullAccessRoute>} />
        <Route path="/settings" element={<FullAccessRoute><SettingsPage /></FullAccessRoute>} />
        <Route path="/system-report" element={<FullAccessRoute><SystemReportPage /></FullAccessRoute>} />
        <Route path="/expenses" element={<FullAccessRoute><ExpensesPage /></FullAccessRoute>} />
        <Route path="/mobility-auth" element={
          <CapabilityGuard capability="mobility_access"><MobilityAuthPage /></CapabilityGuard>
        } />
        <Route path="*" element={<LoginResumeNotFound />} />
      </Routes>
    </AuthenticatedLogisticsLayout>
  );
}

const MeetingCaptureDock = lazy(async () => ({
  default: (await import('@/components/cronograma-eventos/meeting-intelligence/MeetingCaptureDock')).MeetingCaptureDock,
}));

/** Loads the compact recording bar only when a meeting is bound to this client. */
function MeetingCaptureDockGate() {
  const capture = useOptionalMeetingCapture();
  if (!capture?.target) return null;
  return <Suspense fallback={null}><MeetingCaptureDock /></Suspense>;
}

/** Providers and global surfaces of the management system (everything except the public map host). */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
       <SessionScope>
        <LogisticsCycleProvider>
         <CapabilitiesProvider>
          <InstitutionalPeopleProvider><TooltipProvider>
          <Toaster />
          <Sonner />
           <MeetingCaptureProvider>
            <GastroMapPreviewScope>{children}</GastroMapPreviewScope>
            <WorkersLauncher />
            <PushPermissionPrompt />
            <MeetingCaptureDockGate />
           </MeetingCaptureProvider>
          </TooltipProvider></InstitutionalPeopleProvider>
         </CapabilitiesProvider>
        </LogisticsCycleProvider>
       </SessionScope>
    </AuthProvider>
  );
}

const devTools = import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true';
const lazyPage = (Page: ReturnType<typeof lazyWithRetry> | null, enabled = devTools) => () =>
  enabled && Page ? <Suspended><Page /></Suspended> : <Suspended><LoginResumeNotFound /></Suspended>;

export const LoginRoute = () => <LoginPage />;
export const OAuthConsentRoute = () => <OAuthConsent />;
export const UnsubscribeRoute = () => <UnsubscribePage />;
export const GoogleCalendarCallbackRoute = () => <Suspended><GoogleCalendarCallbackPage /></Suspended>;
export const PublicAreaRoute = () => <Suspended><PublicAreaMapPage /></Suspended>;
export const PortalRoute = () => <Suspended><CommissionPortalPage /></Suspended>;
export const TeamsDirectoryRoute = () => <OrgGuard><Suspended><TeamsDirectoryPage /></Suspended></OrgGuard>;
export const CommissionVolunteerTeamRoute = () => <OrgGuard><Suspended><CommissionVolunteerTeamPage /></Suspended></OrgGuard>;
export const WorkersRoute = () => <AuthGuard><OrgGuard><Suspended><WorkersRoot /></Suspended></OrgGuard></AuthGuard>;
export const AdminSectionRoute = () => <RouteBase base="/admin"><AdminRoutes /></RouteBase>;
export const LogisticaSectionRoute = () => <RouteBase base="/comissoes/logistica"><LogisticaModuleRoutes /></RouteBase>;
export function CommissionSectionRoute() {
  const { moduleSlug } = useParams();
  return <RouteBase base={'/comissoes/' + (moduleSlug ?? '')}><CommissionModuleRoutes /></RouteBase>;
}
export const LegacySectionRoute = () => <RouteBase base=""><LegacyLogisticsRoutes /></RouteBase>;
export const DevSoySummitRoute = lazyPage(SoySummitVisitPage, import.meta.env.DEV);
export const DevCommissionAgendaRoute = lazyPage(CommissionAgendaPreviewPage, import.meta.env.DEV);
export const DevExteriorCatalogRoute = lazyPage(ExteriorCatalogQa);
export const DevMapPrewarmRoute = lazyPage(CommercialMapPrewarmDiagnosticsPage);
export const DevMapInterfaceRoute = lazyPage(CommercialMapInterfaceDiagnosticsPage);
export const DevMapRenderingRoute = lazyPage(CommercialMapRenderingDiagnosticsPage);
