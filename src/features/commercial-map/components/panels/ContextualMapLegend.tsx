import { memo, useId, useMemo, type CSSProperties, type ReactNode } from 'react';
import { Ban, Check, ChevronDown, FilterX } from 'lucide-react';
import { EXTERNAL_LOT_PALETTE, externalLotFrameColor, isExternalPresentationLot } from '../../utils/externalLotPresentation';
import { COMMERCIAL_PHASES, STATUS_CONFIG } from '../../constants';
import { useCommercialMapStore } from '../../state/useCommercialMapStore';
import { toCommercialPhase } from '../../types';
import {
  deriveContextualMapSummary,
  resolveContextualMapScope,
  type ContextualAreaTotal,
  type ContextualMapScopeInput,
} from '../../utils/contextualMapSummary';
import type { CommercialPavilionModulePlan } from '../../utils/commercialPavilionModules';
import './contextual-map-legend.css';

const area = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const count = new Intl.NumberFormat('pt-BR');

export interface ContextualMapLegendProps extends ContextualMapScopeInput {
  matchingEntityIds?: ReadonlySet<string>;
  filtersActive?: boolean;
  compact?: boolean;
  className?: string;
  showHeading?: boolean;
  parkAction?: ReactNode;
}

/** Uses the official plan cells, including irregular footprints, only as a small overview. */
function PavilionPlanThumbnail({ plan }: { plan: CommercialPavilionModulePlan }) {
  const rects = [plan.boundary, ...plan.corridors, ...plan.supportSpaces, ...plan.cells];
  const extent = rects.reduce((bounds, rect) => ({
    minX: Math.min(bounds.minX, rect.centerX - rect.width / 2),
    minZ: Math.min(bounds.minZ, rect.centerZ - rect.depth / 2),
    maxX: Math.max(bounds.maxX, rect.centerX + rect.width / 2),
    maxZ: Math.max(bounds.maxZ, rect.centerZ + rect.depth / 2),
  }), { minX: 0, minZ: 0, maxX: 1, maxZ: 1 });
  const viewBox = [extent.minX - 0.03, extent.minZ - 0.03, extent.maxX - extent.minX + 0.06, extent.maxZ - extent.minZ + 0.06].join(' ');
  return (
    <svg className="commercial-context-plan" viewBox={viewBox} role="img" aria-label="Esquema dos módulos e corredores do pavilhão">
      <rect x={plan.boundary.centerX - plan.boundary.width / 2} y={plan.boundary.centerZ - plan.boundary.depth / 2} width={plan.boundary.width} height={plan.boundary.depth} fill="#e3e8e2" />
      {plan.corridors.map((rect) => <rect key={rect.id} x={rect.centerX - rect.width / 2} y={rect.centerZ - rect.depth / 2} width={rect.width} height={rect.depth} fill="#fbfcf8" />)}
      {plan.cells.map((cell) => cell.shape ? (
        <polygon key={cell.id} points={cell.shape.footprint.map(([x, z]) => `${x},${z}`).join(' ')} fill={plan.colorCue} stroke="#ffffff" strokeWidth="0.002" />
      ) : (
        <rect key={cell.id} x={cell.centerX - cell.width / 2} y={cell.centerZ - cell.depth / 2} width={cell.width} height={cell.depth} fill={plan.colorCue} stroke="#ffffff" strokeWidth="0.002" />
      ))}
      {plan.supportSpaces.map((rect) => <rect key={rect.id} x={rect.centerX - rect.width / 2} y={rect.centerZ - rect.depth / 2} width={rect.width} height={rect.depth} fill="#7a817b" />)}
    </svg>
  );
}

function OfficialArea({ label, value }: { label: string; value: ContextualAreaTotal }) {
  return <div>
    <dt>{label}</dt>
    <dd>{value.squareMeters === null ? 'Área não informada' : `${area.format(value.squareMeters)} m²`}</dd>
    {value.squareMeters !== null && value.missingCount > 0 && <small>Parcial · {value.informedCount} de {value.informedCount + value.missingCount} lotes com área</small>}
  </div>;
}

