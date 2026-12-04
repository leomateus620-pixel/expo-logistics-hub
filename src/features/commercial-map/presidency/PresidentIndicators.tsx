import { BadgeCheck, Ban, Clock3, Flag, Handshake, Layers3, LockKeyhole, type LucideIcon } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { buildCommercialMiniMapGeometry, buildCommercialMiniMapViewBox } from '../dashboard/commercialDashboardGeometry';
import type { CommercialStatus } from '../types';
import { OverviewInfo } from '../dashboard/CommercialDashboardOverviewInfo';
import { formatDashboardArea as area, formatDashboardAreaWithCoverage as coveredArea } from '../dashboard/commercialDashboardFormatters';
import { buildDashboardCommercialProgress, formatDashboardCommercialProgress as percent } from '../dashboard/commercialDashboardProgress';
import type { ScopedContext } from './access';
import type { DashboardAggregate } from '../dashboard/commercialDashboardTypes';

const integer = (value: number) => value.toLocaleString('pt-BR');
type Card = { title: string; value: number; kind: string; Icon: LucideIcon; status?: CommercialStatus };

export function SpaceIndicators({ total, emblem, contexts }: { total: DashboardAggregate; emblem: ReactNode; contexts: readonly ScopedContext[] }) {
  const footprints = useMemo(() => {
    const map = buildCommercialMiniMapGeometry([], contexts.map(ctx => ({ id: ctx.id, label: ctx.label, kind: 'support',
      color: '', coordinates: ctx.geometry?.coordinates ?? [] })));
    const counts = new Map<string, Map<string, number>>();
    for (const record of total.records) {
      const id = record.entity.parentEntityId;
      if (!id) continue;
      const group = counts.get(id) ?? new Map<string, number>();
      group.set('total', (group.get('total') ?? 0) + 1);
      group.set(record.lot.status, (group.get(record.lot.status) ?? 0) + 1);
      counts.set(id, group);
    }
    return { viewBox: buildCommercialMiniMapViewBox(map), shapes: map.outlines.map(shape => ({ path: shape.path, id: shape.id, counts: counts.get(shape.id) })) };
  }, [contexts, total]);

  const cards: Card[] = [
    { title: 'Total de espaços', value: total.totalLots, kind: 'total', Icon: Layers3 },
    { title: 'Disponíveis', value: total.availableLots, kind: 'available', Icon: Flag, status: 'AVAILABLE' },
    { title: 'Em andamento', value: total.saleOpenLots, kind: 'open', Icon: Clock3, status: 'SALE_OPEN' },
    { title: 'Vendidos', value: total.soldLots, kind: 'sold', Icon: BadgeCheck, status: 'SOLD' },
  ];
  const other: Card[] = [
    { title: 'Bloqueados', value: total.blockedLots + total.reservedLots + total.negotiationLots, kind: 'blocked', Icon: LockKeyhole },
    { title: 'Cedidos', value: total.byStatus.CEDED.lotCount, kind: 'ceded', Icon: Handshake },
    { title: 'Indisponíveis', value: total.unavailableLots, kind: 'unavailable', Icon: Ban },
  ];
  return <dl className="president-stats" aria-label="Situação dos espaços da comissão">
    {cards.map(({ title, value, kind, Icon, status }) => <div key={kind} className={'president-stat president-stat--' + kind}>
      <dt><span className="president-stat-icon"><Icon aria-hidden="true" /></span>{title}</dt>
      <dd>{integer(value)}</dd>
      {kind === 'total' ? <span className="president-stat-emblem" aria-hidden="true">{emblem}</span>
        : <svg className="president-stat-map" viewBox={footprints.viewBox} aria-hidden="true">
          {footprints.shapes.map(shape => <path key={shape.id} d={shape.path} fill="currentColor" stroke="currentColor"
            vectorEffect="non-scaling-stroke" strokeWidth=".7" fillRule="evenodd"
            fillOpacity={0.06 + 0.8 * ((shape.counts?.get(status!) ?? 0) / (shape.counts?.get('total') ?? 1))} />)}
        </svg>}
    </div>)}
    {other.some(item => item.value > 0) && <div className="president-other-states">
      {other.filter(item => item.value > 0).map(({ title, value, Icon }) => <div key={title}><dt><Icon aria-hidden="true" />{title}</dt><dd>{integer(value)}</dd></div>)}
    </div>}
  </dl>;
}

