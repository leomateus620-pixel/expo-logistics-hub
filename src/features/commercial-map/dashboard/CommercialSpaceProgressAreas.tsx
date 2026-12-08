import { COMMERCIAL_MAP_SEGMENT_IDS } from '../data/commercialMapSegments';
import { buildDashboardCommercialProgress, formatDashboardCommercialProgress } from './commercialDashboardProgress';
import type { CommercialDashboardSnapshot } from './commercialDashboardTypes';
import rural from './assets/evolucao-exporural.png';
import industry from './assets/evolucao-industria.png';
import pavilions from './assets/evolucao-pavilhoes.png';
import gastronomy from './assets/evolucao-gastronomia.png';
import automotive from './assets/evolucao-automovel.png';

export type SpaceProgressScopes = Pick<CommercialDashboardSnapshot, 'segments' | 'internal'>;

const areas = [
  { id: 'rural', label: 'Exporural', icon: rural, segment: COMMERCIAL_MAP_SEGMENT_IDS.exporural },
  { id: 'industry', label: 'Indústria, Comércio e Serviços', icon: industry, segment: COMMERCIAL_MAP_SEGMENT_IDS.industry },
  { id: 'pavilions', label: 'Pavilhões', icon: pavilions, segment: null },
  { id: 'gastronomy', label: 'Gastronomia', icon: gastronomy, segment: COMMERCIAL_MAP_SEGMENT_IDS.gastronomy },
  { id: 'automotive', label: 'Espaço do Automóvel', icon: automotive, segment: COMMERCIAL_MAP_SEGMENT_IDS.automotive },
] as const;

export function CommercialSpaceProgressAreas({ scopes }: { scopes: SpaceProgressScopes }) {
  return <ul className="commercial-dashboard-overview-progress__areas" aria-label="Vendas por área e pavilhões">
    {areas.map(({ id, label, icon, segment }) => {
      const aggregate = segment === null ? scopes.internal : scopes.segments.find((scope) => scope.segmentId === segment);
      const progress = aggregate && buildDashboardCommercialProgress({
        total: aggregate.commercialLots,
        sold: aggregate.soldLots,
        saleOpen: aggregate.saleOpenLots,
      });
      return <li key={id} data-area={id} className="commercial-dashboard-overview-progress__area">
        <img src={icon} alt="" decoding="async" width="68" height="48" />
        <span className="commercial-dashboard-overview-progress__area-name">{label}</span>
        <strong className="commercial-dashboard-overview-progress__area-value">
          {formatDashboardCommercialProgress(progress?.percentage ?? null)}
        </strong>
      </li>;
    })}
  </ul>;
}
