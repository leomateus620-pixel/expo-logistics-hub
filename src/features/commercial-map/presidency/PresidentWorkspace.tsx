import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowUpRight, ChartNoAxesColumnIncreasing, Clock3, MapPinned, Search, Utensils } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { getCommissionMapPortal } from '@/modules/commissions/commissionMapPortalRegistry';
import { STATUS_CONFIG } from '../constants';
import { toCommercialPhase, type CommercialStatus } from '../types';
import { CommercialDashboardLotChart } from '../dashboard/CommercialDashboardCharts';
import { CommercialDashboardScopeCard } from '../dashboard/CommercialDashboardScopeCard';
import { PresidentPavilionPlan } from '../dashboard/CommercialDashboardPavilion';
import { CommercialMiniMap } from '../dashboard/CommercialMiniMap';
import { aggregateDashboardRecords } from '../dashboard/commercialDashboardAnalytics';
import { SpaceIndicators, ScopeProgress } from './PresidentIndicators';
import { GastroEmblem } from '@/features/gastronomia/GastroEmblem';
import fenasojaSymbol from '@/assets/brand/fenasoja-symbol-144.webp';
import { formatDashboardArea as area, formatDashboardCurrency as price } from '../dashboard/commercialDashboardFormatters';
import { presidentPath, presidentRpc, type ScopedInventory, type PresidentScope } from './access';
import { contextLabel, presentInventory } from './inventory';
import { StructureMap } from './StructureMap';
import type { DashboardLotRecord } from '../dashboard/commercialDashboardTypes';
import '../dashboard/commercial-dashboard.css';
import '../dashboard/commercial-dashboard-overview.css';
import '../dashboard/commercial-dashboard-scope-cards.css';
import '../dashboard/commercial-dashboard-workspace-analysis.css';
import './president.css';

type Props = { userId: string; orgId: string; scope: PresidentScope; surface: 'dashboard' | 'consulta' };
const normal = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
const phase = (status: CommercialStatus) => status === 'UNAVAILABLE' ? status : toCommercialPhase(status);
function title(record: DashboardLotRecord) {
  const { lot, pavilion, foodStructure } = record;
  if (foodStructure || !lot.lotNumber) return lot.displayName || lot.publicIdentifier;
  return `${pavilion ? 'Módulo' : 'Lote'} ${lot.lotNumber}`;
}
function locationLabel(record: DashboardLotRecord) {
  return record.pavilion?.name ?? record.foodStructure?.name ?? (record.blockCode ? `Quadra ${record.blockCode}` : '');
}

export default function PresidentWorkspace(props: Props) {
  const { userId, orgId, scope } = props;
  const client = useQueryClient();
  const key = ['president-inventory', userId, orgId, scope.project_id, scope.commission_id, scope.slug];
  const args = { p_org_id: orgId, p_project_id: scope.project_id, p_slug: scope.slug };
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }): Promise<ScopedInventory | null> => {
      const previous = client.getQueryData<ScopedInventory | null>(key);
      try {
        const result = await presidentRpc('president_map_inventory', { ...args, p_known_revision: previous?.revision ?? null }, signal);
        if (result.lots !== null && result.contexts !== null) return result;
        if (previous && result.revision === previous.revision) return previous;
        throw new Error('Revisão do inventário inconsistente.');
      } catch (error) {
        if ((error as { code?: string }).code !== '42501') throw error;
        void client.invalidateQueries({ queryKey: ['president-scopes', userId, orgId] });
        return null;
      }
    }, gcTime: 0, staleTime: 0, retry: false, refetchInterval: 60_000, meta: { persist: false },
  });
  const refresh = useCallback(async () => {
    const result = await query.refetch({ cancelRefetch: false });
    return Boolean(result.isSuccess && result.data);
  }, [query.refetch]);
  if (query.isPending) return <p className="p-6" role="status">Carregando os espaços da comissão…</p>;
  if (!query.data || query.isError) return <main className="p-6 space-y-4">
    <h1>Consulta comercial</h1><p role="alert">{query.isError ? 'Não foi possível atualizar o inventário.' : 'O acesso a este recorte foi encerrado.'}</p>
    {query.isError && <button className="underline" onClick={() => void refresh()}>Tentar novamente</button>} <Link to="/portal">Voltar ao portal</Link>
  </main>;
  return <PresidentView {...props} inventory={query.data} updatedAt={query.dataUpdatedAt} refresh={refresh} />;
}

