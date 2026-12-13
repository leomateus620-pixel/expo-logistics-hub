import "./styles/cronograma-operational-overrides.css";
import "./styles/cronograma-mobile.css";
import "./styles/cronograma-mobile-overlays.css";
import { InstitutionalPeopleProvider } from '@/features/volunteers/InstitutionalPeopleProvider';
import { Fragment, lazy, Suspense, useLayoutEffect, useState, type ReactNode } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { CommercialMapBootLoader } from '@/features/commercial-map/components/CommercialMapBootLoader';
import { beginCommercialMapBoot, captureCommercialMapStageRecorder } from '@/features/commercial-map/utils/performanceDiagnostics';
import { preloadHeadquartersGeometry } from '@/features/commercial-map/components/canvas/headquarters/headquartersPreparationResource';
import { loadCommercialMapRouteModule } from '@/features/commercial-map/utils/loadCommercialMapRouteModule';
import { Toaster } from '@/components/ui/toaster';
import PushPermissionPrompt from '@/components/notifications/PushPermissionPrompt';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useParams, useLocation } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthProvider';
import { MeetingCaptureProvider } from './features/agenda-meeting-intelligence/provider/MeetingCaptureProvider';
import { useOptionalMeetingCapture } from './features/agenda-meeting-intelligence/provider/meetingCaptureContext';
import { CapabilitiesProvider } from './contexts/CapabilitiesProvider';
import { LogisticsCycleProvider } from './contexts/LogisticsCycleProvider';
import { useAuth } from './hooks/useAuth';
import { useCapabilities } from './hooks/useCapabilities';
import { useCurrentOrg } from './hooks/useCurrentOrg';
import { sessionIdentity } from '@/features/portal-auth/session';
import { AuthStatus } from '@/features/portal-auth/AuthStatus';
import { isLoginResume } from '@/features/portal-auth/loginReturn';
import AuthGuard from './components/AuthGuard';
import OrgGuard from './components/OrgGuard';
import CapabilityGuard from './components/CapabilityGuard';
import Layout from './components/Layout';
import { Entry as FenasojaAIEntry } from './features/fenasoja-ai/Entry';
import WorkersLauncher from './components/WorkersLauncher';
import { GastroMapPreviewScope } from './features/gastronomia/MapPreviewScope';
import GastroAccessGuard from './features/gastronomia/AccessGuard';
import CommissionLayout from './components/commissions/CommissionLayout';
import ModuleAccessGuard from './components/commissions/ModuleAccessGuard';
import { CronogramaModuleShell } from './components/cronograma-eventos/CronogramaModuleShell';
import {
  CronogramaPermissionDenied,
  CronogramaRouteBoundary,
  CronogramaRouteLoading,
} from './components/cronograma-eventos/CronogramaRouteState';
import { VenueModuleShell } from './components/venue-events/VenueModuleShell';
import {
  VenuePermissionDenied,
  VenueRouteBoundary,
  VenueRouteLoading,
} from './components/venue-events/VenueRouteState';
import LoginPage from './pages/LoginPage';
import OAuthConsent from './pages/OAuthConsent';
import { resolveCommissionRouteModule, resolveOfficialUnit } from '@/modules/commissions/officialCommissionCatalog';
import {
  getCommissionModule,
} from './modules/commissions/commissionRegistry';
import { standardPresidentMap, usePresidentScopes } from './features/commercial-map/presidency/access';
import PresidentEntry from './features/commercial-map/presidency/PresidentEntry';
import type { CommercialMapSegmentId } from './features/commercial-map/data/commercialMapSegments';
import { resolveMapPermissions } from './features/commercial-map/utils/permissions';
import { getCommissionMapPortal } from './modules/commissions/commissionMapPortalRegistry';

