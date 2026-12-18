import { MapSourceCredit } from './components/panels/UltraQuality';
import { UltraSession, createUltraSession } from './state/parkSession';
import { useMapSelection } from '@/features/fenasoja-ai/host';
import { OrderDocumentsContext } from './dashboard/salesOrders/OrderDocumentsContext';
import type { TimelineView } from './timeline/timelineCamera';
import { createReplaySession, type ReplaySession } from './timeline/replaySession';
import { TIMELINE_PROJECT } from './timeline/timeline';
import { TimelineControls } from './timeline/TimelineControls';
import { commercialMapDiagnosticsEnabled } from './utils/performanceDiagnostics';
import { CommercialMapBootLoader } from './components/CommercialMapBootLoader';
import { useCommercialMapBootVisit } from './hooks/useCommercialMapBootVisit';
import { useExporuralRevisionSelection } from './hooks/useExporuralRevisionSelection';
import { Profiler, lazy, Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { usePresidentScopes } from './presidency/access';
import { presidentSceneKey, usePresidentMap } from './presidency/usePresidentMap';
import type { PresidentOwner } from './presidency/usePresidentInventory';
import { PresidentMapDetails } from './presidency/PresidentMapDetails';
import { useLocation, useNavigate, useSearchParams } from '@/lib/app-router';
import { useAuth } from '@/hooks/useAuth';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Box,
  DatabaseZap,
  MapPinPlus,
  MousePointer2,
  RefreshCw,
  Rocket,
  Ruler,
  Send,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  FULL_COMMERCIAL_MAP_SCOPE,
  useCommercialMap,
  useMapEntityFilter,
  useMapMutations,
  useMapPermissions,
} from './hooks/useCommercialMap';
import { MapLotDeepLink } from './components/MapLotDeepLink';
import { useCommercialMapStore } from './state/useCommercialMapStore';
import { useVisitStore } from './visit/useVisitStore';
import { VisitOverlay } from './visit/VisitOverlay';
import { SoyHarvestOverlay } from './harvest/SoyHarvestOverlay';
import { useSoyHarvestStore } from './harvest/useSoyHarvestStore';
import { useSoyHarvestLifecycle } from './harvest/useSoyHarvestLifecycle';
import { isSoyHarvestCameraOwned } from './harvest/soyHarvestOwnership';
import { ChristmasOverlay } from './christmas/ChristmasOverlay';
import { useChristmasSession } from './christmas/christmasSession';
import { preloadCommercialMapCanvas } from './utils/preloadCanvas';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { classifyCommercialMapFailure } from './queries/commercialMapRetryPolicy';
// Arquivo da cena desatualizado após publicação: uma única recarga protegida.
type CanvasModule = Awaited<ReturnType<typeof preloadCommercialMapCanvas>>;
const CommercialMapCanvas = lazyWithRetry(
  (() => preloadCommercialMapCanvas()) as unknown as () => Promise<{ default: ComponentType<unknown> }>,
) as unknown as ReturnType<typeof lazy<CanvasModule['default']>>;
import { CommercialMapRendererStatus } from './components/CommercialMapRendererStatus';
import { MapToolbar } from './components/controls/MapToolbar';
import { CommercialMapTopBar } from './components/controls/CommercialMapTopBar';
import { CommercialMapDock } from './components/dock/CommercialMapDock';
import { CommercialMapHeaderTools } from './components/shell/CommercialMapHeaderTools';
import { SalesModeLayer } from './sales/components/SalesModeLayer';
import { SaleAttemptsRecovery } from './sales/components/SaleAttemptRecovery';
import { useSalesStore } from './sales/useSalesSelection';
const GeometryEditor = lazy(() => import('./components/editor/GeometryEditor').then((m) => ({ default: m.GeometryEditor })));
const LotCreationWorkspace = lazy(() => import('./components/editor/LotCreationWorkspace').then((m) => ({ default: m.LotCreationWorkspace })));
const EntityDetailsPanel = lazy(() => import('./components/panels/MapPanels').then((m) => ({ default: m.EntityDetailsPanel })));
const LayersPanel = lazy(() => import('./components/panels/MapPanels').then((m) => ({ default: m.LayersPanel })));
const MapListView = lazy(() => import('./components/panels/EntityExplorer').then((m) => ({ default: m.MapListView })));
const ResultsPanel = lazy(() => import('./components/panels/EntityExplorer').then((m) => ({ default: m.ResultsPanel })));
const CalibrationPanel = lazy(() => import('./components/panels/CalibrationPanel').then((m) => ({ default: m.CalibrationPanel })));
const CommercialDashboard = lazy(() => import('./dashboard/CommercialDashboard'));
import { PavilionModuleCard } from './components/panels/PavilionModuleCard';
import { ManagedMapPreferences } from './preferences/ManagedMapPreferences';
import { ParkingInspector } from './components/panels/ParkingInspector';
import { MapPanelBoundary } from './components/panels/MapPanelBoundary';
import { resolveStrategicLandmarkKind } from './utils/landmarks';
import { resolveCommercialPavilionModulePlan } from './utils/commercialPavilionModules';
import { OFFICIAL_REFERENCE_REVISION } from './data/officialExterior2026';
import { REAR_PARKING_BLOCKS, rearParkingVisibleInArea, rearParkingLayerPresentation } from './data/rearParking';
import {
  COMMERCIAL_MAP_SEGMENT_IDS,
  getCommercialMapSegment,
  type CommercialMapSegmentDefinition,
  type CommercialMapSegmentId,
} from './data/commercialMapSegments';
import {
  areaScopeFromSearchParams,
  scopeCommercialMapData,
  type CommercialMapAreaScope,
} from './utils/areaScope';
import { canUseTechnicalValidationOverlay } from './utils/technicalValidation';
import { lunarLaunchPhaseLabel } from './utils/lunarLaunch';
import { recordCommercialMapProfiler } from './utils/profilerDiagnostics';
import { getCommercialMapBootSnapshot, markCommercialMapStage, subscribeCommercialMapBoot } from './utils/performanceDiagnostics';
import { canHandleCommercialDashboardEscape, canHandleCommercialMapEscape, getCommercialDashboardFocusableElements } from './utils/contextualNavigation';
import { buildPavilionModuleCommercialIndex, resolveCommercialPavilionModuleNavigationTarget } from './utils/pavilionModuleCommercial';
import { useCommercialDashboardSync } from './dashboard/useCommercialDashboardSync';
import { useWorkspaceHistory } from './hooks/useWorkspaceHistory';
import { useCommercialMapRevision } from './hooks/useCommercialMapRevision';
import { scheduleCommercialMapRefresh } from './queries/commercialMapRefresh';
import { useSaleInspectionStore } from './state/useSaleInspectionStore';
import { resolveSaleInspection, type SaleInspectionGroup, type SaleInspectionResolution, type SaleInspectionSpace } from './utils/saleInspectionGroups';
import { SaleInspectionPanel } from './components/panels/SaleInspectionPanel';
import { useSalesOrdersUiStore } from './dashboard/salesOrders/useSalesOrdersUiStore';
import type { SaleOrderSummary } from './dashboard/salesOrders/salesOrdersService';
import type { CommercialMapData, CommercialMapQueryScope, MapPermissions } from './types';
import './commercial-map.css';
import './commercial-map-mobile.css';
import './visit/visit.css';

import { useWebGLAvailability } from './hooks/useWebGLAvailability';
import { PublicInterestDialog } from './public/PublicInterestDialog';

function syncFailureKind(error: unknown): 'timeout' | 'network' | 'other' {
  const failure = error as { code?: string; message?: string } | null;
  const text = `${failure?.code ?? ''} ${failure?.message ?? String(error ?? '')}`;
  if (/57014|statement timeout|canceling statement|timeout/i.test(text)) return 'timeout';
  if (/failed to fetch|network|load failed|ECONN/i.test(text)) return 'network';
  return 'other';
}

function MapFeatureBoundary({ id, children }: { id: string; children: ReactNode }) {
  return <MapPanelBoundary resetKey={id} title="Ferramenta indisponível">
    <Suspense fallback={<aside role="status" className="commercial-map-panel commercial-map-details-skeleton">Carregando ferramenta…</aside>}>
      {children}
    </Suspense>
  </MapPanelBoundary>;
}

/** Código curto, sem dados pessoais, para identificar a causa em relatos. */
function failureReference(error: unknown) {
  const e = (error ?? {}) as { code?: unknown; status?: unknown; name?: unknown };
  return String(e.code || e.status || '') || classifyCommercialMapFailure(error);
}

const HydrologicalNetworkLegend = lazy(() => import('./components/panels/HydrologicalNetworkLegend').then(module => ({ default: module.HydrologicalNetworkLegend })));

function MapPageSkeleton({ recovering = false }: { recovering?: boolean }) {
  return (
    <div className="commercial-map-shell is-loading">
      <CommercialMapBootLoader force recovering={recovering} />
    </div>
  );
}

function EntityDetailsPanelSkeleton() {
  return (
    <aside
      className="commercial-map-panel commercial-map-details-panel commercial-map-details-skeleton"
      aria-label="Carregando detalhes da estrutura"
      aria-live="polite"
    >
      <div className="commercial-map-panel-header">
        <div>
          <span>Estrutura selecionada</span>
          <h2>Carregando detalhes…</h2>
        </div>
      </div>
      <div className="commercial-map-details-skeleton__content" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </aside>
  );
}

