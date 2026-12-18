import { Component, Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useParams } from '@/lib/app-router';
import { AlertTriangle, Crosshair, LayoutList, Map as MapIcon } from 'lucide-react';
import { useSalesStore } from '../sales/useSalesSelection';
import { PUBLIC_NAVIGATION_SAVE_EVENT, readPublicNavigation, savePublicNavigation, takePublicNavigation } from './publicNavigation';
import { useCommercialMapStore } from '../state/useCommercialMapStore';
import { useWebGLAvailability } from '../hooks/useWebGLAvailability';
import { preloadCommercialMapCanvas } from '../utils/preloadCanvas';
import { claimCommercialMapBootVisit, releaseCommercialMapBootVisit } from '../utils/performanceDiagnostics';
import { formatAreaSqmLabel } from '../utils/lotPricing2028';
import { buildPavilionModuleCommercialIndex } from '../utils/pavilionModuleCommercial';
import { PublicMapLegend } from './PublicMapLegend';
import { COMMERCIAL_MAP_RENDER_RETRY_EVENT } from '../utils/renderingHealth';
import { fetchSaleLogoUrls } from '../sales/saleLogo';
import { useQuery } from '@tanstack/react-query';
import { getPublicArea, hasPublicSoldCompanies } from './publicAreaRegistry';
import { applyPublicShareMetadata } from './publicShareMetadata';
import { findPavilionEntity, PublicMapAccessError } from './publicMapService';
import { usePublicCanvasLots, usePublicMapContext, usePublicMapInventory, usePublicMapTelemetry } from './usePublicMapArea';
import { buildPublicInteractionScope, canInspectLot } from './publicInteractionScope';
import { createPublicExternalScenePolicy } from './publicScenePolicy';
import type { MapEntity } from '../types';
import { usePublicScopeRevision } from './usePublicScopeRevision';
import { usePublicAutoRefresh } from './usePublicAutoRefresh';
import { usePublicMapRenderState } from './usePublicMapRenderState';
import { PublicLotDetails } from './PublicLotDetails';
import { PublicLotList } from './PublicLotList';
import type { PublicLot } from './publicMapTypes';
import { getPublicSoldCompanies } from './publicSoldCompanies';
import './public-map.css';

const loadPublicCanvas = () => preloadCommercialMapCanvas({ prepareHeadquarters: false });
const EMPTY_MATCHES: ReadonlySet<string> = new Set();
const EMPTY_COMPANIES = getPublicSoldCompanies([]);

class PublicCanvasBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onFailure: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch() { this.props.onFailure(); }
  override render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function InvalidLink() {
  return <main className="public-map-shell public-map-invalid"><div>
    <AlertTriangle aria-hidden="true" /><h1>Link indisponível</h1>
    <p>Este endereço de consulta não está mais ativo. Solicite um novo link à organização da Fenasoja.</p>
  </div></main>;
}

/** A genuine link change owns a fresh scope. Query revalidation never changes this key. */
export default function PublicAreaMapPage() {
  const { slug = '', token = '' } = useParams<{ slug: string; token: string }>();
  return <PublicAreaMap key={slug + ':' + token} slug={slug} token={token} />;
}