const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const WorkersRoot = lazyWithRetry(() => import('./features/workers/WorkersRoot'));
const WorkersAdminGuard = lazyWithRetry(() => import('./features/workers/WorkersAdminGuard'));
const VehiclesPage = lazyWithRetry(() => import('./pages/VehiclesPage'));
const ElectricCartsPage = lazyWithRetry(() => import('./pages/ElectricCartsPage'));
const ElectricCartsReportPage = lazyWithRetry(() => import('./pages/ElectricCartsReportPage'));
const ScootersPage = lazyWithRetry(() => import('./pages/ScootersPage'));
const TransportsPage = lazyWithRetry(() => import('./pages/TransportsPage'));
const GuestsPage = lazyWithRetry(() => import('./pages/GuestsPage'));
const AgendaPage = lazyWithRetry(() => import('./pages/AgendaPage'));
const ChecklistPage = lazyWithRetry(() => import('./pages/ChecklistPage'));
const TeamPage = lazyWithRetry(() => import('./pages/TeamPage'));
const SettingsPage = lazyWithRetry(() => import('./pages/SettingsPage'));
const VerEscalaPage = lazyWithRetry(() => import('./pages/VerEscalaPage'));
const KmEmissoesPage = lazyWithRetry(() => import('./pages/KmEmissoesPage'));
const SystemReportPage = lazyWithRetry(() => import('./pages/SystemReportPage'));
const ExpensesPage = lazyWithRetry(() => import('./pages/ExpensesPage'));
const MobilityAuthPage = lazyWithRetry(() => import('./pages/MobilityAuthPage'));
const FenasojaEventsPage = lazyWithRetry(() => import('./pages/FenasojaEventsPage'));
const CronogramaEventosPage = lazyWithRetry(() => import('./pages/CronogramaEventosPage'));
const VenueEventsPage = lazyWithRetry(() => import('./pages/VenueEventsPage'));
const GoogleCalendarCallbackPage = lazyWithRetry(() => import('./pages/GoogleCalendarCallbackPage'));
const FenasojaCountdownExperiencePage = lazyWithRetry(
  () => import('./pages/FenasojaCountdownExperiencePage'),
);
const CommercialMapPage = lazyWithRetry(async () => {
  beginCommercialMapBoot();
  const record = captureCommercialMapStageRecorder();
  void preloadHeadquartersGeometry().catch(() => undefined);
  const module = await loadCommercialMapRouteModule();
  record('module-ready');
  return module;
});
const CommercialMapRenderingDiagnosticsPage = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(async () => {
    beginCommercialMapBoot();
    const record = captureCommercialMapStageRecorder();
    void preloadHeadquartersGeometry().catch(() => undefined);
    const module = await import('./features/commercial-map/diagnostics/CommercialMapRenderingDiagnosticsPage');
    record('module-ready');
    return module;
  })
  : null;
const ExteriorCatalogQa = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(() => import('./features/commercial-map/diagnostics/ExteriorCatalogQa'))
  : null;
const CommercialMapPrewarmDiagnosticsPage = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(() => import('./features/commercial-map/diagnostics/CommercialMapPrewarmDiagnosticsPage')) : null;
const CommercialMapInterfaceDiagnosticsPage = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(async () => {
    beginCommercialMapBoot();
    const record = captureCommercialMapStageRecorder();
    void preloadHeadquartersGeometry().catch(() => undefined);
    const module = await import('./features/commercial-map/diagnostics/CommercialMapInterfaceDiagnosticsPage');
    record('module-ready');
    return module;
  })
  : null;
const PublicAreaMapPage = lazyWithRetry(async () => {
  beginCommercialMapBoot();
  const record = captureCommercialMapStageRecorder();
  const module = await import('./features/commercial-map/public/PublicAreaMapPage');
  record('module-ready');
  return module;
});
const NotFound = lazyWithRetry(() => import('./pages/NotFound'));
const UnsubscribePage = lazyWithRetry(() => import('./pages/UnsubscribePage'));
const CommissionVolunteerTeamPage = lazyWithRetry(() => import('./pages/commissions/CommissionVolunteerTeamPage'));
const TeamsDirectoryPage = lazyWithRetry(() => import('./pages/commissions/TeamsDirectoryPage'));
const CommissionPortalPage = lazyWithRetry(() => import('./pages/commissions/CommissionPortalPage'));
const GastronomiaPage = lazyWithRetry(() => import('./features/gastronomia/GastronomiaPage'));
const CommissionDashboardPlaceholder = lazyWithRetry(() => import('./pages/commissions/CommissionDashboardPlaceholder'));
const CommissionWorkspacePage = lazyWithRetry(() => import('./pages/commissions/CommissionWorkspacePage'));
const SoySummitVisitPage = lazyWithRetry(() => import('./features/soy-summit/SoySummitVisitPage'));
const CommissionAgendaPreviewPage = (import.meta.env.DEV || import.meta.env.VITE_COMMERCIAL_MAP_DIAGNOSTICS === 'true')
  ? lazyWithRetry(() => import('./features/commission-agenda/dev/CommissionAgendaPreviewPage'))
  : null;