export function ScopeProgress({ summary, metric, structures }: { summary: DashboardAggregate; metric: 'lots' | 'area'; structures?: ScopedContext[] }) {
  const byArea = metric === 'area';
  const sold = summary.byStatus.SOLD;
  const open = summary.byStatus.SALE_OPEN;
  const progress = buildDashboardCommercialProgress(byArea
    ? { total: summary.totalAreaSqm, sold: sold.areaSqm, saleOpen: open.areaSqm }
    : { total: summary.commercialLots, sold: sold.lotCount, saleOpen: open.lotCount });
  const soldUnknown = byArea && sold.lotCount > 0 && sold.lotCount === sold.areaPendingCount;
  const openUnknown = byArea && open.lotCount > 0 && open.lotCount === open.areaPendingCount;
  const combinedUnknown = (soldUnknown || openUnknown) && sold.areaSqm + open.areaSqm === 0;
  const known = summary.records.flatMap(record => record.officialAreaSqm === null ? [] : [record.officialAreaSqm]);
  const missing = summary.records.length - known.length;
  const totalArea = known.reduce((prev, current) => prev + current, 0);
  const footprints = structures?.flatMap(ctx => ctx.footprint_sqm == null ? [] : [ctx.footprint_sqm]);
  return <div className="president-evolution">
    <section className="president-progress" aria-label="Evolução comercial">
      <div className="president-progress-title"><h3>Evolução comercial</h3>
        <OverviewInfo label="Como calcular a evolução comercial" title="Evolução comercial"
          lead={byArea ? 'Área vendida e em andamento sobre a área comercializável com metragem oficial.' : 'Espaços vendidos e em andamento sobre o total comercializável do recorte.'}
          facts={[[byArea ? 'Área considerada' : 'Espaços considerados', byArea ? area(summary.totalAreaSqm) : integer(summary.commercialLots)]]}
          note="Espaços cedidos e indisponíveis ficam fora do cálculo." />
      </div>
      <strong className="president-progress-value">{percent(combinedUnknown ? null : progress.percentage)}</strong>
      <div className="president-track" aria-hidden="true"><i style={{ width: progress.soldWidth + '%' }} /><i style={{ width: progress.saleOpenWidth + '%' }} /></div>
      {progress.percentage === null ? <p role="status">Sem base elegível</p> : <div className="president-progress-key">
        <span><i />Vendidos <b>{percent(soldUnknown ? null : progress.soldWidth)}</b></span>
        <span><i />Em andamento <b>{percent(openUnknown ? null : progress.saleOpenWidth)}</b></span>
      </div>}
    </section>
    {structures && footprints ? <div className="president-food-area">
      <span>Área das estruturas <OverviewInfo label="Como medir a área das estruturas" title="Área das estruturas de referência"
        lead="Soma das áreas dos polígonos das estruturas selecionadas, pela escala validada da planta. Cada estrutura entra uma vez."
        facts={[['Estruturas com área calculada', footprints.length + ' de ' + structures.length]]}
        note="A metragem comercial de cada ponto depende do cadastro individual." /></span>
      <strong>{footprints.length ? area(footprints.reduce((sum, value) => sum + value, 0)) : 'Metragem pendente'}</strong>
      {footprints.length > 0 && footprints.length < structures.length && <small>Cobertura parcial · {footprints.length} de {structures.length} estruturas.</small>}
    </div> : <section className="president-area-summary" aria-label="Metragem do recorte">
      <dl className="president-area-primary"><div><dt><BadgeCheck />Área vendida</dt>
        <dd>{coveredArea(sold.areaSqm, sold.lotCount, sold.areaPendingCount, summary.commercialLots)}</dd></div>
        <div><dt><Clock3 />Área em andamento</dt>
          <dd>{coveredArea(open.areaSqm, open.lotCount, open.areaPendingCount, summary.commercialLots)}</dd></div></dl>
      <dl className="president-area-secondary"><div><dt>Área oficial total</dt><dd>{coveredArea(totalArea, summary.totalLots, missing, summary.totalLots)}</dd></div>
        <div><dt>Comercializável</dt><dd>{coveredArea(summary.totalAreaSqm, summary.commercialLots, summary.lotsWithoutOfficialArea, summary.commercialLots)}</dd></div></dl>
      {missing > 0 && <small>Cobertura parcial · {missing} espaços sem metragem oficial.</small>}
    </section>}
  </div>;
}