export const ContextualMapLegend = memo(function ContextualMapLegend({
  entities,
  lots,
  interiorEntity = null,
  activeSegmentId = null,
  scopeTitle,
  matchingEntityIds,
  filtersActive = false,
  compact = false,
  className = '',
  showHeading = true,
  parkAction,
}: ContextualMapLegendProps) {
  const headingId = useId();
  const statusFilters = useCommercialMapStore((state) => state.statusFilters);
  const toggleStatus = useCommercialMapStore((state) => state.toggleStatus);
  const clearStatuses = useCommercialMapStore((state) => state.clearStatuses);
  const scope = useMemo(() => resolveContextualMapScope({
    entities, lots, interiorEntity, activeSegmentId, scopeTitle,
  }), [entities, lots, interiorEntity, activeSegmentId, scopeTitle]);
  const summary = useMemo(() => deriveContextualMapSummary(scope, {
    statusFilters, matchingEntityIds, filtersActive,
  }), [scope, statusFilters, matchingEntityIds, filtersActive]);
  const showCommercialArea = scope.kind !== 'segment' || activeSegmentId !== 'gastronomia';
  const presentation = useMemo(() => {
    const byId = new Map(scope.entities.map(entity => [entity.id, entity]));
    const external = scope.kind === 'interior' ? 0 : scope.lots.filter(lot => {
      const entity = byId.get(lot.entityId);
      return entity && isExternalPresentationLot(entity, lot);
    }).length;
    return { external: external > 0, mixed: external > 0 && external < scope.lots.length };
  }, [scope]);
  const statuses = <>
    <div className="commercial-context-status-heading">
      <span>Situação dos {scope.unit}</span>
      {statusFilters.length > 0 && (
        <button type="button" onClick={clearStatuses} aria-label="Limpar filtro de situação comercial">
          <FilterX aria-hidden="true" /><span>Limpar situação</span>
        </button>
      )}
    </div>
    <div className="commercial-context-statuses" role="group" aria-label="Filtrar por situação comercial">
      {COMMERCIAL_PHASES.filter(status => status !== 'CEDED' || summary.byStatus.CEDED > 0).map((status) => {
        const config = STATUS_CONFIG[status];
        const selected = statusFilters.some((candidate) => toCommercialPhase(candidate) === status);
        return <button
          key={status}
          type="button"
          className={selected ? 'is-selected' : ''}
          aria-pressed={selected}
          aria-label={`${config.label}: ${summary.byStatus[status]} ${scope.unit}`}
          onClick={() => toggleStatus(status)}
          style={{ '--status-color': config.color, '--status-border': config.border, '--status-surface': config.surface } as CSSProperties}
        >
          {(!presentation.external || presentation.mixed || status === 'BLOCKED') && <i aria-hidden="true" />}
          {presentation.external && status !== 'BLOCKED' && <i aria-hidden="true" className={`external-lot-swatch ${status === 'CEDED' ? 'is-ceded' : ''}`} style={{
            '--grass': EXTERNAL_LOT_PALETTE.grass, '--grass-light': EXTERNAL_LOT_PALETTE.lightGrass,
            '--frame': externalLotFrameColor(status) ?? 'transparent', '--check': EXTERNAL_LOT_PALETTE.check,
          } as CSSProperties}>{status === 'CEDED' && <Ban />}{status === 'SOLD' && <Check strokeWidth={3} />}</i>}
          <span>{status === 'CEDED' ? 'Espaços cedidos' : config.label}</span><strong>{count.format(summary.byStatus[status])}</strong>
        </button>;
      })}
    </div>
    {presentation.external && <p className="commercial-context-note">Lotes externos: gramado com borda e linhas amarelas na venda em aberto; azuis e confirmação nos vendidos. O símbolo vermelho identifica cessões a empresas ou instituições. A marca identifica o uso Fenasoja.{presentation.mixed && ' Nos módulos internos e demais espaços, a cor preenche a superfície.'}</p>}
    {scope.kind === 'interior' && scope.totalCount === 0 && <p className="commercial-context-note">Nenhum lote interno cadastrado neste local.</p>}
  </>;

  return <section
    className={`commercial-context-legend${compact ? ' is-compact' : ''} ${className}`.trim()}
    aria-label={`Legenda de ${scope.title}`}
    data-context-kind={scope.kind}
  >
    {showHeading && <header className="commercial-context-heading"><span>{scope.kind === 'interior' ? 'Interior' : scope.kind === 'segment' ? 'Segmento' : 'Mapa completo'}</span><h3 id={headingId}>{scope.title}</h3></header>}
    <div className="commercial-context-summary">
      {!compact && scope.plan && <PavilionPlanThumbnail plan={scope.plan} />}
      <div>
        <p><strong>{count.format(scope.totalCount)}</strong><span>{scope.unit} no {scope.kind === 'interior' ? 'interior' : scope.kind === 'segment' ? 'segmento' : 'parque'}</span></p>
        {summary.hasFilters && <small role="status">{count.format(summary.filteredCount)} de {count.format(scope.totalCount)} {scope.unit} correspondem aos filtros</small>}
        {scope.plan && !compact && <small>Identificação 01–{String(scope.plan.cells.length).padStart(2, '0')}</small>}
      </div>
    </div>
    {scope.kind === 'park' && parkAction && <div className="commercial-context-park-action">{parkAction}</div>}
     {statusFilters.length > 0 && <p className="commercial-context-filter-note">Filtro: {[...new Set(statusFilters.map(toCommercialPhase))].map((status) => STATUS_CONFIG[status].label).join(', ')}</p>}
    {compact ? <details className="commercial-context-expand"><summary>Situações e legenda<ChevronDown aria-hidden="true" /></summary>{statuses}</details> : statuses}
    {showCommercialArea && !compact && <dl className="commercial-context-primary-area"><OfficialArea label="Área oficial dos lotes no escopo" value={summary.officialArea} /></dl>}
    {showCommercialArea && <details className="commercial-context-expand" key={`${scope.kind}:${interiorEntity?.id ?? activeSegmentId ?? 'park'}`}>
      <summary>Áreas e informações<ChevronDown aria-hidden="true" /></summary>
      {compact && scope.plan && <PavilionPlanThumbnail plan={scope.plan} />}
      <dl className="commercial-context-areas">
        {compact && <OfficialArea label="Área oficial dos lotes no escopo" value={summary.officialArea} />}
        <OfficialArea label="Área oficial dos lotes disponíveis" value={summary.availableOfficialArea} />
        {scope.unregisteredModuleCount > 0 && <div><dt>Módulos sem situação cadastrada</dt><dd>{count.format(scope.unregisteredModuleCount)}</dd></div>}
        {scope.nonCommercialCount > 0 && <div><dt>{scope.plan ? 'Apoios não comerciais' : 'Estruturas não comerciais'}</dt><dd>{count.format(scope.nonCommercialCount)}</dd></div>}
        {scope.plan && <>
          <div><dt>Área total do pavilhão</dt><dd>{area.format(scope.plan.stats.totalAreaSquareMeters)} m²</dd></div>
          <div><dt>Área modular total</dt><dd>{area.format(scope.plan.stats.moduleAreaSquareMeters)} m²</dd></div>
          {scope.plan.stats.nominalModuleAreaSquareMeters !== undefined && <div><dt>Soma geométrica nominal</dt><dd>{area.format(scope.plan.stats.nominalModuleAreaSquareMeters)} m²</dd></div>}
          {scope.plan.stats.exhibitionAreaSquareMeters !== undefined && <div><dt>Área de exposição</dt><dd>{area.format(scope.plan.stats.exhibitionAreaSquareMeters)} m²</dd></div>}
          {scope.plan.stats.sourceDeclaredModuleCount !== undefined && <div><dt>Módulos declarados no croqui</dt><dd>{scope.plan.stats.sourceDeclaredModuleCount}</dd></div>}
        </>}
      </dl>
      {scope.plan && <>
        <p className="commercial-context-note">{scope.plan.stats.category}. As áreas do pavilhão e dos módulos têm bases distintas e não são somadas.</p>
        {scope.plan.supportSpaces.map((space) => <p className="commercial-context-note" key={space.id}>{space.label} · apoio não comercial</p>)}
        {scope.plan.documentDiscrepancies.map((note) => <p className="commercial-context-note" key={note}>Divergência documental: {note}</p>)}
      </>}
    </details>}
  </section>;
});