export function PresidentView({ scope, orgId, userId, surface, inventory, updatedAt, refresh }: Props & {
  inventory: ScopedInventory; updatedAt: number; refresh: () => Promise<boolean>;
}) {
  const model = useMemo(() => presentInventory(scope, inventory), [scope, inventory]);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [verifiedSearch, setVerifiedSearch] = useState('');
  const [metric, setMetric] = useState<'lots' | 'area'>('lots');
  const [highlight, setHighlight] = useState<CommercialStatus | null>(null);
  const [hover, setHover] = useState<CommercialStatus | null>(null);
  const focusOrigin = useRef<Element | null>(null);
  const scopeRef = useRef<HTMLElement>(null);
  const planRef = useRef<HTMLDivElement>(null);
  const portal = getCommissionMapPortal(scope.slug);
  const Icon = portal?.icon ?? Utensils;
  const name = portal?.name ?? 'Gastronomia';
  const food = scope.slug === 'gastronomia';
  const industry = scope.slug === 'industria-comercio-servicos';
  const dashboard = surface === 'dashboard';
  const group = params.get('recorte') ?? 'all';
  const selectedId = params.get('espaco');
  const sheetId = params.get('ficha');
  const selected = selectedId ? model.byLot.get(selectedId) : undefined;
  const activeGroup = model.contexts.get(group);
  const pavilion = model.pavilions.find(p => (p.entity?.id ?? p.definition.publicIdentifier) === group);
  const groupName = activeGroup ? contextLabel(activeGroup) : pavilion?.definition.officialName ?? (group === 'external' ? 'Área externa' : group === 'all' ? 'Toda a comissão' : 'Recorte indisponível');
  const records = group === 'all' ? model.all : model.groups.get(group) ?? [];
  const aggregate = useMemo(() => aggregateDashboardRecords(records), [records]);
  const external = useMemo(() => aggregateDashboardRecords(model.groups.get('external') ?? []), [model]);
  const contexts = useMemo(() => [...model.contexts.values()].sort((a, b) => contextLabel(a).localeCompare(contextLabel(b), 'pt-BR', { numeric: true })), [model]);
  const structures = useMemo(() => contexts.filter(c => c.kind === 'structure'), [contexts]);
  const outlines = useMemo(() => contexts.filter(c => c.kind === 'block' && (group === 'all' || group === 'external' || group === c.id))
    .map(c => ({ id: c.id, label: c.label, kind: 'block' as const, color: '#425832', coordinates: c.geometry?.coordinates ?? [] })), [contexts, group]);
  const update = (values: Record<string, string | null>, replace = true) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) { if (value) next.set(key, value); else next.delete(key); }
    setParams(next, { replace, preventScrollReset: true });
  };
  const selectGroup = (id: string) => { update({ recorte: id, espaco: null, ficha: null, localizar: null }); setSearch(''); setVerifiedSearch(''); setHighlight(null); };
  const chooseCard = (id: string) => {
    selectGroup(id);
    if (window.matchMedia('(max-width: 760px)').matches) scopeRef.current?.scrollIntoView({ block: 'start' });
  };
  const openSheet = (id: string) => { focusOrigin.current = document.activeElement; update({ espaco: id, ficha: id, localizar: null }); };
  const selectEntity = (id: string | null) => {
    const found = id && model.byEntity.get(id);
    if (found) openSheet(found.lot.id); else update({ ficha: null, espaco: null });
  };
  useEffect(() => {
    if (!search.trim()) { setVerifiedSearch(''); return; }
    let current = true;
    const timer = window.setTimeout(async () => {
      if (await refresh() && current) setVerifiedSearch(search);
    }, 220);
    return () => { current = false; window.clearTimeout(timer); };
  }, [search, refresh]);
  const results = useMemo(() => {
    const term = normal(verifiedSearch.trim());
    return records.filter(record => normal([title(record), record.lot.displayName, record.lot.publicIdentifier, locationLabel(record)].join(' ')).includes(term))
      .sort((a, b) => title(a).localeCompare(title(b), 'pt-BR', { numeric: true }));
  }, [records, verifiedSearch]);
  const [limit, setLimit] = useState(24);
  useEffect(() => setLimit(24), [group, verifiedSearch]);
  const detail = useQuery({
    queryKey: ['president-detail', userId, orgId, scope.project_id, scope.commission_id, scope.slug, inventory.revision, sheetId],
    enabled: Boolean(sheetId), refetchInterval: 60_000, gcTime: 0, staleTime: 0, retry: false, meta: { persist: false },
    queryFn: ({ signal }) => presidentRpc('president_map_detail', { p_org_id: orgId, p_project_id: scope.project_id,
      p_slug: scope.slug, p_lot_id: sheetId! }, signal),
  });
  useEffect(() => { if ((detail.error as { code?: string } | null)?.code === '42501') void refresh(); }, [detail.error, refresh]);
  const locate = (record: DashboardLotRecord) => {
    const next = new URLSearchParams({ recorte: record.entity.parentEntityId ?? (industry ? 'external' : 'all'), espaco: record.lot.id, localizar: record.lot.id });
    navigate({ pathname: presidentPath(scope.slug, 'consulta'), search: next.toString() });
  };
  const locateRequested = selectedId !== null && params.get('localizar') === selectedId;
  useEffect(() => {
    if (!dashboard && locateRequested && !sheetId) planRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [dashboard, locateRequested, selectedId, sheetId]);
  const total = model.overall;
  const detailRecord = sheetId && model.byLot.get(sheetId);
  const data = detail.isSuccess && detail.data.id === sheetId ? detail.data : null;
  const locateId = !dashboard && locateRequested ? selected?.entity.id : undefined;
  const selection = { entityId: selected?.entity.id ?? null, onChange: selectEntity };
  const accent = portal?.module.visual?.accentColor ?? '#193c58';
  const emblem = food ? <GastroEmblem /> : <Icon aria-hidden="true" />;
  return <main className="commercial-dashboard president-dashboard" style={{ '--president-accent': accent } as CSSProperties}>
    <header className="president-top"><Link to="/portal" aria-label="Voltar ao portal"><ArrowLeft /></Link>
      <div className="president-brand"><img src={fenasojaSymbol} alt="" />FENASOJA <b>2028</b></div>
      <span className="president-updated"><Clock3 /> Atualizado às {new Date(updatedAt).toLocaleTimeString('pt-BR')}</span>
      <Link className="president-switch" to={{ pathname: presidentPath(scope.slug, dashboard ? 'consulta' : 'dashboard'), search: location.search }}>
        {dashboard ? <MapPinned /> : <ChartNoAxesColumnIncreasing />}{dashboard ? 'Mapa' : 'Dashboard'}</Link>
    </header>
    <div className="president-body"><div className="president-title"><span className="president-emblem">{emblem}</span><div>
      <p>{dashboard ? 'Dashboard Comercial' : 'Mapa Comercial'}</p><h1>{name}</h1></div></div>
    {dashboard && <SpaceIndicators total={total} emblem={emblem} contexts={contexts} />}
    {industry && <section aria-label="Área externa e pavilhões" className="president-scope-cards">
      <CommercialDashboardScopeCard title="Resumo de ICS" scopeId="all" aggregate={total} selected={group === 'all'} onSelect={() => chooseCard('all')} />
      <CommercialDashboardScopeCard title="Área externa" scopeId="external" segmentId={scope.slug} aggregate={external} selected={group === 'external'} onSelect={() => chooseCard('external')} />
      {model.pavilions.map(p => <CommercialDashboardScopeCard key={p.definition.publicIdentifier} title={p.definition.officialName}
        scopeId={p.entity?.id ?? p.definition.publicIdentifier} pavilionNumber={p.definition.pavilionNumber} aggregate={p}
        selected={group === (p.entity?.id ?? p.definition.publicIdentifier)} onSelect={() => chooseCard(p.entity?.id ?? p.definition.publicIdentifier)} />)}
    </section>}
    <section className="president-panel" ref={scopeRef}>
      <div className="president-scope-title"><div><p>Recorte selecionado</p><h2 key={group} className={group === 'all' ? undefined : 'president-selected-name'}>{groupName}</h2></div>
      <label>{food ? 'Estrutura' : 'Recorte'}<select value={group} onChange={e => selectGroup(e.target.value)}>
        <option value="all">{industry ? 'Resumo de ICS' : 'Toda a comissão'}</option>{industry && <option value="external">Área externa</option>}
        {industry && model.pavilions.filter(p => !p.entity).map(p => <option key={p.definition.publicIdentifier} value={p.definition.publicIdentifier}>{p.definition.officialName}</option>)}
        {contexts.map(ctx => <option key={ctx.id} value={ctx.id}>{contextLabel(ctx)}</option>)}</select></label></div>
      {dashboard && <ScopeProgress summary={aggregate} metric={metric} structures={food ? structures.filter(ctx => group === 'all' || group === ctx.id) : undefined} />}
      <div className={dashboard ? 'president-analysis commercial-dashboard-workspace-analysis' : ''}><div className="president-plan" ref={planRef}>
        {food ? <StructureMap contexts={structures} selected={group} onSelect={selectGroup} lot={selected} centerOnUnit={locateRequested} onViewLot={openSheet} /> : pavilion && !pavilion.totalLots ? <p>Nenhum módulo comercial ativo neste pavilhão.</p> : pavilion
          ? <PresidentPavilionPlan snapshot={pavilion} locateEntityId={locateId} onViewLot={selectEntity} selection={selection} highlightedStatus={hover ?? highlight} />
          : <CommercialMiniMap key={group} scopedInspection locateEntityId={locateId} items={industry && group === 'all' ? external.records : records} title={industry && group === 'all' ? 'Área externa de ICS' : groupName} outlines={outlines}
              onViewLot={selectEntity} selection={selection} highlightedStatus={hover ?? highlight} hideStatusLegend={dashboard} />}
      </div>{dashboard && <aside className="president-chart"><h3>Distribuição comercial</h3>
        {!food && <div className="president-toggle">{(['lots','area'] as const).map(value => <button type="button" key={value}
          aria-pressed={metric === value} onClick={() => setMetric(value)}>{value === 'lots' ? 'Quantidade' : 'Área oficial'}</button>)}</div>}
        <CommercialDashboardLotChart units={food} variant="workspace" compact aggregate={aggregate} metric={metric}
          highlightedStatus={hover ?? highlight} onHoverStatus={setHover} onToggleStatus={s => setHighlight(current => current === s ? null : s)} />
      </aside>}</div>
    </section>
    <section className="president-panel"><div className="president-list-heading"><h2>{food ? 'Unidades de alimentação' : 'Espaços do recorte'}</h2>
      <label className="president-search"><Search /><input type="search" aria-label="Buscar espaço" placeholder="Buscar por nome ou número" value={search} onChange={e => setSearch(e.target.value)} /></label></div>
      {search.trim() && verifiedSearch !== search ? <p role="status">Consultando o recorte…</p> : <><p>{results.length} {food ? 'unidades' : 'espaços'}</p>
        <ul className="president-list">{results.slice(0, limit).map(record => {
          const status = STATUS_CONFIG[phase(record.lot.status)];
          return <li key={record.lot.id}><button aria-current={selectedId === record.lot.id || undefined} onClick={() => openSheet(record.lot.id)}><span><strong>{title(record)}</strong><small>{locationLabel(record)}</small></span>
            <span className="president-status" style={{ color: status.border }}><b aria-hidden="true">{status.symbol}</b> {status.label}</span><ArrowUpRight /></button></li>;
        })}</ul>{results.length > limit && <button className="president-more" onClick={() => setLimit(value => value + 24)}>Mostrar mais espaços</button>}</>}
    </section></div>
    <Dialog open={Boolean(sheetId)} onOpenChange={open => { if (!open) update({ ficha: null }); }}>
      <DialogContent className="president-sheet" onCloseAutoFocus={e => { e.preventDefault(); if (focusOrigin.current instanceof HTMLElement || focusOrigin.current instanceof SVGElement) focusOrigin.current.focus({ preventScroll: true }); }}>
        <DialogTitle>{data && detailRecord ? title(detailRecord) : 'Ficha individual'}</DialogTitle>
        <DialogDescription>{data && detailRecord ? [locationLabel(detailRecord), name].filter(Boolean).join(' · ') : name}</DialogDescription>
        {detail.isPending ? <p role="status">Consultando a ficha…</p> : !data || !detailRecord ? <p role="alert">Ficha indisponível para este recorte.</p> : <>
          <dl><dt>Situação</dt><dd>{STATUS_CONFIG[phase(data.status)].label}</dd>
            <dt>Metragem oficial</dt><dd>{data.area != null ? area(data.area) : 'Sem metragem cadastrada'}</dd>
            <dt>Tabela individual · renovação</dt><dd>{data.renewal == null ? 'Sob consulta' : price(data.renewal)}</dd>
            <dt>Tabela individual · 2ª etapa</dt><dd>{data.second == null ? 'Sob consulta' : price(data.second)}</dd></dl>
          <button className="president-locate" onClick={() => locate(detailRecord)}><MapPinned /> Localizar no mapa</button>
        </>}
      </DialogContent>
    </Dialog>
  </main>;
}