function CommercialDashboardSkeleton() {
  return <div className="mx-auto max-w-[1500px] space-y-5 p-6 md:p-10" role="status" aria-label="Preparando Dashboard Comercial">
    <div className="h-8 w-64 animate-pulse rounded-lg bg-white" aria-hidden="true" />
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-white" />)}
    </div>
    <div className="h-64 animate-pulse rounded-xl bg-white" aria-hidden="true" />
  </div>;
}

const EMPTY_ENTITIES: CommercialMapData['entities'] = [];
const EMPTY_LOTS: CommercialMapData['lots'] = [];
const PresidentWorkspace = lazy(() => import('./presidency/PresidentWorkspace'));

interface CommercialMapPageProps {
  president?: PresidentOwner;
  scope?: CommercialMapQueryScope;
  /** Official fixtures for the DEV-only interface diagnostics route. */
  previewData?: CommercialMapData;
  previewWebGLUnavailable?: boolean;
  /** Keeps the 3D scene alive in memory while a sibling internal route (e.g. Origem dos expositores) is active. */
  suspended?: boolean;
}

function withPersistedCamera(
  segment: CommercialMapSegmentDefinition | null,
  data: CommercialMapData | undefined,
) {
  const camera = data?.scope?.mode === 'commission' ? data.scope.cameraConfig : null;
  const direction = camera?.direction;
  if (!segment || !Array.isArray(direction) || direction.length !== 3) return segment;

  return {
    ...segment,
    camera: {
      direction: direction.map(Number) as [number, number, number],
      padding: Number(camera!.padding),
      minDistanceRatio: Number(camera!.minDistanceRatio),
      maxDistanceRatio: Number(camera!.maxDistanceRatio),
    },
  } satisfies CommercialMapSegmentDefinition;
}

const COMMISSION_READ_ONLY_PERMISSIONS: MapPermissions = {
  canView: true,
  canEdit: false,
  canEditGeometry: false,
  canManageLots: false,
  canEditPricing: false,
  canManageSales: false,
  canManageContracts: false,
  canManageLayers: false,
  canViewMapAnalytics: false,
  isMapAdmin: false,
};

export default function CommercialMapPage(props: CommercialMapPageProps) {
  useCommercialMapBootVisit();
  return props.president ? <PresidentMapLoader president={props.president} suspended={props.suspended} /> : <StandardMapLoader {...props} />;
}

function StandardMapLoader(props: CommercialMapPageProps) {
  const { user } = useAuth();
  const mapQuery = useCommercialMap(props.scope ?? FULL_COMMERCIAL_MAP_SCOPE);
  const workspace = <MapWorkspace {...props} mapQuery={mapQuery} />;
  return props.previewData ? workspace : <ManagedMapPreferences key={user?.id}>{workspace}</ManagedMapPreferences>;
}

function PresidentMapLoader({ president, suspended }: { president: PresidentOwner; suspended?: boolean }) {
  const { userId, orgId, scope } = president;
  const owner = useMemo(() => ({ userId, orgId, scope }), [userId, orgId, scope]);
  const mapQuery = usePresidentMap(owner);
  return <ManagedMapPreferences key={userId}><MapWorkspace president={owner} suspended={suspended} mapQuery={mapQuery} /></ManagedMapPreferences>;
}

type MapLoadState = Pick<ReturnType<typeof useCommercialMap>, 'data' | 'dataUpdatedAt' | 'isLoading' | 'isError' | 'isFetching' | 'failureCount' | 'error'>
  & { refetch: (options?: { cancelRefetch?: boolean }) => Promise<unknown>; verifySearch?: () => Promise<boolean> };