const FinancialManagementPage = lazyWithRetry(() => import('./pages/commissions/FinancialManagementPage'));
const CommissionCommercialMapPage = lazyWithRetry(async () => {
  beginCommercialMapBoot();
  const record = captureCommercialMapStageRecorder();
  void preloadHeadquartersGeometry().catch(() => undefined);
  const module = await import('./pages/commissions/CommissionCommercialMapPage');
  record('module-ready');
  return module;
});
const AdminPortalPage = lazyWithRetry(() => import('./pages/admin/AdminPortalPage'));
const AdminOverviewPage = lazyWithRetry(() => import('./pages/admin/AdminOverviewPage'));
const AdminCommissionPage = lazyWithRetry(() => import('./pages/admin/AdminCommissionPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 1000 * 60 * 60 * 24,
    },
  },
});

const FullAccessRoute = ({ children }: { children: ReactNode }) => (
  <CapabilityGuard capability="full_access">{children}</CapabilityGuard>
);

const RouteFallback = () => /mapa-comercial|commercial-map/.test(window.location.pathname) ? <CommercialMapBootLoader force /> : (
  <div className="min-h-[40vh] flex items-center justify-center">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
  </div>
);

function Suspended({ children }: { children: ReactNode }) {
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

function RootRoute() {
  const location = useLocation();
  return <Navigate to={{ pathname: '/portal', search: location.search, hash: location.hash }} replace />;
}

function InternalRoutesBoundary() {
  return <AuthGuard><Outlet /><FenasojaAIEntry /></AuthGuard>;
}

function LoginResumeNotFound() {
  return isLoginResume(useLocation().state) ? <Navigate to="/portal" replace /> : <NotFound />;
}

/** Clear organization-bound state before mounting the next workspace. */
function SessionScope({ children }: { children: ReactNode }) {
  const { user, session } = useAuth();
  const { orgId } = useCurrentOrg();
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
  }, [scope, mountedScope]);
  if (publicArea) return <Fragment key="public-area">{children}</Fragment>;
  return scope === mountedScope ? <Fragment key={scope}>{children}</Fragment> : <AuthStatus />;
}


function CommercialMapRoute() {
  return <AuthGuard><OrgGuard><CommercialMapAdmission /></OrgGuard></AuthGuard>;
}

function CommercialMapAdmission() {
  const { hasCapability, isLoading } = useCapabilities();
  const access = usePresidentScopes();
  const { search } = useLocation();
  const requested = new URLSearchParams(search).get('presidencia');
  if (isLoading) return <CommercialMapBootLoader force />;
  if (!requested && hasCapability('map.view')) return <Suspended><CommercialMapPage /></Suspended>;
  if (access.isPending) return <CommercialMapBootLoader force />;
  if (access.isError && !access.data) return <main className="p-6"><p role="alert">Não foi possível verificar o acesso ao mapa.</p>
    <button className="min-h-11 underline" onClick={() => void access.refetch()}>Tentar novamente</button></main>;
  const scopes = access.data ?? [];
  const scope = requested ? scopes.find(item => item.slug === requested) : scopes[0];
  if (scope && access.userId && access.orgId) return <Suspended><CommercialMapPage
    key={[access.userId, access.orgId, scope.project_id, scope.commission_id].join('/')}
    president={{ userId: access.userId, orgId: access.orgId, scope }} /></Suspended>;
  if (requested) return <Navigate to="/portal" replace />;
  return <CapabilityGuard capability="map.view"><Suspended><CommercialMapPage /></Suspended></CapabilityGuard>;
}

