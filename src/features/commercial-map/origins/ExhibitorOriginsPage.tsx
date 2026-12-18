import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Compass,
  Info,
  List,
  Lock,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from '@/lib/app-router';
import { useCapabilities } from '@/hooks/useCapabilities';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { resolveMapPermissions } from '../utils/permissions';
import { useSalesOrdersUiStore } from '../dashboard/salesOrders/useSalesOrdersUiStore';
import { computeOriginsKpis, normalizeSearchText } from './cnpj';
import { classifyOriginsError } from './originsService';
import {
  useExhibitorOriginRoadRoutes,
  useExhibitorOriginsSummary,
  useMunicipalityExhibitorDetail,
  useResolvedOriginsProject,
} from './useExhibitorOrigins';
import { ExhibitorOriginsMap } from './ExhibitorOriginsMap';
import { ExhibitorOriginsSidebar } from './ExhibitorOriginsSidebar';
import type {
  OriginsConnectionMethod,
  OriginsFramePreset,
  OriginsReadingMode,
} from './types';
import './exhibitor-origins.css';

function formatInt(n: number): string {
  return new Intl.NumberFormat('pt-BR').format(n);
}

function formatKm(km: number): string {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(km);
}

function formatUpdatedAtBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(date);
}

export function ExhibitorOriginsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { orgId, myRole, isLoading: orgLoading } = useCurrentOrg();
  const { capSet, isLoading: capsLoading } = useCapabilities();

  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const navState = (location.state ?? null) as { returnTo?: string; projectId?: string } | null;
  const requestedProjectId =
    searchParams.get('projectId') ?? searchParams.get('projeto') ?? navState?.projectId ?? null;
  const returnTo = typeof navState?.returnTo === 'string' && navState.returnTo.startsWith('/mapa-comercial')
    ? navState.returnTo
    : null;
  const fromDashboard = searchParams.get('origem') === 'dashboard' || Boolean(returnTo);

  const permissions = useMemo(() => resolveMapPermissions(myRole, capSet), [myRole, capSet]);
  // Leitura apenas de mapa comercial (map.view) NÃO libera esta tela nem detalhes comerciais.
  const hasCommercialOriginAccess =
    permissions.canManageSales || permissions.canViewMapAnalytics || permissions.canManageContracts;

  const projectQuery = useResolvedOriginsProject(
    hasCommercialOriginAccess ? orgId : undefined,
    hasCommercialOriginAccess ? requestedProjectId : null,
  );
  const projectId = projectQuery.data?.projectId ?? null;

  const summaryQuery = useExhibitorOriginsSummary(hasCommercialOriginAccess ? projectId : null);

  // Interactive presentation state (strictly in memory — never persisted to localStorage).
  const [mode, setMode] = useState<OriginsReadingMode>('municipalities');
  const [connectionMethod, setConnectionMethod] = useState<OriginsConnectionMethod>('geodesic');
  const [municipalitySearch, setMunicipalitySearch] = useState('');
  const [selectedUf, setSelectedUf] = useState('');
  const [selectedIbgeCode, setSelectedIbgeCode] = useState<string | null>(null);
  const [hoveredIbgeCode, setHoveredIbgeCode] = useState<string | null>(null);
  const [detailSearch, setDetailSearch] = useState('');
  const [detailPage, setDetailPage] = useState(0);
  const [frameRequest, setFrameRequest] = useState<{ preset: OriginsFramePreset; nonce: number }>({
    preset: 'sul-sp',
    nonce: 0,
  });
  const [reconciliationOpen, setReconciliationOpen] = useState(false);
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);

  const summary = summaryQuery.data ?? null;
  const canViewDetails = Boolean(
    summary?.capabilities.canViewDetails && (permissions.canManageSales || permissions.canManageContracts),
  );
  const canOpenSaleLinks = Boolean(summary?.capabilities.canOpenSaleLinks && permissions.canManageSales);

  // Load simplified road geometries in batch ONLY when user activates Road Routes mode.
  const roadRoutesEnabled = Boolean(
    projectId && mode === 'connections' && connectionMethod === 'road' && summary,
  );
  const roadRoutesQuery = useExhibitorOriginRoadRoutes(projectId, roadRoutesEnabled);

  // Paginated detail for selected municipality (only when authorized).
  const detailQuery = useMunicipalityExhibitorDetail({
    projectId,
    ibgeCode: selectedIbgeCode,
    search: detailSearch,
    page: detailPage,
    enabled: Boolean(selectedIbgeCode && canViewDetails),
  });

  // Reset detail search/page immediately when changing selected municipality.
  const handleSelectMunicipality = useCallback((ibgeCode: string | null) => {
    setSelectedIbgeCode(ibgeCode);
    setDetailSearch('');
    setDetailPage(0);
    if (ibgeCode) setMobileSheetExpanded(true);
  }, []);

  // Available UFs sorted by total CNPJs descending.
  const availableUfs = useMemo(() => {
    if (!summary) return [];
    const totals = new Map<string, { uf: string; cnpjs: number; municipalities: number }>();
    for (const m of summary.municipalities) {
      const cur = totals.get(m.uf) ?? { uf: m.uf, cnpjs: 0, municipalities: 0 };
      cur.cnpjs += m.cnpjCount;
      cur.municipalities += 1;
      totals.set(m.uf, cur);
    }
    return Array.from(totals.values()).sort((a, b) => b.cnpjs - a.cnpjs || a.uf.localeCompare(b.uf));
  }, [summary]);

  // Filtered municipalities slice (KPIs, map markers, connections & sidebar all share this exact slice).
  const filteredMunicipalities = useMemo(() => {
    if (!summary) return [];
    const q = normalizeSearchText(municipalitySearch);
    return summary.municipalities
      .filter((m) => {
        if (selectedUf && m.uf !== selectedUf) return false;
        if (q) {
          const hay = normalizeSearchText(`${m.name} ${m.uf}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.cnpjCount - a.cnpjCount ||
          b.lotCount - a.lotCount ||
          a.name.localeCompare(b.name, 'pt-BR'),
      );
  }, [summary, selectedUf, municipalitySearch]);

  const isFiltered = Boolean(selectedUf || municipalitySearch.trim());

  // Clear selection if active filter hides the selected municipality.
  useEffect(() => {
    if (!selectedIbgeCode) return;
    if (!filteredMunicipalities.some((m) => m.ibgeCode === selectedIbgeCode)) {
      setSelectedIbgeCode(null);
    }
  }, [filteredMunicipalities, selectedIbgeCode]);

  const selectedMunicipality = useMemo(
    () => filteredMunicipalities.find((m) => m.ibgeCode === selectedIbgeCode) ?? null,
    [filteredMunicipalities, selectedIbgeCode],
  );

  // Active distance method for KPIs: when in Municipalities mode, always geodesic; in Connections mode, matches selected method.
  const activeDistanceMethod: OriginsConnectionMethod =
    mode === 'connections' ? connectionMethod : 'geodesic';

  const globalKpis = useMemo(
    () => computeOriginsKpis(summary?.municipalities ?? [], activeDistanceMethod),
    [summary, activeDistanceMethod],
  );
  const activeKpis = useMemo(
    () => computeOriginsKpis(filteredMunicipalities, activeDistanceMethod),
    [filteredMunicipalities, activeDistanceMethod],
  );

  const requestFrame = useCallback((preset: OriginsFramePreset) => {
    setFrameRequest((prev) => ({ preset, nonce: prev.nonce + 1 }));
  }, []);

  const handleBackToDashboard = useCallback(() => {
    if (returnTo) {
      navigate(returnTo, { replace: false });
      return;
    }
    if (fromDashboard) {
      navigate('/mapa-comercial?painel=dashboard', { replace: false });
      return;
    }
    navigate('/mapa-comercial?painel=dashboard');
  }, [fromDashboard, navigate, returnTo]);

  const handleOpenSaleOrder = useCallback(
    (orderId: string) => {
      if (!canOpenSaleLinks || !projectId) return;
      const store = useSalesOrdersUiStore.getState();
      store.ensureProjectScope(projectId);
      store.setSelectedRecordIdentity({ recordId: orderId, orderId, saleId: null });
      store.setExpanded(orderId);
      store.setArea('sales');
      navigate('/mapa-comercial?painel=dashboard');
    },
    [canOpenSaleLinks, projectId, navigate],
  );

  // Close reconciliation popover on Escape.
  useEffect(() => {
    if (!reconciliationOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setReconciliationOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reconciliationOpen]);

  const handleClearFilters = useCallback(() => {
    setSelectedUf('');
    setMunicipalitySearch('');
  }, []);

  // Access loading state
  if (orgLoading || capsLoading) {
    return (
      <div className="origins-shell origins-shell--state" role="status" aria-live="polite">
        <div className="origins-state-card">
          <div className="origins-spinner" aria-hidden="true" />
          <h1>Origem dos expositores</h1>
          <p>Validando credenciais comerciais…</p>
        </div>
      </div>
    );
  }

  // Explicit access denial (map.view read-only or non-commercial profile)
  const accessFailure = projectQuery.error ?? summaryQuery.error;
  const classifiedError = accessFailure ? classifyOriginsError(accessFailure) : null;

  if (!hasCommercialOriginAccess || classifiedError?.kind === 'permission_denied' || classifiedError?.kind === 'auth_required') {
    return (
      <main className="origins-shell origins-shell--state">
        <div className="origins-state-card origins-state-card--denied" role="alert">
          <span className="origins-state-card__icon" aria-hidden="true">
            <Lock />
          </span>
          <h1>Acesso restrito à equipe comercial</h1>
          <p>
            {classifiedError?.message ??
              'A consulta de origem dos expositores exige autorização comercial validada (Dashboard Comercial ou Vendas e contratos). Perfis somente leitura do mapa não têm acesso a este painel.'}
          </p>
          <div className="origins-state-card__actions">
            <button type="button" className="origins-btn origins-btn--primary" onClick={() => navigate('/portal')}>
              Voltar ao portal
            </button>
          </div>
        </div>
      </main>
    );
  }

  // Initial loading state
  if (projectQuery.isLoading || (summaryQuery.isLoading && !summary)) {
    return (
      <div className="origins-shell origins-shell--state" role="status" aria-live="polite">
        <div className="origins-state-card">
          <div className="origins-spinner" aria-hidden="true" />
          <h1>Origem dos expositores · Fenasoja 2028</h1>
          <p>Consolidando distribuição geográfica das vendas confirmadas…</p>
        </div>
      </div>
    );
  }

  // Unavailable / network error state
  if (!summary || classifiedError) {
    return (
      <main className="origins-shell origins-shell--state">
        <div className="origins-state-card" role="alert">
          <h1>Consulta indisponível</h1>
          <p>{classifiedError?.message ?? 'Não foi possível carregar os dados geográficos dos expositores.'}</p>
          <div className="origins-state-card__actions">
            <button
              type="button"
              className="origins-btn origins-btn--primary"
              onClick={() => {
                void projectQuery.refetch();
                void summaryQuery.refetch();
              }}
            >
              <RefreshCw aria-hidden="true" />
              <span>Tentar novamente</span>
            </button>
            <button type="button" className="origins-btn origins-btn--ghost" onClick={handleBackToDashboard}>
              <ArrowLeft aria-hidden="true" />
              <span>Voltar à Dashboard</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  const hqSharePct =
    activeKpis.cnpjCount > 0
      ? Math.round((activeKpis.santaRosaCnpjCount / activeKpis.cnpjCount) * 100)
      : 0;
  const detailErrorText = detailQuery.error ? classifyOriginsError(detailQuery.error).message : null;
  const roadRoutesErrorText = roadRoutesQuery.error ? classifyOriginsError(roadRoutesQuery.error).message : null;

  return (
    <div className="origins-shell">
      {typeof document !== 'undefined' &&
        createPortal(
          <link
            rel="stylesheet"
            href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=Sora:wght@500;600;700&display=swap"
          />,
          document.head,
        )}

      {/* Slim editorial top bar */}
      <header className="origins-topbar">
        <div className="origins-topbar__brand">
          <button
            type="button"
            className="origins-back-btn"
            onClick={handleBackToDashboard}
            aria-label="Voltar à Dashboard Comercial"
          >
            <ArrowLeft aria-hidden="true" />
            <span>Dashboard</span>
          </button>

          <div className="origins-topbar__titles">
            <div className="origins-topbar__eyebrow">
              <span>FENASOJA</span>
              <span className="origins-topbar__edition">2028</span>
              <span className="origins-topbar__updated" title="Última atualização das vendas confirmadas">
                Atualizado em {formatUpdatedAtBr(summary.provenance.salesUpdatedAt)}
              </span>
            </div>
            <h1>Origem dos expositores</h1>
          </div>
        </div>

        {/* Reading mode switch: Municípios | Conexões a Santa Rosa */}
        <div className="origins-mode-switch" role="group" aria-label="Modo de leitura cartográfica">
          <button
            type="button"
            aria-pressed={mode === 'municipalities'}
            onClick={() => setMode('municipalities')}
          >
            <MapIcon aria-hidden="true" />
            <span>Municípios</span>
          </button>
          <button
            type="button"
            aria-pressed={mode === 'connections'}
            onClick={() => setMode('connections')}
          >
            <Share2 aria-hidden="true" />
            <span>Conexões a Santa Rosa</span>
          </button>
        </div>

        {/* Search + UF filter + Fit origins + Reconciliation info */}
        <div className="origins-topbar__controls">
          <label className="origins-search-field">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={municipalitySearch}
              onChange={(e) => setMunicipalitySearch(e.target.value)}
              placeholder="Buscar município…"
              aria-label="Buscar município"
            />
            {municipalitySearch && (
              <button
                type="button"
                className="origins-search-field__clear"
                onClick={() => setMunicipalitySearch('')}
                aria-label="Limpar busca de município"
              >
                <X aria-hidden="true" />
              </button>
            )}
          </label>

          <label className="origins-uf-select">
            <span className="sr-only">Filtrar por UF</span>
            <select
              value={selectedUf}
              onChange={(e) => setSelectedUf(e.target.value)}
              aria-label="Filtrar por UF"
            >
              <option value="">Todas as UFs ({availableUfs.length})</option>
              {availableUfs.map((u) => (
                <option key={u.uf} value={u.uf}>
                  {u.uf} · {formatInt(u.cnpjs)} {u.cnpjs === 1 ? 'CNPJ' : 'CNPJs'}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="origins-fit-btn"
            onClick={() => requestFrame('origens')}
          >
            <Compass aria-hidden="true" />
            <span>Enquadrar origens</span>
          </button>

          <div className="origins-audit-anchor">
            <button
              type="button"
              className="origins-audit-trigger"
              aria-expanded={reconciliationOpen}
              aria-controls="origins-reconciliation-popover"
              onClick={() => setReconciliationOpen((v) => !v)}
              title="Reconciliação comercial e origem dos dados"
            >
              <Info aria-hidden="true" />
              <span className="sr-only">Reconciliação e fontes de dados</span>
            </button>

            {reconciliationOpen && (
              <div
                id="origins-reconciliation-popover"
                className="origins-audit-popover"
                role="dialog"
                aria-label="Reconciliação comercial e fontes oficiais"
              >
                <div className="origins-audit-popover__head">
                  <strong>Reconciliação e fontes</strong>
                  <button
                    type="button"
                    onClick={() => setReconciliationOpen(false)}
                    aria-label="Fechar painel de reconciliação"
                  >
                    <X aria-hidden="true" />
                  </button>
                </div>
                <dl className="origins-audit-popover__grid">
                  <div>
                    <dt>Registros ativos na Dashboard</dt>
                    <dd>{formatInt(summary.reconciliation.activeRecords)}</dd>
                  </div>
                  <div>
                    <dt>Aguardando assinatura</dt>
                    <dd>{formatInt(summary.reconciliation.pendingSignatureRecords)}</dd>
                  </div>
                  <div>
                    <dt>Assinatura confirmada</dt>
                    <dd>{formatInt(summary.reconciliation.confirmedSignatureRecords)}</dd>
                  </div>
                  <div>
                    <dt>Pedidos concluídos com CNPJ</dt>
                    <dd>{formatInt(summary.reconciliation.confirmedCnpjOrders)}</dd>
                  </div>
                  <div>
                    <dt>Pedidos concluídos com CPF (fora do mapa)</dt>
                    <dd>{formatInt(summary.reconciliation.confirmedCpfOrders)}</dd>
                  </div>
                  <div>
                    <dt>CNPJs distintos confirmados / localizados</dt>
                    <dd>
                      {formatInt(summary.reconciliation.confirmedDistinctCnpjs)} /{' '}
                      {formatInt(summary.reconciliation.locatedDistinctCnpjs)}
                    </dd>
                  </div>
                  <div>
                    <dt>Lotes concluídos vinculados a CNPJ</dt>
                    <dd>{formatInt(summary.reconciliation.confirmedCnpjLots)}</dd>
                  </div>
                  {summary.reconciliation.unconfirmedMunicipalityCnpjs > 0 && (
                    <div className="is-warning">
                      <dt>Município a confirmar (sem pino no mapa)</dt>
                      <dd>{formatInt(summary.reconciliation.unconfirmedMunicipalityCnpjs)}</dd>
                    </div>
                  )}
                  {summary.reconciliation.divergentExhibitorDocOrders > 0 && (
                    <div className="is-warning">
                      <dt>Pedidos com divergência CNPJ x expositor</dt>
                      <dd>{formatInt(summary.reconciliation.divergentExhibitorDocOrders)}</dd>
                    </div>
                  )}
                  {summary.reconciliation.excludedCessionLots > 0 && (
                    <div>
                      <dt>Lotes em cessão não comercial (excluídos)</dt>
                      <dd>{formatInt(summary.reconciliation.excludedCessionLots)}</dd>
                    </div>
                  )}
                </dl>
                <p className="origins-audit-popover__foot">
                  <strong>Base cadastral:</strong> {summary.provenance.cnpjBatchSource}
                  {summary.provenance.cnpjBatchCompetencia
                    ? ` · competência ${summary.provenance.cnpjBatchCompetencia}`
                    : ' · aguardando carga inicial auditada'}
                  . <strong>Cartografia:</strong> {summary.provenance.ibgeSource}.
                </p>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Non-competing 4-KPI ribbon */}
      <section className="origins-kpi-strip" aria-label="Indicadores de origem dos expositores">
        <article className="origins-kpi">
          <span className="origins-kpi__label">Municípios representados</span>
          <div className="origins-kpi__value-row">
            <strong>{formatInt(activeKpis.municipalityCount)}</strong>
            {isFiltered && (
              <span className="origins-kpi__context">de {formatInt(globalKpis.municipalityCount)} no total</span>
            )}
          </div>
          <span className="origins-kpi__sub">
            {formatInt(activeKpis.stateCount)} {activeKpis.stateCount === 1 ? 'estado' : 'estados'}
            {summary.reconciliation.unconfirmedMunicipalityCnpjs > 0 &&
              ` · ${formatInt(summary.reconciliation.unconfirmedMunicipalityCnpjs)} a confirmar`}
          </span>
        </article>

        <article className="origins-kpi">
          <span className="origins-kpi__label">CNPJs expositores</span>
          <div className="origins-kpi__value-row">
            <strong>{formatInt(activeKpis.cnpjCount)}</strong>
            {isFiltered && (
              <span className="origins-kpi__context">de {formatInt(globalKpis.cnpjCount)} no total</span>
            )}
          </div>
          <span className="origins-kpi__sub">
            {formatInt(activeKpis.orderCount)} {activeKpis.orderCount === 1 ? 'pedido' : 'pedidos'} ·{' '}
            {formatInt(activeKpis.lotCount)} {activeKpis.lotCount === 1 ? 'lote' : 'lotes'}
          </span>
        </article>

        <article className="origins-kpi">
          <span className="origins-kpi__label">Santa Rosa / outras cidades</span>
          <div className="origins-kpi__value-row">
            <strong>
              <span className="origins-kpi__gold">{formatInt(activeKpis.santaRosaCnpjCount)}</span>
              <span className="origins-kpi__slash" aria-hidden="true"> / </span>
              <span>{formatInt(activeKpis.otherCitiesCnpjCount)}</span>
            </strong>
            {isFiltered && (
              <span className="origins-kpi__context">
                total {formatInt(globalKpis.santaRosaCnpjCount)} / {formatInt(globalKpis.otherCitiesCnpjCount)}
              </span>
            )}
          </div>
          <div className="origins-kpi__split">
            <span className="origins-kpi__split-track" aria-hidden="true">
              <span className="origins-kpi__split-hq" style={{ width: `${hqSharePct}%` }} />
            </span>
            <span className="origins-kpi__sub">
              {hqSharePct}% sede · {formatInt(activeKpis.otherCitiesCount)}{' '}
              {activeKpis.otherCitiesCount === 1 ? 'cidade' : 'cidades'}
            </span>
          </div>
        </article>

        <article className="origins-kpi">
          <span className="origins-kpi__label">Maior distância até Santa Rosa</span>
          <div className="origins-kpi__value-row">
            {activeKpis.maxDistance ? (
              <strong>
                {formatKm(activeKpis.maxDistance.km)} <span className="origins-kpi__unit">km</span>
              </strong>
            ) : (
              <strong>—</strong>
            )}
            <span className="origins-kpi__method-tag">
              {activeDistanceMethod === 'road' ? 'Rota rodoviária' : 'Linha reta geodésica'}
            </span>
          </div>
          <span className="origins-kpi__sub">
            {activeKpis.maxDistance ? (
              <>
                {activeKpis.maxDistance.municipalityName}/{activeKpis.maxDistance.uf}
                {isFiltered && globalKpis.maxDistance && globalKpis.maxDistance.ibgeCode !== activeKpis.maxDistance.ibgeCode
                  ? ` · geral: ${formatKm(globalKpis.maxDistance.km)} km (${globalKpis.maxDistance.municipalityName})`
                  : ''}
              </>
            ) : activeDistanceMethod === 'road' ? (
              'Sem rotas rodoviárias sincronizadas neste recorte'
            ) : (
              'Somente sede no recorte atual'
            )}
          </span>
        </article>
      </section>

      {/* Main split workspace: Map takes majority of viewport + compact side column (or mobile bottom sheet) */}
      <main className="origins-workspace">
        <div className="origins-workspace__map">
          <ExhibitorOriginsMap
            municipalities={filteredMunicipalities}
            headquarters={summary.headquarters}
            mode={mode}
            connectionMethod={connectionMethod}
            onConnectionMethodChange={setConnectionMethod}
            selectedIbgeCode={selectedIbgeCode}
            hoveredIbgeCode={hoveredIbgeCode}
            selectedUf={selectedUf}
            onSelectMunicipality={handleSelectMunicipality}
            onHoverMunicipality={setHoveredIbgeCode}
            frameRequest={frameRequest}
            onPresetClick={requestFrame}
            roadRoutes={roadRoutesQuery.data}
            roadRoutesLoading={roadRoutesQuery.isLoading || roadRoutesQuery.isFetching}
            roadRoutesError={roadRoutesErrorText}
            roadCoverage={summary.roadRouteCoverage}
          />
        </div>

        {/* Desktop side column + Mobile controlled-height bottom sheet */}
        <aside
          className={`origins-workspace__sidebar${mobileSheetExpanded ? ' is-mobile-expanded' : ''}`}
          aria-label="Lista de municípios e detalhe de CNPJs"
        >
          <div className="origins-mobile-sheet-bar">
            <button
              type="button"
              className="origins-mobile-sheet-toggle"
              onClick={() => setMobileSheetExpanded((v) => !v)}
              aria-expanded={mobileSheetExpanded}
            >
              <List aria-hidden="true" />
              <span>
                {selectedMunicipality
                  ? `${selectedMunicipality.name}/${selectedMunicipality.uf} · ${formatInt(selectedMunicipality.cnpjCount)} ${selectedMunicipality.cnpjCount === 1 ? 'CNPJ' : 'CNPJs'}`
                  : `Lista de municípios (${formatInt(filteredMunicipalities.length)})`}
              </span>
              {mobileSheetExpanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            </button>
          </div>

          <ExhibitorOriginsSidebar
            municipalities={filteredMunicipalities}
            selectedMunicipality={selectedMunicipality}
            hoveredIbgeCode={hoveredIbgeCode}
            connectionMethod={activeDistanceMethod}
            onSelectMunicipality={handleSelectMunicipality}
            onHoverMunicipality={setHoveredIbgeCode}
            canViewDetails={canViewDetails}
            canOpenSaleLinks={canOpenSaleLinks}
            detailSearch={detailSearch}
            onDetailSearchChange={(value) => {
              setDetailSearch(value);
              setDetailPage(0);
            }}
            detailPage={detailPage}
            onDetailPageChange={setDetailPage}
            detailData={detailQuery.data}
            detailLoading={detailQuery.isLoading || detailQuery.isFetching}
            detailError={detailErrorText}
            onRetryDetail={() => void detailQuery.refetch()}
            onOpenSaleOrder={canOpenSaleLinks ? handleOpenSaleOrder : undefined}
            totalMunicipalitiesCount={summary.municipalities.length}
            isFiltered={isFiltered}
            onClearFilters={handleClearFilters}
          />
        </aside>
      </main>
    </div>
  );
}

export default ExhibitorOriginsPage;