function MapWorkspace({ scope = FULL_COMMERCIAL_MAP_SCOPE, previewData, previewWebGLUnavailable = false, president, suspended = false, mapQuery }:
  CommercialMapPageProps & { mapQuery: MapLoadState }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const currentLocation = useLocation();
  const [params, setSearchParams] = useSearchParams();
  const mapRoute = useRef({ location: currentLocation, searchParams: params });
  if (!suspended) mapRoute.current = { location: currentLocation, searchParams: params };
  const { location, searchParams } = mapRoute.current;
  const isCommissionScope = Boolean(president) || scope.mode === 'commission';
  const lockedSegmentId = scope.mode === 'commission'
    ? scope.segmentId as CommercialMapSegmentId
    : null;
  // A segment is a presentation filter. Only commission permissions restrict data scope.
  const areaScope: CommercialMapAreaScope = lockedSegmentId ?? 'park';
  const isExporural = areaScope === 'exporural';
  const registeredScopedSegment = areaScope === 'park' ? null : getCommercialMapSegment(areaScope);
  const { available: webglAvailable, retry: retryWebGL, attempts: webglAttempts, canRetry: canRetryWebGL } = useWebGLAvailability(Boolean(previewData && previewWebGLUnavailable));
  useEffect(() => {
    markCommercialMapStage('route-mounted');
    // Start during the data wait. Catch speculative errors; lazy owns error UI.
    if (webglAvailable) void preloadCommercialMapCanvas().catch(() => undefined);
  }, [webglAvailable]);
  const resolvedPermissions = useMapPermissions();
  const presidentScopes = usePresidentScopes();
  const isPreview = commercialMapDiagnosticsEnabled && Boolean(previewData);
  useEffect(() => { if (isPreview) markCommercialMapStage('fixture-data-ready'); }, [isPreview]);
  const permissions = isCommissionScope || isPreview ? COMMISSION_READ_ONLY_PERMISSIONS : resolvedPermissions;
  const { bootstrap, exporuralSync, publish } = useMapMutations();
  const selectedEntityId = useCommercialMapStore((state) => state.selectedEntityId);
  const selectedModuleId = useCommercialMapStore((state) => state.selectedModuleId);
  const visitEnabled = useVisitStore((state) => state.enabled);
  const interiorEntityId = useCommercialMapStore((state) => state.interiorEntityId);
  const exitInterior = useCommercialMapStore((state) => state.exitInterior);
  const activePanel = useCommercialMapStore((state) => state.activePanel);
  const setActivePanel = useCommercialMapStore((state) => state.setActivePanel);
  const workspaceMode = useCommercialMapStore((state) => state.workspaceMode);
  const workspaceBeforeVisit = useRef(workspaceMode);
  if (!visitEnabled) workspaceBeforeVisit.current = workspaceMode;
  const setWorkspaceMode = useCommercialMapStore((state) => state.setWorkspaceMode);
  const setTechnicalValidationVisible = useCommercialMapStore((state) => state.setTechnicalValidationVisible);
  const hydrologicalModeActive = useCommercialMapStore((state) => state.hydrologicalModeActive);
  const parkingInspectionOpen = useCommercialMapStore((state) => state.parkingInspectionOpen);
  const closeParkingInspection = useCommercialMapStore((state) => state.closeParkingInspection);
  const layerVisibility = useCommercialMapStore((state) => state.layerVisibility);
  const layerOpacity = useCommercialMapStore((state) => state.layerOpacity);
  const activeSegmentId = useCommercialMapStore((state) => state.activeSegmentId);
  const activeScopeKey = useCommercialMapStore((state) => state.activeScopeKey);
  const requestSegmentFocus = useCommercialMapStore((state) => state.requestSegmentFocus);
  const clearSegmentFocus = useCommercialMapStore((state) => state.clearSegmentFocus);
  const setSelectedEntityId = useCommercialMapStore((state) => state.setSelectedEntityId);
  const activateScope = useCommercialMapStore((state) => state.activateScope);
  const lunarLaunchPhase = useCommercialMapStore((state) => state.lunarLaunchPhase);
  const lunarLaunchReturning = useCommercialMapStore((state) => state.lunarLaunchReturning);
  const lunarLaunchReturnAvailable = useCommercialMapStore((state) => state.lunarLaunchReturnAvailable);
  const lunarLaunchPreviousPanel = useCommercialMapStore((state) => state.lunarLaunchPreviousPanel);
  const requestLunarLaunchSkip = useCommercialMapStore((state) => state.requestLunarLaunchSkip);
  const requestLunarLaunchReturn = useCommercialMapStore((state) => state.requestLunarLaunchReturn);
  const lastInteriorEntityId = useRef<string | null>(null);
  const [publishReason, setPublishReason] = useState('Publicação após revisão cartográfica e comercial');
  const [internalDashboardOpen, setDashboardOpen] = useState(false);
  const [recoveredSalesOpen, setRecoveredSalesOpen] = useState(false);
  const dashboardAvailable = permissions.canViewMapAnalytics && !isPreview && !isCommissionScope && !visitEnabled;
  const presidentDashboard = !dashboardAvailable && !isPreview && !visitEnabled
    ? presidentScopes.data?.find(item => item.project_id === mapQuery.data?.project?.id && (!president || item.commission_id === president.scope.commission_id) && (!lockedSegmentId || item.slug === lockedSegmentId)) : undefined;
  const recoveredSalesAvailable = permissions.canManageSales && !isPreview && !isCommissionScope && !visitEnabled;
  const presidentPanel = Boolean(presidentDashboard) && searchParams.get('painel') === 'dashboard';
  const internalDashboardVisible = dashboardAvailable || (recoveredSalesOpen && recoveredSalesAvailable);
  const requestedDashboard = dashboardAvailable && !president && searchParams.get('painel') === 'dashboard';
  const dashboardOpen = Boolean(presidentPanel) || requestedDashboard || (internalDashboardOpen && internalDashboardVisible);
  const dashboardVisible = Boolean(presidentPanel) || internalDashboardVisible;
  const [saleResolution, setSaleResolution] = useState<SaleInspectionResolution | null>(null);
  useEffect(() => () => useSaleInspectionStore.getState().clear(), []);
  const dashboardOverlayRef = useRef<HTMLDivElement>(null);
  const getDashboardScrollContainer = useCallback(() => dashboardOverlayRef.current, []);
  const dashboardDockRef = useRef<HTMLDivElement>(null);
  const dashboardViewportRef = useRef<HTMLDivElement>(null);
  const closeDashboard = useCallback(() => {
    setDashboardOpen(false);
    setRecoveredSalesOpen(false);
    if (presidentPanel || requestedDashboard) setSearchParams(current => {
      const next = new URLSearchParams(current);
      next.delete('painel');
      next.delete('ficha');
      return next;
    }, { replace: true });
    window.requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(
      '[data-commercial-dashboard-trigger]',
    )?.focus());
  }, [presidentPanel, requestedDashboard, setSearchParams]);
  const technicalValidationAllowed = !isCommissionScope
    && canUseTechnicalValidationOverlay(areaScope, permissions);
  const mapScopeKey = president ? presidentSceneKey(president) : scope.mode === 'commission'
    ? `commission:${scope.commissionId}:${scope.segmentId}`
    : 'full-map';
  const ultra = useMemo(() => !isCommissionScope && webglAvailable && import.meta.env.VITE_MAP_ULTRA_REALISTIC !== 'false'
    ? createUltraSession() : null, [isCommissionScope, webglAvailable, mapScopeKey, user?.id, mapQuery.data?.project.id]);
  const lunarLaunchActive = lunarLaunchPhase !== 'idle';
  const lunarCinematicUiActive = lunarLaunchActive || lunarLaunchReturning;
  const christmasPhase = useChristmasSession((state) => state.phase);
  const christmasPlaying = christmasPhase === 'preparing' || christmasPhase === 'flying';
  const christmasSessionOpen = christmasPhase !== 'idle';
  const checkoutOpen = useSalesStore((state) => state.checkoutOpen);
  const salesModeActive = useSalesStore((state) => state.salesModeActive);
  const sunriseInDaylight = useCommercialMapStore((state) => state.sunrisePhase === 'running' && !state.nightModeActive);
  const cameraNavigating = useCommercialMapStore((state) => state.cameraNavigating);
  const rendererStatusForChristmas = useSyncExternalStore(subscribeCommercialMapBoot, () => {
    const boot = getCommercialMapBootSnapshot();
    return boot.failed ? 'failed' : boot.commercialMapReady ? 'ready' : 'loading';
  });
  const previousMapScope = useRef(mapScopeKey);
  // The Zustand store outlives the authenticated route. Drop consultation
  // state on true disposal, never on the ordinary suspended menu transition.
  useLayoutEffect(() => () => {
    const state = useCommercialMapStore.getState();
    if (state.activeScopeKey === mapScopeKey) state.activateScope(null, null);
  }, [mapScopeKey]);

  useEffect(() => {
    if (!dashboardVisible) setDashboardOpen(false);
  }, [dashboardVisible]);

  useEffect(() => {
    if (dashboardDockRef.current) dashboardDockRef.current.inert = dashboardOpen;
    if (dashboardViewportRef.current) dashboardViewportRef.current.inert = dashboardOpen;
  }, [dashboardOpen]);

  useEffect(() => {
    if (dashboardOpen && dashboardOverlayRef.current
      && !dashboardOverlayRef.current.contains(document.activeElement)) {
      dashboardOverlayRef.current.focus({ preventScroll: true });
    }
  }, [dashboardOpen]);

  const dashboardQueryClient = useQueryClient();
  const refreshCommercialSnapshot = useCallback(() => scheduleCommercialMapRefresh(dashboardQueryClient), [dashboardQueryClient]);
  const mapRevision = useCommercialMapRevision({
    projectId: mapQuery.data?.source === 'database' ? mapQuery.data.project?.id : null,
    dataRevision: mapQuery.data?.revision ?? null,
    enabled: !suspended && !isPreview && !isCommissionScope,
    isFetching: mapQuery.isFetching,
    hasError: mapQuery.isError,
    refetch: refreshCommercialSnapshot,
  });
  const salesSummaryProjectId = mapQuery.data?.source === 'database' ? mapQuery.data.project?.id : null;
  const refreshDashboardSales = useCallback(async () => {
    if (!salesSummaryProjectId) return;
    // Reuse the dashboard's existing cycle; document changes need not alter map revision.
    await dashboardQueryClient.invalidateQueries({
      queryKey: ['commercial-sale-orders', salesSummaryProjectId],
    }, { cancelRefetch: false });
  }, [dashboardQueryClient, salesSummaryProjectId]);
  useCommercialDashboardSync({
    open: dashboardOpen && !suspended,
    enabled: !suspended && !isPreview && !isCommissionScope && permissions.canViewMapAnalytics,
    isFetching: mapQuery.isFetching,
    refetch: mapRevision.check,
    refreshSales: refreshDashboardSales,
  });

  useEffect(() => () => {
    const visit = useVisitStore.getState();
    if (visit.enabled) { visit.exit(); visit.finishExit(); }
  }, []);
  useLayoutEffect(() => {
    if (!suspended) return;
    const visit = useVisitStore.getState();
    if (visit.enabled) { visit.exit(); visit.finishExit(); }
  }, [suspended]);

  useEffect(() => {
    // A commission change replaces the authorized snapshot. Do not carry a
    // visitor or return selection from the previous scope into the new one.
    if (previousMapScope.current !== mapScopeKey && useVisitStore.getState().enabled) {
      useVisitStore.getState().exit();
      useVisitStore.getState().finishExit();
    }
    previousMapScope.current = mapScopeKey;
    activateScope(mapScopeKey, lockedSegmentId);
  }, [activateScope, lockedSegmentId, mapScopeKey]);

  useEffect(() => {
    if (isCommissionScope && lockedSegmentId && activeSegmentId !== lockedSegmentId) {
      activateScope(mapScopeKey, lockedSegmentId);
    }
  }, [activateScope, activeSegmentId, isCommissionScope, lockedSegmentId, mapScopeKey]);

  const data = isPreview ? previewData : mapQuery.data;
  useExporuralRevisionSelection(data);
  const scopedSegment = useMemo(
    () => withPersistedCamera(registeredScopedSegment, data),
    [data, registeredScopedSegment],
  );
  const scopedData = useMemo(
    () => scopeCommercialMapData(
      { entities: data?.entities ?? [], lots: data?.lots ?? [] },
      areaScope,
    ),
    [areaScope, data?.entities, data?.lots],
  );
  const soyHarvestActive = useSoyHarvestStore(state => state.enabled || state.status === 'restoring');
  const soyHarvestAvailable = webglAvailable && (areaScope === 'park' || areaScope === 'exporural')
    && (!activeSegmentId || activeSegmentId === 'exporural')
    && scopedData.entities.some(entity => entity.publicIdentifier === 'Q-R-01');
  useSoyHarvestLifecycle(soyHarvestAvailable, !suspended && workspaceMode === '3d' && !dashboardOpen);
  // Contexto cartográfico em ambos os modos, sem inventário comercial de
  // outros segmentos. A seleção permanece restrita ao segmento autorizado.
  const commissionSceneEntities = useMemo(() => {
    if (!isCommissionScope || !data?.parkContextEntities?.length) return null;
    const own = new Set(scopedData.entities.map((entity) => entity.id));
    return [...scopedData.entities, ...data.parkContextEntities.filter((entity) => !own.has(entity.id))];
  }, [data?.parkContextEntities, isCommissionScope, scopedData.entities]);
  const commissionInteractiveEntityIds = useMemo(
    () => (isCommissionScope ? new Set(scopedData.entities.map((entity) => entity.id)) as ReadonlySet<string> : null),
    [isCommissionScope, scopedData.entities],
  );
  const enterablePavilionIds = useMemo(() => president ? new Set(scopedData.entities.flatMap(entity =>
    entity.classification === 'INTERNAL_STAND' && entity.parentEntityId ? [entity.parentEntityId] : [])) : undefined,
  [president, scopedData.entities]);
  const parkingAvailable = rearParkingVisibleInArea(areaScope) && !hydrologicalModeActive
    && rearParkingLayerPresentation(data?.entities ?? [], layerVisibility, layerOpacity).visible;
  useEffect(() => {
    if (!parkingAvailable && parkingInspectionOpen) closeParkingInspection();
  }, [closeParkingInspection, parkingAvailable, parkingInspectionOpen]);
  const mapSearch = useCommercialMapStore(state => state.search);
  const [verifiedSearch, setVerifiedSearch] = useState('');
  const verifySearch = useRef(mapQuery.verifySearch);
  verifySearch.current = mapQuery.verifySearch;
  useEffect(() => {
    setVerifiedSearch('');
    if (!president || !mapSearch.trim()) return;
    let current = true;
    const timer = window.setTimeout(() => { void verifySearch.current?.().then(allowed => {
      if (current && allowed) setVerifiedSearch(mapSearch);
    }); }, 200);
    return () => { current = false; window.clearTimeout(timer); };
  }, [president, mapSearch]);
  const pendingSearch = president && mapSearch.trim() && verifiedSearch !== mapSearch;
  const mapFilter = useMapEntityFilter(pendingSearch ? EMPTY_ENTITIES : scopedData.entities, pendingSearch ? EMPTY_LOTS : scopedData.lots);
  // DOM controls commit the current selection first; scene styling can render
  // concurrently using the existing objects. React discards superseded results.
  const presentation = useMemo(() => ({
    activeSegmentId, interiorEntityId,
    matchingEntityIds: mapFilter.matchingEntityIds,
    filtersActive: mapFilter.hasActiveCriteria,
  }), [activeSegmentId, interiorEntityId, mapFilter.matchingEntityIds, mapFilter.hasActiveCriteria]);
  const scenePresentation = useDeferredValue(presentation);
  const timelineViewReader = useRef<(() => TimelineView | null) | null>(null);
  const historyPose = useWorkspaceHistory(
    mapScopeKey + '/' + (data?.project.id ?? ''), location.state?.__TSR_key, suspended,
    searchParams.has('area') || searchParams.has('lote') || salesModeActive || checkoutOpen, timelineViewReader, scopedData.entityIds,
  );
  const [timeline, setTimeline] = useState<{ owner: string; session: ReplaySession } | null>(null);
  const canReplay = Boolean(user && data?.project.id === TIMELINE_PROJECT && data.source === 'database'
    && !isPreview && permissions.canView && !isCommissionScope && webglAvailable && (workspaceMode === '3d' || workspaceMode === 'list')
    && !visitEnabled && !checkoutOpen && !soyHarvestActive && !christmasSessionOpen
    && !lunarCinematicUiActive && !interiorEntityId && !parkingInspectionOpen && !hydrologicalModeActive && !dashboardOpen && !saleResolution);
  const replay = canReplay && timeline?.owner === user?.id ? timeline?.session : null;
  useLayoutEffect(() => { if (suspended) replay?.pause(); }, [suspended, replay]);
  const show3D = workspaceMode === '3d' || Boolean(replay);
  const closeReplay = useCallback(() => {
    setTimeline(null);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[data-timeline-start]')?.focus());
  }, []);
  useEffect(() => { if (timeline && !replay) setTimeline(null); }, [timeline, replay]);
  const selectedEntity = scopedData.entities.find((entity) => entity.id === selectedEntityId) ?? null;
  const inspectingGastronomy = saleResolution?.groups.some((group) => group.kind === 'gastronomy'
    && group.spaces.some((space) => space.entityId === selectedEntityId || space.entityId === selectedEntity?.parentEntityId));
  const selectedLot = scopedData.lots.find((lot) => lot.entityId === selectedEntityId);
  useMapSelection(!suspended && !isPreview && !visitEnabled && activeScopeKey === mapScopeKey ? selectedLot?.id : undefined);
  const withoutFocus = useCommercialMapStore((state) => state.selectionWithoutFocusId === state.selectedEntityId);
  const selectedKind = selectedEntity ? resolveStrategicLandmarkKind(selectedEntity) : null;
  const parkOwnsLight = selectedKind === 'amusement-park' && !salesModeActive && !withoutFocus;
  const selectedGeometryEntity = selectedEntity?.classification === 'FOOD_POINT' ? null : selectedEntity;
  const visitEntityId = selectedLot && selectedEntity && selectedEntity.classification !== 'INTERNAL_STAND'
    ? (selectedEntity.classification === 'FOOD_POINT' ? selectedEntity.parentEntityId ?? undefined : selectedEntity.id)
    : undefined;
  const christmasEligible = Boolean(data) && areaScope === 'park' && !isCommissionScope
    && !activeSegmentId && !interiorEntityId
    && (workspaceMode === '3d' || (!webglAvailable && workspaceMode === 'list'));
  const christmasBlocked = visitEnabled || soyHarvestActive || lunarCinematicUiActive || hydrologicalModeActive
    || parkingInspectionOpen || salesModeActive || checkoutOpen || dashboardOpen || Boolean(saleResolution)
    || (webglAvailable && rendererStatusForChristmas !== 'failed' && (
      rendererStatusForChristmas === 'loading' || cameraNavigating || (sunriseInDaylight && selectedKind !== 'amusement-park')
    ));
  const startChristmas = () => {
    const map = useCommercialMapStore.getState();
    const sales = useSalesStore.getState();
    if (!christmasEligible || christmasBlocked || map.interiorEntityId || map.activeSegmentId
      || (map.workspaceMode !== '3d' && (webglAvailable || map.workspaceMode !== 'list'))
      || map.lunarLaunchPhase !== 'idle' || map.lunarLaunchReturning || isSoyHarvestCameraOwned()
      || useVisitStore.getState().enabled || sales.salesModeActive || sales.checkoutOpen) return false;
    const boot = getCommercialMapBootSnapshot();
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (webglAvailable && !boot.failed && (!boot.commercialMapReady || map.cameraNavigating)) return false;
    return useChristmasSession.getState().start(!webglAvailable || reducedMotion || boot.failed);
  };

  useLayoutEffect(() => {
    if (suspended) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      const session = useChristmasSession.getState();
      if (event.key !== 'Escape' || event.isComposing || session.phase === 'idle') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      session.close(session.id);
    };
    window.addEventListener('keydown', closeOnEscape, true);
    let frame = 0;
    const unsubscribe = useChristmasSession.subscribe((session, previous) => {
      if (session.phase !== 'idle' || previous.phase === 'idle') return;
      frame = window.requestAnimationFrame(() => {
        if (useChristmasSession.getState().phase !== 'idle') return;
        const shell = dashboardViewportRef.current?.closest<HTMLElement>('.commercial-map-shell');
        const selectors = ['[data-commercial-map-control="christmas"]', '[data-commercial-map-dock-toggle]'];
        const control = selectors
          .map((selector) => shell?.querySelector<HTMLElement>(selector))
          .find((candidate) => candidate?.getClientRects().length
            && getComputedStyle(candidate).visibility !== 'hidden' && !candidate.closest('[inert]'));
        (control ?? document.getElementById('commercial-map-main'))?.focus({ preventScroll: true });
      });
    });
    return () => {
      unsubscribe();
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', closeOnEscape, true);
      const session = useChristmasSession.getState();
      session.close(session.id);
    };
  }, [suspended]);

  useLayoutEffect(() => {
    if (!christmasSessionOpen) return;
    const session = useChristmasSession.getState();
    if (!christmasEligible || dashboardOpen || visitEnabled || soyHarvestActive || lunarCinematicUiActive
      || hydrologicalModeActive || parkingInspectionOpen || checkoutOpen || salesModeActive || saleResolution) {
      session.close(session.id);
    } else if (!webglAvailable) {
      session.greet(session.id);
    }
  }, [christmasEligible, christmasSessionOpen, checkoutOpen, dashboardOpen, hydrologicalModeActive,
    lunarCinematicUiActive, parkingInspectionOpen, saleResolution, salesModeActive, soyHarvestActive, visitEnabled, webglAvailable]);

  const interiorEntity = data?.entities.find((entity) => entity.id === interiorEntityId) ?? null;
  const interiorKind = interiorEntity ? resolveStrategicLandmarkKind(interiorEntity) : null;
  const interiorPavilionPlan = interiorKind === 'commercial-pavilion' && interiorEntity
    ? resolveCommercialPavilionModulePlan(interiorEntity)
    : null;
  useEffect(() => {
    if (!data || !interiorEntityId) return;
    if (!interiorEntity) {
      exitInterior();
      return;
    }
    if (selectedModuleId && interiorPavilionPlan &&
        !buildPavilionModuleCommercialIndex(interiorEntity, data.entities, data.lots).has(selectedModuleId)) {
      useCommercialMapStore.getState().clearLotInspection();
    }
  }, [data, exitInterior, interiorEntityId, interiorEntity, interiorPavilionPlan, selectedModuleId]);
  const selectedModuleSaleActive = useMemo(() => {
    if (!interiorEntity || !selectedModuleId || !data) return false;
    const record = buildPavilionModuleCommercialIndex(interiorEntity, data.entities, data.lots).get(selectedModuleId);
    return record?.lot.status === 'SALE_OPEN' || record?.lot.status === 'SOLD';
  }, [interiorEntity, selectedModuleId, data]);

  const handleSegmentClear = () => {
    if (isCommissionScope) return;
    clearSegmentFocus();
  };

  const handleSegmentSelect = (segmentId: CommercialMapSegmentId) => {
    if (isCommissionScope) return;
    if (segmentId === useCommercialMapStore.getState().activeSegmentId) handleSegmentClear();
    else requestSegmentFocus(segmentId);
  };

  // Preserve old links without keeping a second competing navigation state.
  useEffect(() => {
    if (suspended || isCommissionScope || !searchParams.has('area')) return;
    const legacyScope = areaScopeFromSearchParams(searchParams);
    if (legacyScope !== 'park') requestSegmentFocus(legacyScope);
    const next = new URLSearchParams(searchParams);
    next.delete('area');
    setSearchParams(next, { replace: true });
  }, [suspended, isCommissionScope, requestSegmentFocus, searchParams, setSearchParams]);

  useEffect(() => {
    if (data && selectedEntityId && !scopedData.entityIds.has(selectedEntityId)) setSelectedEntityId(null);
  }, [data, scopedData.entityIds, selectedEntityId, setSelectedEntityId]);

  useEffect(() => {
    if (!technicalValidationAllowed) setTechnicalValidationVisible(false);
  }, [setTechnicalValidationVisible, technicalValidationAllowed]);

  useEffect(() => {
    if (suspended) return;
    const shortcut = (event: KeyboardEvent) => {
      if (replay) {
        if (event.key === 'Escape') { event.preventDefault(); closeReplay(); }
        return;
      }
      if (useChristmasSession.getState().phase !== 'idle') return;
      const visit = useVisitStore.getState();
      if (visit.enabled) {
        if (visit.activeInterior && canHandleCommercialMapEscape(event)) {
          event.preventDefault();
          visit.leaveInterior();
        }
        // Desktop visit input owns Escape outside an explicitly opened interior.
        // Hidden map search and panels must never steal keyboard focus here.
        return;
      }
      if (dashboardOpen) {
        if (canHandleCommercialDashboardEscape(event, dashboardOverlayRef.current)) {
          event.preventDefault();
          closeDashboard();
        }
        return;
      }
      if (
        !lunarCinematicUiActive
        && !event.defaultPrevented && !event.isComposing && !event.repeat
        && (event.metaKey || event.ctrlKey) && event.shiftKey && !event.altKey
        && event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        const searchTarget = Array.from(
          document.querySelectorAll<HTMLInputElement>('[data-commercial-map-search]'),
        ).find((candidate) => candidate.offsetParent !== null);
        if (searchTarget) searchTarget.focus();
        else document.querySelector<HTMLButtonElement>(
          '[data-commercial-map-shell-search-trigger], [data-commercial-map-commission-search-trigger]',
        )?.click();
      }
      if (canHandleCommercialMapEscape(event)) {
        if (lunarLaunchActive) {
          event.preventDefault();
          event.stopPropagation();
          requestLunarLaunchSkip();
        } else if (interiorEntityId) exitInterior();
        else if (parkingInspectionOpen) closeParkingInspection();
        else setActivePanel(null);
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [
    activePanel,
    replay,
    closeReplay,
    dashboardOpen,
    closeParkingInspection,
    closeDashboard,
    exitInterior,
    interiorEntityId,
    parkingInspectionOpen,
    lunarLaunchActive,
    lunarCinematicUiActive,
    requestLunarLaunchSkip,
    setActivePanel,
    suspended,
    workspaceMode,
  ]);

  useEffect(() => {
    if (interiorEntityId) {
      lastInteriorEntityId.current = interiorEntityId;
      const frame = window.requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(
        visitEnabled ? '[data-visit-leave-interior]' : '[data-map-interior-back]',
      )?.focus());
      return () => window.cancelAnimationFrame(frame);
    }
    if (!lastInteriorEntityId.current) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const interiorTriggerId = lastInteriorEntityId.current;
      const trigger = Array.from(
        document.querySelectorAll<HTMLElement>('[data-commercial-map-interior-trigger]'),
      ).find((candidate) => (
        candidate.offsetParent !== null
        && candidate.dataset.commercialMapInteriorTrigger === interiorTriggerId
      ));
      trigger?.focus();
      lastInteriorEntityId.current = null;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [interiorEntityId, visitEnabled]);

  useEffect(() => {
    if (workspaceMode === 'edit' && !selectedGeometryEntity) setWorkspaceMode('3d');
  }, [selectedGeometryEntity, setWorkspaceMode, workspaceMode]);

  const projectStats = useMemo(() => {
    if (!data) return null;
    const verified = data.entities.filter((entity) => entity.verificationStatus === 'VERIFIED').length;
    return { verified, review: data.entities.length - verified };
  }, [data]);
  const publishReady = data?.calibration?.status === 'VALIDATED' && projectStats?.review === 0;
  const hasManagementActions = permissions.isMapAdmin
    || permissions.canManageLots
    || permissions.canEditGeometry
    || permissions.canViewMapAnalytics;
  // Enquanto a política de tentativas trabalha, a consulta segue pendente: mostra
  // "Reconectando…" sem a tela terminal. A falha só aparece ao fim das tentativas.
  if (!isPreview && mapQuery.isLoading) return <MapPageSkeleton recovering={mapQuery.failureCount > 0} />;
  if (!data) {
    const commissionFailure = isCommissionScope
      ? /MAP_PERMISSION_DENIED|42501|403/i.test(String(mapQuery.error ?? ''))
        ? 'Seu acesso a este segmento não pôde ser confirmado.'
        : /57014|timeout|failed to fetch|network/i.test(String(mapQuery.error ?? ''))
          ? 'A conexão demorou a responder. Tente novamente.'
          : 'Não foi possível carregar os dados deste segmento. Tente novamente.'
      : null;
    const failureText = (() => {
      const failure = mapQuery.error as { code?: string; message?: string } | null;
      return `${failure?.code ?? ''} ${failure?.message ?? String(failure ?? '')}`;
    })();
    if (mapQuery.error) console.error('[commercial-map] load failed', failureText);
    const fullFailure = /MAP_PERMISSION_DENIED|42501|403|PGRST301/i.test(failureText)
      ? 'Seu acesso ao mapa não pôde ser confirmado. Se você recebeu acesso há pouco, saia e entre novamente.'
      : /57014|timeout|canceling statement/i.test(failureText)
        ? 'O servidor demorou para responder. Tente novamente em instantes.'
        : /failed to fetch|network|load failed/i.test(failureText)
          ? 'Sem conexão com o servidor. Verifique a internet e tente novamente.'
          : 'Não foi possível carregar os dados do mapa. Tente novamente.';
    return (
      <section className="commercial-map-shell" aria-label="Falha ao carregar o mapa comercial">
        <div className="commercial-map-page-error" role="alert">
          <AlertTriangle />
          <span>
            <strong>{isCommissionScope ? 'Segmento comercial indisponível' : 'Não foi possível sincronizar o mapa'}</strong>
            {isCommissionScope ? commissionFailure : fullFailure}
            <small className="block opacity-70">Ref. {failureReference(mapQuery.error)} · {mapQuery.failureCount} {mapQuery.failureCount === 1 ? 'tentativa' : 'tentativas'}</small>
          </span>
          <Button onClick={() => mapQuery.refetch()} disabled={mapQuery.isFetching}><RefreshCw className={mapQuery.isFetching ? 'animate-spin' : ''} />Tentar novamente</Button>
          {!isCommissionScope && <Button asChild variant="outline"><a href="/">Voltar</a></Button>}
        </div>
      </section>
    );
  }

  const managementActions = hasManagementActions ? (
    <>
          {!suspended && permissions.canViewMapAnalytics && <PublicInterestDialog />}
              {permissions.canEditGeometry && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setWorkspaceMode(workspaceMode === 'edit' ? '3d' : 'edit')}
                  disabled={!selectedGeometryEntity}
                >
                  <MousePointer2 />
                  {workspaceMode === 'edit' ? 'Sair da edição' : 'Editar geometria'}
                </Button>
              )}
          {data.source === 'database'
            && permissions.isMapAdmin
            && data.project.referenceRevision !== OFFICIAL_REFERENCE_REVISION
            && (
              <AlertDialog key={String(suspended)}>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm"><DatabaseZap />Persistir Exporural</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <div className="commercial-map-dialog-icon"><DatabaseZap /></div>
                    <AlertDialogTitle>Aplicar a revisão Exporural 2026.4?</AlertDialogTitle>
                    <AlertDialogDescription>
                      A operação é limitada às Quadras R/S, suas sete ruas e seis apoios confirmados. Antes de escrever, o banco valida áreas, sobreposições e estruturas protegidas, cria um snapshot e preserva status, preços, reservas, vendas e contratos.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      disabled={exporuralSync.isPending}
                      onClick={() => exporuralSync.mutate()}
                    >
                      Validar e versionar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          {permissions.isMapAdmin && (
            <Button variant="outline" size="sm" onClick={() => setActivePanel('calibration')}><Ruler />Calibrar</Button>
          )}
          {data.source === 'database' && permissions.canManageLots && (
            <Button size="sm" onClick={() => setWorkspaceMode('create')}><MapPinPlus />Cadastrar lote</Button>
          )}
          {data.source === 'database' && permissions.isMapAdmin && !data.project.isPublished && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button size="sm" variant="outline"><Send />Publicar versão</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <div className="commercial-map-dialog-icon"><Send /></div>
                  <AlertDialogTitle>Publicar o mapa para a equipe?</AlertDialogTitle>
                  <AlertDialogDescription>
                    A publicação exige a calibração mais recente validada e todas as entidades ativas verificadas. O banco repete esses gates dentro da transação.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="commercial-map-publish-gates">
                  <span className={data.calibration?.status === 'VALIDATED' ? 'is-ready' : ''}><Ruler />Calibração {data.calibration?.status === 'VALIDATED' ? 'validada' : 'pendente'}</span>
                  <span className={projectStats?.review === 0 ? 'is-ready' : ''}><BadgeCheck />{projectStats?.review ?? 0} entidades pendentes</span>
                </div>
                <Textarea value={publishReason} onChange={(event) => setPublishReason(event.target.value)} rows={3} aria-label="Motivo da publicação" />
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction disabled={!publishReady || !publishReason.trim() || publish.isPending} onClick={() => publish.mutate({ projectId: data.project.id, reason: publishReason.trim() })}>Publicar nova versão</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          {data.source === 'official-reference' && permissions.isMapAdmin && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm"><DatabaseZap />Implantar base 2026</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <div className="commercial-map-dialog-icon"><DatabaseZap /></div>
                  <AlertDialogTitle>Sincronizar a cartografia oficial 2026?</AlertDialogTitle>
                  <AlertDialogDescription>
                      A referência contempla 21 quadras, 262 lotes externos e 1.201 módulos ativos nos Pavilhões 1, 3, 5, 7, 8, 12, 13 e 14, além de vias e infraestrutura, sem copiar compradores. Novos módulos entram bloqueados; os 57 boxes oficiais já liberados do Pavilhão 7 e os registros comerciais e geometrias validados são preservados.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => bootstrap.mutate()}>Sincronizar como rascunho</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
              </AlertDialog>
            )}
    </>
  ) : null;

  const startSaleOverview = (resolution: SaleInspectionResolution) => {
    const store = useCommercialMapStore.getState();
    if (resolution.mode === 'single-pavilion') {
      const pavilionId = resolution.groups[0].pavilionEntityId!;
      if (store.interiorEntityId && store.interiorEntityId !== pavilionId) store.switchInterior(pavilionId);
      else if (!store.interiorEntityId) store.enterInterior(pavilionId);
      useSaleInspectionStore.getState().frame(resolution.groups[0].spaces.map(space => space.entityId));
      return;
    }
    if (store.interiorEntityId) {
      store.exitInterior();
      // O voo de retorno é substituído pelo enquadramento da venda no frame seguinte.
      window.setTimeout(() => useSaleInspectionStore.getState().frame(resolution.overviewEntityIds), 60);
      return;
    }
    if (store.selectedEntityId) store.setSelectedEntityId(null);
    useSaleInspectionStore.getState().frame(resolution.overviewEntityIds);
  };

  const openRecoveredOrder = (orderId: string, tab?: 'contracts') => {
    const workspace = useSalesOrdersUiStore.getState();
    workspace.ensureProjectScope(data.project.id);
    workspace.setSelectedRecordIdentity({ recordId: orderId, orderId, saleId: null });
    workspace.setExpanded(orderId);
    workspace.setArea('sales');
    if (tab) workspace.setDetailTab(tab);
    setRecoveredSalesOpen(true);
    setDashboardOpen(true);
  };

  const handleDashboardViewSale = (record: SaleOrderSummary, lotIds: string[]) => {
    const resolution = resolveSaleInspection(lotIds, data.lots, data.entities);
    useSaleInspectionStore.getState().start({
      recordId: record.recordId, reference: record.reference, displayName: record.buyerTradeName?.trim() || record.displayName, lotIds: resolution.allLotIds,
    });
    setSaleResolution(resolution);
    if (dashboardOpen) closeDashboard();
    if (activeSegmentId) clearSegmentFocus();
    if (useCommercialMapStore.getState().workspaceMode !== '3d') setWorkspaceMode('3d');
    window.requestAnimationFrame(() => startSaleOverview(resolution));
  };

  const handleSaleSpace = (group: SaleInspectionGroup, space: SaleInspectionSpace) => {
    const store = useCommercialMapStore.getState();
    if (group.kind === 'pavilion' && group.pavilionEntityId) {
      if (store.interiorEntityId !== group.pavilionEntityId) {
        if (store.interiorEntityId) store.switchInterior(group.pavilionEntityId); else store.enterInterior(group.pavilionEntityId);
      }
      if (space.moduleId) store.setSelectedModuleId(space.moduleId);
      useSaleInspectionStore.getState().frame([space.entityId]);
      return;
    }
    if (store.interiorEntityId) store.exitInterior();
    useSaleInspectionStore.getState().focusFoodPoint(group.kind === 'gastronomy' ? space.lotId : null);
    store.selectEntityFromExplorer(space.entityId);
  };

  const handleSaleEnterGroup = (group: SaleInspectionGroup) => {
    const store = useCommercialMapStore.getState();
    if (group.pavilionEntityId) {
      if (store.interiorEntityId !== group.pavilionEntityId) {
        if (store.interiorEntityId) store.switchInterior(group.pavilionEntityId); else store.enterInterior(group.pavilionEntityId);
      }
      useSaleInspectionStore.getState().frame(group.spaces.map(space => space.entityId));
    } else if (saleResolution) {
      startSaleOverview({ ...saleResolution, mode: 'external', overviewEntityIds: group.spaces.map(space => space.entityId) });
    }
  };

  const closeSaleInspection = () => { useSaleInspectionStore.getState().clear(); setSaleResolution(null); };
  const backToDashboardFromSale = () => { closeSaleInspection(); setDashboardOpen(true); };

  const handleDashboardViewLot = (entityId: string) => {
    const entity = data.entities.find((candidate) => candidate.id === entityId);
    if (!entity) return;
    if (dashboardOpen) closeDashboard();
    if (activeSegmentId && !isCommissionScope) clearSegmentFocus();
    const moduleTarget = resolveCommercialPavilionModuleNavigationTarget(entity);
    if (moduleTarget) {
      useCommercialMapStore.getState().enterInterior(moduleTarget.pavilionEntityId);
      useCommercialMapStore.getState().setSelectedModuleId(moduleTarget.moduleId);
      return;
    }
    useCommercialMapStore.getState().selectEntityFromExplorer(entityId);
  };

  const foodChildren = new Set(president && selectedEntity && !selectedLot
    ? scopedData.entities.filter(entity => entity.parentEntityId === selectedEntity.id && entity.classification === 'FOOD_POINT').map(entity => entity.id) : []);
  const selectedModule = president && interiorEntity && selectedModuleId
    ? buildPavilionModuleCommercialIndex(interiorEntity, data.entities, data.lots).get(selectedModuleId) : null;
  const presidentDetails = president && selectedEntity ? <PresidentMapDetails owner={president} entity={selectedEntity} lot={selectedLot}
    revision={data.revision} locate={handleDashboardViewLot} childrenLots={foodChildren.size ? scopedData.lots.filter(lot => foodChildren.has(lot.entityId)) : undefined} /> : null;
  return (
    <UltraSession.Provider value={ultra}>
    <OrderDocumentsContext.Provider value={recoveredSalesAvailable && permissions.canManageContracts && !dashboardOpen
      ? orderId => openRecoveredOrder(orderId, 'contracts') : null}>
    <MapLotDeepLink lotId={!suspended && activeScopeKey === mapScopeKey && (!isCommissionScope || activeSegmentId === lockedSegmentId) ? searchParams.get('lote') : null} lots={scopedData.lots} onOpen={handleDashboardViewLot}
      onConsume={() => { const next = new URLSearchParams(searchParams); next.delete('lote'); setSearchParams(next, { replace: true }); }} />
    <section
      className={`commercial-map-shell ${replay ? 'is-timeline' : ''} ${dashboardOpen ? 'is-dashboard-open' : ''} ${visitEnabled ? 'is-visit-mode' : ''} ${isCommissionScope ? 'is-commission-scope' : ''} ${isExporural ? 'is-exporural' : ''} ${areaScope === COMMERCIAL_MAP_SEGMENT_IDS.industry ? 'is-industry' : ''} ${hydrologicalModeActive ? 'is-hydrological-mode' : ''} ${parkingInspectionOpen ? 'is-parking-inspection' : ''} ${interiorEntityId ? 'is-interior' : ''} ${interiorKind === 'commercial-pavilion' ? 'is-commercial-pavilion-interior' : ''} ${interiorKind === 'livestock-pavilion' ? 'is-livestock-interior' : ''} ${interiorKind === 'mirante-pavilion' ? 'is-mirante-interior' : ''} ${selectedEntity ? 'has-selection' : ''} ${selectedKind === 'commercial-pavilion' || selectedKind === 'livestock-pavilion' || selectedKind === 'mirante-pavilion' ? 'has-architectural-selection' : ''} ${lunarCinematicUiActive ? 'is-lunar-launch-active' : ''} ${lunarLaunchReturnAvailable ? 'has-lunar-launch-return' : ''}`}
      aria-label="Plataforma de gestão do mapa comercial"
      data-christmas-playing={christmasPlaying || undefined}
    >
      {!replay && <CommercialMapHeaderTools
        weatherOwner={user && permissions.canView && !isCommissionScope && data.project.id === TIMELINE_PROJECT && !(selectedEntity && (activePanel === 'details' || activePanel === 'details-layers')) && !saleResolution ? user.id : undefined}
        onStartTimeline={canReplay && rendererStatusForChristmas === 'ready' ? () => setTimeline({
          owner: user!.id, session: createReplaySession(timelineViewReader.current?.() ?? undefined),
        }) : undefined}
        publicLinksAvailable={permissions.canViewMapAnalytics}
        managementActions={managementActions}
        dashboardOpen={dashboardOpen}
        dashboardAvailable={dashboardAvailable || Boolean(presidentDashboard)}
        onOpenDashboard={() => {
          if (!presidentDashboard) { setDashboardOpen(true); return; }
          setSearchParams(current => { const next = new URLSearchParams(current); next.set('painel', 'dashboard'); return next; });
        }}
        salesAvailable={webglAvailable && data.source === 'database' && permissions.canManageSales}
        visitAvailable={(areaScope === 'park' || isCommissionScope) && webglAvailable && !interiorEntity && !lunarCinematicUiActive && !soyHarvestActive && !christmasSessionOpen}
        visitEntityId={visitEntityId}
      />}

      <div className="commercial-map-body">
        <div ref={dashboardDockRef} aria-hidden={dashboardOpen || undefined}
          style={{ display: replay || soyHarvestActive || (visitEnabled && !interiorEntity) ? 'none' : 'contents', pointerEvents: dashboardOpen ? 'none' : undefined }}
          data-visit-preserved-dock>
        <CommercialMapDock
          entities={scopedData.entities}
          lots={scopedData.lots}
          activeSegmentId={activeSegmentId}
          onSegmentSelect={handleSegmentSelect}
          onSegmentClear={handleSegmentClear}
          scopeTitle={scopedSegment?.name ?? (president && getCommercialMapSegment(president.scope.slug)?.name)}
          isCommissionScope={isCommissionScope}
          interiorEntity={interiorEntity}
          matchingEntityIds={mapFilter.matchingEntityIds}
          filtersActive={mapFilter.hasActiveCriteria}
          christmasAction={christmasEligible ? { disabled: christmasBlocked || christmasSessionOpen, start: startChristmas } : undefined}
          moduleSaleActive={selectedModuleSaleActive}
          moduleCard={president ? (selectedModule ? <PresidentMapDetails embedded owner={president} entity={selectedModule.entity}
            lot={selectedModule.lot} locate={handleDashboardViewLot} revision={data.revision} /> : null) : interiorPavilionPlan && interiorEntity ? <PavilionModuleCard
            embedded
            plan={interiorPavilionPlan}
            pavilion={interiorEntity}
            entities={data.entities}
            lots={data.lots}
            permissions={permissions}
            source={data.source}
            onSynchronize={() => bootstrap.mutate()}
            synchronizing={bootstrap.isPending}
          /> : null}
        />
        </div>

        <div ref={dashboardViewportRef} id="commercial-map-viewport" aria-hidden={dashboardOpen || undefined}
          className={`commercial-map-viewport${webglAvailable ? '' : ' is-webgl-fallback'}`}
          style={dashboardOpen ? { pointerEvents: 'none' } : undefined}>

        {!replay && recoveredSalesAvailable && user && data.source === 'database' && <SaleAttemptsRecovery
          key={`${data.project.id}:${user.id}`} owner={{ projectId: data.project.id, operatorId: user.id }}
          onOpenOrder={openRecoveredOrder} labelOf={(id) => data.lots.find((lot) => lot.id === id)?.publicIdentifier ?? id} />}
        {webglAvailable && workspaceMode === '3d' && permissions.canManageSales
          && (!visitEnabled || workspaceBeforeVisit.current === '3d') && (
          <div style={{ display: replay || visitEnabled || soyHarvestActive ? 'none' : 'contents' }} data-visit-preserved-sales>
          <SalesModeLayer suspended={suspended && currentLocation.pathname !== location.pathname} onLocate={handleDashboardViewLot} key={`${data.project?.id}:${user?.id}`} canManageContracts={permissions.canManageContracts} projectId={data.project?.id ?? null} operatorId={user?.id} lots={data.lots} entities={data.entities}
            onOpenOrder={openRecoveredOrder} />
          </div>
        )}

        {webglAvailable && (
          <>
            <div
              className={`commercial-map-stage ${show3D ? '' : 'is-inactive'}`}
              aria-hidden={!show3D}
              data-canvas-lifecycle="persistent"
            >
              <Suspense fallback={<CommercialMapBootLoader force active={show3D && !suspended} onOpenList={() => setWorkspaceMode('list')} />}>
              <Profiler id="CommercialMapCanvas" onRender={recordCommercialMapProfiler}>
                <CommercialMapCanvas
                  replay={replay}
                  timelineViewReader={timelineViewReader}
                  initialPublicView={historyPose}
                  active={show3D && !suspended}
                  presentationVisible={show3D && !dashboardOpen && !suspended}
                  entities={commissionSceneEntities ?? scopedData.entities}
                  parkingOwnerEntities={commissionSceneEntities ?? data.entities}
                  siteEnvironmentEntities={commissionSceneEntities ?? data.entities}
                  interactiveEntityIds={commissionInteractiveEntityIds}
                  enterablePavilionIds={enterablePavilionIds}
                  publicFocusEntityIds={president ? commissionInteractiveEntityIds : undefined}
                  lots={scopedData.lots}
                  calibration={data.calibration}
                  matchingEntityIds={scenePresentation.matchingEntityIds}
                  filtersActive={scenePresentation.filtersActive}
                  sceneSegmentId={scenePresentation.activeSegmentId}
                  sceneInteriorEntityId={scenePresentation.interiorEntityId}
                  isolatedArea={areaScope === 'park' || commissionSceneEntities ? null : areaScope}
                  segmentOverride={isCommissionScope ? scopedSegment : null}
                  technicalValidationAllowed={technicalValidationAllowed}
                  christmasEnabled={christmasEligible && !dashboardOpen}
                />
              </Profiler>
              <CommercialMapRendererStatus active={show3D && !suspended} onOpenList={() => setWorkspaceMode('list')} />
              </Suspense>
              <VisitOverlay headquartersInterior={interiorKind === 'fenasoja-headquarters'} />
              {soyHarvestAvailable && <SoyHarvestOverlay />}
              <MapSourceCredit />
              <div
                className="commercial-map-lunar-launch-hud"
                data-phase={lunarLaunchPhase}
                aria-label={`Lançamento do Foguete Lunar: ${lunarLaunchPhaseLabel(lunarLaunchPhase)}`}
                hidden={!lunarLaunchActive}
              >
                  <div className="commercial-map-lunar-launch-status" role="status" aria-live="polite">
                    <span className="commercial-map-lunar-launch-mark" aria-hidden="true"><Rocket /></span>
                    <span>
                      <small>Foguete Lunar · experiência histórica</small>
                      <strong>{lunarLaunchPhaseLabel(lunarLaunchPhase)}</strong>
                    </span>
                  </div>
                  <div className="commercial-map-lunar-launch-progress" aria-hidden="true">
                    <i />
                  </div>
                  <button
                    type="button"
                    className="commercial-map-lunar-launch-skip"
                    onClick={requestLunarLaunchSkip}
                    aria-label="Pular animação e restaurar a vista anterior"
                    data-lunar-launch-skip
                  >
                    <SkipForward aria-hidden="true" />
                    <span>Pular animação</span>
                    <kbd>Esc</kbd>
                  </button>
              </div>
              {lunarLaunchReturning && (
                <div className="commercial-map-lunar-return-status" role="status" aria-live="polite">
                  Restaurando a vista anterior…
                </div>
              )}
              {lunarLaunchReturnAvailable && !lunarCinematicUiActive && !visitEnabled && !christmasPlaying && (
                <button
                  type="button"
                  className="commercial-map-lunar-return"
                  onClick={requestLunarLaunchReturn}
                  data-lunar-launch-return
                >
                  <ArrowLeft aria-hidden="true" />
                  Voltar à vista anterior
                </button>
              )}
              {(soyHarvestActive || christmasPlaying || lunarCinematicUiActive) && (
                <span className="sr-only" role="status">Relógio de luz indisponível durante a apresentação.</span>
              )}
              {!interiorEntity && (
                <div style={{ display: visitEnabled || soyHarvestActive || christmasPlaying ? 'none' : 'contents' }} data-visit-preserved-controls>
                  {!lunarCinematicUiActive && <CommercialMapTopBar
                    parkOwnsLight={parkOwnsLight}
                    soyHarvestAvailable={soyHarvestAvailable}
                    areaScope={areaScope}
                    permissions={permissions}
                    hasSelection={Boolean(selectedEntity)}
                    isCommissionScope={isCommissionScope}
                  />}

                  {!lunarCinematicUiActive && <MapToolbar
                    parkOwnsLight={parkOwnsLight}
                    soyHarvestAvailable={soyHarvestAvailable}
                    permissions={permissions}
                    hasSelection={Boolean(selectedEntity)}
                    areaScope={areaScope}
                    isCommissionScope={isCommissionScope}
                  />}
                  <div className="commercial-map-cinematic-legend">
                    {hydrologicalModeActive
                      ? <Suspense fallback={null}><HydrologicalNetworkLegend /></Suspense>
                      : null}
                  </div>
                  {parkingAvailable && !lunarCinematicUiActive && (
                    <ParkingInspector blocks={REAR_PARKING_BLOCKS} />
                  )}
                </div>
              )}

              {!visitEnabled && !interiorEntityId && scopedData.lots.length === 0 && (
                <div className="commercial-map-onboarding-note">
                  <Sparkles />
                  <span><strong>Parque digitalizado, cadastro comercial protegido</strong>A base não contém lotes fictícios. Trace e valide cada unidade antes de ativar preços e vendas.</span>
                </div>
              )}
            </div>

            {!replay && !visitEnabled && workspaceMode === '3d' && !interiorEntityId && (activePanel === 'layers' || activePanel === 'details-layers') && (
              <MapFeatureBoundary id="layers">
              <LayersPanel
                layers={data.layers}
                entities={scopedData.entities}
                lots={scopedData.lots}
                permissions={permissions}
              />
              </MapFeatureBoundary>
            )}
            {!replay && !visitEnabled && workspaceMode === '3d' && !interiorEntityId && activePanel === 'results' && <MapFeatureBoundary id="results"><ResultsPanel explorer={mapFilter} verifying={Boolean(pendingSearch)} /></MapFeatureBoundary>}
            {!replay && workspaceMode === '3d' && !interiorEntityId
              && selectedEntity
              && (activePanel === 'details' || activePanel === 'details-layers' || lunarLaunchPreviousPanel === 'details')
              && (
                <div
                  className="commercial-map-details-panel-presence"
                  data-covered={activePanel === 'details-layers' || undefined}
                  hidden={visitEnabled || (activePanel !== 'details' && activePanel !== 'details-layers') || lunarCinematicUiActive || christmasPlaying}
                >
                  <MapPanelBoundary resetKey={selectedEntity.id}>
                    <Suspense fallback={<EntityDetailsPanelSkeleton />}>
                      {president ? presidentDetails : <EntityDetailsPanel onLocate={handleDashboardViewLot} entity={selectedEntity} lot={selectedLot} entities={scopedData.entities} lots={scopedData.lots} permissions={permissions} />}
                    </Suspense>
                  </MapPanelBoundary>
                </div>
              )}
            {!replay && !visitEnabled && workspaceMode === '3d' && !interiorEntityId && !president && activePanel === 'calibration' && <MapFeatureBoundary id="calibration"><CalibrationPanel project={data.project} calibration={data.calibration} /></MapFeatureBoundary>}
          </>
        )}

        {!isPreview && (mapQuery.isError || mapRevision.unconfirmed) && (
          <div className="commercial-map-sync-warning" role="status" data-sync-failure={syncFailureKind(mapQuery.error)}>
            <AlertTriangle />
            <span>
              <strong>{mapQuery.isError ? 'Atualização temporariamente indisponível' : 'Atualização não confirmada'}</strong>
              O último mapa válido permanece ativo.
              {mapQuery.dataUpdatedAt > 0 && ` Última atualização às ${new Date(mapQuery.dataUpdatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}`}
              {syncFailureKind(mapQuery.error) === 'timeout' ? ' · servidor demorou a responder.' : syncFailureKind(mapQuery.error) === 'network' ? ' · sem conexão.' : ''}
            </span>
            <Button size="sm" variant="outline" onClick={() => mapQuery.refetch({ cancelRefetch: false })} disabled={mapQuery.isFetching}>
              <RefreshCw className={mapQuery.isFetching ? 'animate-spin' : ''} />
              Tentar novamente
            </Button>
          </div>
        )}

        {!president && workspaceMode === 'create' && (
          <div className="commercial-map-workspace-layer">
            <MapFeatureBoundary id="create"><LotCreationWorkspace project={data.project} calibration={data.calibration} layers={data.layers} entities={scopedData.entities} /></MapFeatureBoundary>
          </div>
        )}
        {!president && workspaceMode === 'edit' && selectedGeometryEntity && (
          <div className="commercial-map-workspace-layer">
            <MapFeatureBoundary id={selectedGeometryEntity.id}><GeometryEditor entity={selectedGeometryEntity} calibration={data.calibration} /></MapFeatureBoundary>
          </div>
        )}
        {!replay && (workspaceMode === 'list' || (!webglAvailable && workspaceMode === '3d')) && (
          <div className="commercial-map-workspace-layer is-list-view">
            <MapFeatureBoundary id="list"><MapListView explorer={mapFilter} permissions={permissions}
              sceneAvailable={webglAvailable} canRetry3D={canRetryWebGL}
              onRequest3D={() => { if (webglAvailable || retryWebGL()) setWorkspaceMode('3d'); }}
              contextTitle={interiorEntity?.name ?? getCommercialMapSegment(activeSegmentId)?.name ?? 'Parque Fenasoja'} /></MapFeatureBoundary>
          </div>
        )}

        {!webglAvailable && selectedEntity && activePanel === 'details' && (
          <MapFeatureBoundary id={selectedEntity.id}>
            <Suspense fallback={<EntityDetailsPanelSkeleton />}>
            {president ? presidentDetails : <EntityDetailsPanel onLocate={handleDashboardViewLot} entity={selectedEntity} lot={selectedLot} entities={scopedData.entities}
              lots={scopedData.lots} permissions={permissions} sceneAvailable={false} />}
            </Suspense>
          </MapFeatureBoundary>
        )}

        {!webglAvailable && workspaceMode !== 'edit' && (
          <div className="commercial-map-webgl-note" role="status"><Box /><span><strong>Modo 2D acessível ativado</strong>
            O navegador não disponibilizou WebGL 2. Consulte registros e detalhes pela tabela. A seleção múltipla de Vendas e os interiores exigem o mapa 3D.
            {webglAttempts > 0 && ` Verificação ${webglAttempts}/3: WebGL 2 continua indisponível.`}
          </span></div>
        )}
        {replay && <TimelineControls session={replay} project={data.project.id} onClose={closeReplay}/>}
        <ChristmasOverlay viewportRef={dashboardViewportRef} />
        </div>
        {saleResolution && !dashboardOpen && !inspectingGastronomy && (
          <SaleInspectionPanel
            resolution={saleResolution}
            interiorEntityId={interiorEntityId}
            onOverview={() => startSaleOverview(saleResolution)}
            onEnterGroup={handleSaleEnterGroup}
            onSpace={handleSaleSpace}
            onBack={backToDashboardFromSale}
            onClose={closeSaleInspection}
          />
        )}
        {dashboardOpen && dashboardVisible && (
          <div
            ref={dashboardOverlayRef}
            id="commercial-dashboard-overlay"
            className="commercial-dashboard-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Dashboard Comercial"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key !== 'Tab' || event.defaultPrevented) return;
              const target = event.target instanceof Element ? event.target : document.activeElement;
              const nestedOwner = target?.closest('[role="dialog"], [role="alertdialog"], [data-commercial-map-escape-priority="true"]');
              if (nestedOwner && nestedOwner !== event.currentTarget) return;
              const focusable = getCommercialDashboardFocusableElements(event.currentTarget);
              const first = focusable[0];
              const last = focusable[focusable.length - 1];
              if (!first || !last) {
                event.preventDefault();
                return;
              }
              if (event.shiftKey && (document.activeElement === first || !event.currentTarget.contains(document.activeElement))) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && (document.activeElement === last || !event.currentTarget.contains(document.activeElement))) {
                event.preventDefault();
                first.focus();
              }
            }}
            style={{ position: 'fixed', inset: 0, zIndex: 60, overflow: 'auto', background: '#f5f7f3' }}
          >
            <MapPanelBoundary resetKey="dashboard" title="Dashboard indisponível">
              <Suspense fallback={<CommercialDashboardSkeleton />}>
                {presidentPanel && presidentDashboard
                  ? <PresidentWorkspace scope={presidentDashboard} userId={presidentScopes.userId!}
                    orgId={presidentScopes.orgId!} surface="dashboard" onClose={closeDashboard} onLocate={handleDashboardViewLot} />
                  : <CommercialDashboard
                  data={data}
                  dataUpdatedAt={mapQuery.dataUpdatedAt}
                  inventoryRevision={data.revision}
                  isFetching={mapQuery.isFetching}
                  onClose={closeDashboard}
                  onViewLot={handleDashboardViewLot}
                  projectId={data.source === 'database' ? data.project.id : undefined}
                  orgId={data.project.orgId}
                  canManageSales={permissions.canManageSales}
                  canManageContracts={permissions.canManageContracts}
                  salesOnly={!dashboardAvailable}
                  scrollContainer={getDashboardScrollContainer}
                  onViewSale={handleDashboardViewSale}
                  onOpenOrigins={
                    (dashboardAvailable || permissions.canManageSales || permissions.canManageContracts)
                      && data.source === 'database'
                      ? () => {
                          const returnTo = `${location.pathname}${location.search}`;
                          navigate(
                            `/mapa-comercial/origem-expositores?projectId=${encodeURIComponent(data.project.id)}&origem=dashboard`,
                            { state: { returnTo, projectId: data.project.id } },
                          );
                        }
                      : undefined
                  }
                />}
              </Suspense>
            </MapPanelBoundary>
          </div>
        )}
      </div>
    </section>
    </OrderDocumentsContext.Provider>
    </UltraSession.Provider>
  );
}