function LogisticaModuleRoutes() {
  const logistica = getCommissionModule('logistica');
  const location = useLocation();
  const institutional = resolveOfficialUnit('logistica');
  if (logistica && institutional && /\/agenda(?:\/|$)/.test(location.pathname)) {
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

function CommissionModuleRoutes() {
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

  // Institutional agenda has a canonical destination even in specialized/legacy portals.
  if (officialUnit && /\/agenda(?:\/|$)/.test(location.pathname)) {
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

function AdminRoutes() {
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

function CronogramaModuleRoute() {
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

function CronogramaCountdownExperienceRoute() {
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

function VenueEventsModuleRoute() {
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

function LegacyLogisticsRoutes() {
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
  default: (await import('./components/cronograma-eventos/meeting-intelligence/MeetingCaptureDock')).MeetingCaptureDock,
}));

/** Loads the compact recording bar only when a meeting is bound to this client. */
function MeetingCaptureDockGate() {
  const capture = useOptionalMeetingCapture();
  if (!capture?.target) return null;
  return <Suspense fallback={null}><MeetingCaptureDock /></Suspense>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <BrowserRouter>
       <SessionScope>
        <LogisticsCycleProvider>
         <CapabilitiesProvider>
          <InstitutionalPeopleProvider><TooltipProvider>
          <Toaster />
          <Sonner />
           <MeetingCaptureProvider>
            <GastroMapPreviewScope><Routes>
              <Route path="/login" element={<LoginPage />} />
              {import.meta.env.DEV && <Route path="/__dev/soy-summit" element={<Suspended><SoySummitVisitPage /></Suspended>} />}
              <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
              <Route path="/unsubscribe" element={<UnsubscribePage />} />
              <Route path="/login/admin" element={<LoginPage />} />
              <Route path="/login/:moduleSlug" element={<LoginPage />} />
              <Route path="/google-calendar/callback" element={<Suspended><GoogleCalendarCallbackPage /></Suspended>} />
              <Route path="/areas/:slug/:token" element={<Suspended><PublicAreaMapPage /></Suspended>} />
              {import.meta.env.DEV && CommissionAgendaPreviewPage && (
                <Route path="/__dev/comissao-agenda" element={<Suspended><CommissionAgendaPreviewPage /></Suspended>} />
              )}
              <Route element={<InternalRoutesBoundary />}>
              <Route path="/" element={<RootRoute />} />
              <Route path="/portal" element={<Suspended><CommissionPortalPage /></Suspended>} />
              <Route path="/equipes" element={<OrgGuard><Suspended><TeamsDirectoryPage /></Suspended></OrgGuard>} />
              <Route path="/comissoes/:moduleSlug/equipe" element={<OrgGuard><Suspended><CommissionVolunteerTeamPage /></Suspended></OrgGuard>} />
              <Route path="/admin/*" element={<AdminRoutes />} />
              <Route path="/equipe-ia/*" element={<AuthGuard><OrgGuard><Suspended><WorkersRoot /></Suspended></OrgGuard></AuthGuard>} />
              <Route
                path="/cronograma-eventos/contagem-oficial"
                element={<CronogramaCountdownExperienceRoute />}
              />
              <Route path="/cronograma-eventos" element={<CronogramaModuleRoute />} />
              <Route path="/eventos-restaurante-arena" element={<VenueEventsModuleRoute />} />
              <Route path="/eventos-restaurante-arena/:venueSlug" element={<VenueEventsModuleRoute />} />
              <Route path="/eventos-restaurante-arena/:venueSlug/:viewSlug" element={<VenueEventsModuleRoute />} />
              <Route path="/mapa-comercial" element={<CommercialMapRoute />} />
              {ExteriorCatalogQa && <Route path="/__dev/exterior-catalog" element={<Suspended><ExteriorCatalogQa /></Suspended>} />}
              {CommercialMapPrewarmDiagnosticsPage && <Route path="/__dev/commercial-map-prewarm" element={<Suspended><CommercialMapPrewarmDiagnosticsPage /></Suspended>} />}
              {CommercialMapInterfaceDiagnosticsPage && (
                <Route path="/__dev/commercial-map-interface" element={<Suspended><CommercialMapInterfaceDiagnosticsPage /></Suspended>} />
              )}
              {CommercialMapRenderingDiagnosticsPage && (
                <Route
                  path="/__dev/commercial-map-rendering"
                  element={<Suspended><CommercialMapRenderingDiagnosticsPage /></Suspended>}
                />
              )}
              <Route path="/comissoes/logistica/*" element={<LogisticaModuleRoutes />} />
              <Route path="/comissoes/:moduleSlug/*" element={<CommissionModuleRoutes />} />
              <Route path="/*" element={<LegacyLogisticsRoutes />} />
              </Route>
            </Routes></GastroMapPreviewScope>
            <WorkersLauncher />
            <PushPermissionPrompt />
            <MeetingCaptureDockGate />
           </MeetingCaptureProvider>
          </TooltipProvider></InstitutionalPeopleProvider>
         </CapabilitiesProvider>
        </LogisticsCycleProvider>
       </SessionScope>
      </BrowserRouter>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