function PublicAreaMap({ slug, token }: { slug: string; token: string }) {
  const area = getPublicArea(slug);
  const usesParkContext = Boolean(area && area.kind !== 'PAVILION');
  const showCompanies = hasPublicSoldCompanies(slug);
  const inventory = usePublicMapInventory(area ? slug : '', token);
  // Independent, authorized RPCs start together; no exterior is mounted with temporary bounds.
  const context = usePublicMapContext(usesParkContext ? slug : '', token);
  const track = usePublicMapTelemetry(area ? slug : '', token);
  const { available: webglAvailable } = useWebGLAvailability();
  const scopeRevision = usePublicScopeRevision(inventory.data ? slug : '', token, inventory.data?.revision, inventory.data?.contextRevision);
  // Reading during render must be repeatable if React retries a suspended mount.
  const [restoredNavigation] = useState(readPublicNavigation);
  useEffect(() => { takePublicNavigation(); }, []);
  const [viewMode, setViewMode] = useState<'map' | 'list'>(restoredNavigation?.viewMode ?? 'map');
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
  const [companyFocus, setCompanyFocus] = useState<{ requestId: number; groupKey: string } | null>(null);
  const companyFocusSequence = useRef(0);
  const [lotGoneNotice, setLotGoneNotice] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [rendererAttempt, setRendererAttempt] = useState(0);
  const [renderRetry, setRenderRetry] = useState(0);
  const automaticImportRecoveryUsed = useRef(false);
  // A failed lazy import may be retried explicitly without remounts on refetch.
  const CommercialMapCanvas = useMemo(() => { void rendererAttempt; return lazy(loadPublicCanvas); }, [rendererAttempt]);
  const selectedEntityId = useCommercialMapStore(state => state.selectedEntityId);
  const selectedModuleId = useCommercialMapStore(state => state.selectedModuleId);
  const cameraNavigating = useCommercialMapStore(state => state.cameraNavigating);
  const setSelectedEntityId = useCommercialMapStore(state => state.setSelectedEntityId);
  const setSelectedModuleId = useCommercialMapStore(state => state.setSelectedModuleId);
  const clearLotInspection = useCommercialMapStore(state => state.clearLotInspection);
  const data = inventory.data;
  const invalidLink = inventory.error instanceof PublicMapAccessError || context.error instanceof PublicMapAccessError
    || scopeRevision.error instanceof PublicMapAccessError;
  const publicLotNumberInventory = area?.lotNumbers && data?.scope.slug === slug && data.scope.kind === area.kind && !invalidLink
    ? data : undefined;
  useEffect(() => {
    if (inventory.isPending && !invalidLink && area && token) return;
    const authorized = Boolean(area && data?.scope.slug === slug && !invalidLink && !inventory.error && !context.error);
    applyPublicShareMetadata(slug, token, authorized);
  }, [slug, token, area, data, invalidLink, inventory.isPending, inventory.error, context.error]);
  const lots = useMemo(() => data?.lots ?? [], [data?.lots]);
  const companiesCurrent = showCompanies && !inventory.isError && !scopeRevision.error && !invalidLink
    && (!scopeRevision.revision || scopeRevision.revision === data?.revision);
  const companies = useMemo(() => companiesCurrent ? getPublicSoldCompanies(lots) : EMPTY_COMPANIES, [companiesCurrent, lots]);
  const canvasGroups = useMemo(() => showCompanies
    ? companies.groups.map(({ key, entityIds }) => ({ key, entityIds }))
    : undefined, [showCompanies, companies]);
  const canvasLots = usePublicCanvasLots(lots);
  const lotsByEntity = useMemo(() => new Map(lots.map(lot => [lot.entityId, lot])), [lots]);
  const pavilionEntity = useMemo(() => data ? findPavilionEntity(data.entities, data.scope.pavilionIdentifier) : null, [data]);
  const inventoryEntities = data?.entities;
  const contextEntities = context.data?.entities;
  const sceneEntities = useMemo<MapEntity[]>(() => {
    if (!inventoryEntities) return [];
    if (!usesParkContext || !contextEntities) return inventoryEntities;
    const merged = new Map(contextEntities.map(entity => [entity.id, entity]));
    inventoryEntities.forEach(entity => merged.set(entity.id, entity));
    return [...merged.values()];
  }, [contextEntities, inventoryEntities, usesParkContext]);
  const interactionScope = useMemo(() => buildPublicInteractionScope(lots), [lots]);
  // Price/status revisions do not replace render policy, material variants or camera bounds.
  const policyRef = useRef<{ key: string; value: ReturnType<typeof createPublicExternalScenePolicy> }>(undefined);
  const policyKey = data ? JSON.stringify([data.scope.kind, data.entities.map(e => [e.id, e.geometry, e.classification, e.parentEntityId]), lots.map(lot => [lot.id, lot.entityId])]) : '';
  if (data && policyRef.current?.key !== policyKey) policyRef.current = { key: policyKey, value: createPublicExternalScenePolicy(data) };
  const publicScenePolicy = policyRef.current?.value ?? null;
  const lotIdByModuleKey = useMemo(() => {
    if (!pavilionEntity || !data) return new Map<string, string>();
    return new Map([...buildPavilionModuleCommercialIndex(pavilionEntity, data.entities, canvasLots)]
      .map(([key, record]) => [key, record.lot.id]));
  }, [canvasLots, data, pavilionEntity]);

  useLayoutEffect(() => {
    const owner = {};
    claimCommercialMapBootVisit(owner);
    const previous = useCommercialMapStore.getState();
    const previousSales = useSalesStore.getState().salesModeActive;
    useSalesStore.setState({ salesModeActive: false });
    previous.activateScope('public:' + slug, null);
    useCommercialMapStore.setState({ treesVisible: true, labelsVisible: true, salesPresentationActive: false,
      ...(usesParkContext ? { sunrisePhase: 'complete' as const } : {}) });
    setInitialized(true);
    return () => { useSalesStore.setState({ salesModeActive: previousSales }); useCommercialMapStore.setState(previous); releaseCommercialMapBootVisit(owner); };
  }, [slug, usesParkContext]);
  useEffect(() => {
    if (area && webglAvailable && viewMode === 'map') void loadPublicCanvas().catch(() => undefined);
  }, [area, webglAvailable, viewMode]);
  const authorized = Boolean(data);
  useEffect(() => { if (authorized) track('area_visit', { once: 'area_visit', metadata: { slug } }); }, [authorized, slug, track]);
  const enteredInterior = useRef<string | null>(null);
  useEffect(() => {
    if (!initialized || !pavilionEntity || enteredInterior.current === pavilionEntity.id) return;
    enteredInterior.current = pavilionEntity.id;
    useCommercialMapStore.getState().enterInterior(pavilionEntity.id);
  }, [initialized, pavilionEntity]);

  const sceneReady = initialized && Boolean(data) && (!usesParkContext || Boolean(context.data));
  const showMap = viewMode === 'map' && webglAvailable;
  const canvasHost = useRef<HTMLDivElement>(null);
  const renderState = usePublicMapRenderState(canvasHost, sceneReady && webglAvailable, rendererAttempt + renderRetry);
  useEffect(() => {
    if (renderState === 'ready' && data) track('map_ready', { once: 'map_ready', metadata: { lots: data.scope.lotCount } });
  }, [data, renderState, track]);

  const listTrigger = useRef<HTMLButtonElement | null>(null);
  const mapButton = useRef<HTMLButtonElement>(null);
  const lastSelection = useRef<string | null>(null);
  useEffect(() => {
    const lotId = (selectedModuleId ? lotIdByModuleKey.get(selectedModuleId) : null)
      ?? (canInspectLot(interactionScope, selectedEntityId) && selectedEntityId ? lotsByEntity.get(selectedEntityId)?.id : null) ?? null;
    if (!lotId || lotId === lastSelection.current) return;
    lastSelection.current = lotId;
    setSelectedLotId(lotId);
    setLotGoneNotice(false);
    track('lot_selected', { lotId });
    track('lot_details_viewed', { lotId });
  }, [interactionScope, lotIdByModuleKey, lotsByEntity, selectedEntityId, selectedModuleId, track]);
  const selectedLot = useMemo(() => lots.find(lot => lot.id === selectedLotId) ?? null, [lots, selectedLotId]);
  const selectedCompany = selectedLot ? companies.byEntityId.get(selectedLot.entityId) : undefined;
  const companyDetailLogos = useQuery({
    queryKey: ['public-map', 'sale-logos', slug, token, data?.revision],
    queryFn: () => fetchSaleLogoUrls({ slug, token }),
    enabled: Boolean(selectedCompany && companiesCurrent && selectedLot),
    staleTime: 5 * 60 * 1000, meta: { persist: false },
  });
  const publicCompanyFocus = useMemo(() => companiesCurrent && selectedCompany && companyFocus?.groupKey === selectedCompany.key
    ? { requestId: companyFocus.requestId, entityIds: selectedCompany.entityIds }
    : null, [companiesCurrent, companyFocus, selectedCompany]);
  usePublicAutoRefresh(Boolean(selectedLot) || cameraNavigating);
  useEffect(() => {
    const save = () => savePublicNavigation({ selectedLotId, viewMode });
    window.addEventListener(PUBLIC_NAVIGATION_SAVE_EVENT, save);
    return () => window.removeEventListener(PUBLIC_NAVIGATION_SAVE_EVENT, save);
  }, [selectedLotId, viewMode]);
  const closeDetails = useCallback(() => {
    lastSelection.current = null;
    setSelectedLotId(null);
    setCompanyFocus(null);
    clearLotInspection();
  }, [clearLotInspection]);
  useEffect(() => {
    if (selectedLotId && data && !lots.some(lot => lot.id === selectedLotId)) {
      closeDetails();
      setLotGoneNotice(true);
    }
  }, [closeDetails, data, lots, selectedLotId]);
  const dismissDetails = () => {
    closeDetails();
    (listTrigger.current?.isConnected ? listTrigger.current : mapButton.current)?.focus({ preventScroll: true });
  };
  const selectFromList = (lot: PublicLot, trigger: HTMLButtonElement) => {
    listTrigger.current = trigger;
    // The list remains usable even before the renderer/module index is ready.
    setSelectedLotId(lot.id);
    setLotGoneNotice(false);
    if (pavilionEntity) {
      const module = [...lotIdByModuleKey].find(([, id]) => id === lot.id)?.[0];
      if (module) setSelectedModuleId(module);
    } else setSelectedEntityId(lot.entityId);
  };
  const focusSelectedCompany = () => {
    if (!selectedCompany || !webglAvailable) return;
    setViewMode('map');
    setCompanyFocus({ requestId: ++companyFocusSequence.current, groupKey: selectedCompany.key });
  };
  const refitArea = () => {
    closeDetails();
    useCommercialMapStore.getState().clearSegmentFocus();
  };
  const recoverImport = useCallback(() => {
    if (automaticImportRecoveryUsed.current) return;
    automaticImportRecoveryUsed.current = true;
    setRendererAttempt(n => n + 1);
  }, []);
  const retry = () => {
    const canvas = canvasHost.current?.querySelector('canvas');
    if (canvas) {
      canvas.dispatchEvent(new Event(COMMERCIAL_MAP_RENDER_RETRY_EVENT));
      setRenderRetry(n => n + 1);
    } else setRendererAttempt(n => n + 1);
    if (!data && !inventory.isFetching) void inventory.refetch();
    if (usesParkContext && !context.data && !context.isFetching) void context.refetch();
  };
  if (!area || !token || invalidLink) return <InvalidLink />;
  const fallback = <div className="public-map-stage" role="alert">
    <strong>Não foi possível preparar o mapa.</strong><p>A consulta dos lotes continua disponível na lista.</p>
    <div className="public-map-stage__actions"><button onClick={retry}>Tentar novamente</button><button onClick={() => setViewMode('list')}>Ver lista de lotes</button></div>
  </div>;
  const areaName = data?.scope.name ?? area.name;
  const compactAreaName = showCompanies && area.shortName !== area.name ? area.shortName : null;
  return <main className="public-map-shell" data-area={slug} data-public-external={usesParkContext || undefined}
    data-public-company-map={showCompanies || undefined}>
    <header className="public-map-header">
      <div>
        <h1>{compactAreaName ? <>
          <span className="public-map-title-full">{areaName}</span>
          <span className="public-map-title-compact" aria-hidden="true">{compactAreaName}</span>
        </> : areaName}</h1>
        <p>{data ? <>{data.scope.lotCount} lotes · {formatAreaSqmLabel(data.scope.officialAreaSqm) ?? '—'}<span className="public-map-area-description"> de metragem comercial</span></> : 'Carregando…'}</p>
      </div>
      <div className="public-map-view-switch" role="group" aria-label="Modo de visualização">
        <button type="button" ref={mapButton} aria-pressed={showMap} disabled={!webglAvailable} onClick={() => setViewMode('map')}><MapIcon aria-hidden="true" /><span>Mapa</span></button>
        <button type="button" aria-pressed={!showMap} onClick={() => setViewMode('list')}><LayoutList aria-hidden="true" /><span>Lista</span></button>
        {usesParkContext && showMap && <button type="button" className="public-map-refit" aria-label="Reenquadrar área" title="Reenquadrar área" onClick={refitArea}><Crosshair aria-hidden="true" /><span>Reenquadrar área</span></button>}
      </div>
    </header>
    {data && showMap && <PublicMapLegend area={area} hasCessions={data.lots.some(lot => !!lot.cession)} />}
    <div className="public-map-body">
      {!webglAvailable && <p className="public-map-notice" role="status">Este dispositivo não oferece WebGL 2. Consulte os lotes pela lista.</p>}
      {!data && !inventory.isError && <div className="public-map-state" role="status">Carregando os lotes autorizados…</div>}
      {inventory.isError && <div className="public-map-state" role="alert"><p>Não foi possível consultar os dados agora. Verifique sua conexão.</p><button onClick={() => void inventory.refetch()}>Tentar novamente</button></div>}
      {data && usesParkContext && !context.data && showMap && <div className="public-map-state" role="status">
        <p>{context.isError ? 'Não foi possível carregar o contexto do parque.' : 'Preparando o contexto do parque…'}</p>
        {context.isError && <button onClick={() => void context.refetch()}>Tentar novamente</button>}
        <button onClick={() => setViewMode('list')}>Ver lista de lotes</button>
      </div>}
      {lotGoneNotice && <p className="public-map-notice" role="status">Este lote não está mais disponível para consulta nesta área.<button onClick={() => setLotGoneNotice(false)}>Entendi</button></p>}
      {sceneReady && webglAvailable && <div ref={canvasHost} className={'public-map-canvas' + (!showMap ? ' is-concealed' : '')} aria-hidden={!showMap}>
        <PublicCanvasBoundary key={rendererAttempt} fallback={fallback} onFailure={recoverImport}>
          <Suspense fallback={null}><CommercialMapCanvas entities={sceneEntities} lots={canvasLots} calibration={null} matchingEntityIds={EMPTY_MATCHES} filtersActive={false}
            sceneSegmentId={null} sceneInteriorEntityId={pavilionEntity?.id ?? null} isolatedArea={null}
            interactiveEntityIds={publicScenePolicy?.interactiveEntityIds ?? interactionScope.interactiveEntityIds}
            publicFocusEntityIds={usesParkContext ? publicScenePolicy?.interactiveEntityIds : null}
            publicViewer publicScenePolicy={publicScenePolicy} initialPublicView={restoredNavigation} active={showMap}
            publicCompanyGroups={canvasGroups}
            publicLotNumberInventory={publicLotNumberInventory}
            publicCompanyFocus={publicCompanyFocus} /></Suspense>
          {renderState !== 'ready' && <div className="public-map-stage" role="status" aria-live="polite">
            {(renderState === 'preparing' || renderState === 'recovering') && <span className="public-map-stage__spinner" aria-hidden="true" />}<strong>{renderState === 'failed' ? 'Não foi possível desenhar o mapa neste dispositivo.' : renderState === 'slow' ? 'O mapa está demorando mais que o normal.' : renderState === 'recovering' ? 'Restaurando a visualização do mapa…' : 'Preparando o mapa da área…'}</strong>
            <div className="public-map-stage__actions">{renderState !== 'preparing' && <button onClick={retry}>Tentar novamente</button>}<button onClick={() => setViewMode('list')}>Ver lista de lotes</button></div>
          </div>}
        </PublicCanvasBoundary>
      </div>}
      {data && !showMap && <PublicLotList lots={lots} selectedLotId={selectedLotId} onSelect={selectFromList}
        areaName={data.scope.name} companiesByEntityId={showCompanies ? companies.byEntityId : undefined} />}
      {selectedLot && <PublicLotDetails lot={selectedLot} onClose={dismissDetails} compact={usesParkContext} areaName={data?.scope.name}
        useCompanyIdentity={showCompanies} company={selectedCompany} companyLogoUrl={selectedCompany ? companyDetailLogos.data?.[selectedLot.id] : undefined}
        onFocusCompany={webglAvailable ? focusSelectedCompany : undefined} />}
    </div>
    <footer className="public-map-footer"><span>Fenasoja 2028 · Consulta pública do Mapa Comercial</span><span>Valores oficiais sujeitos a confirmação pela organização.</span></footer>
  </main>;
}
