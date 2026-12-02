import { Ban } from 'lucide-react';
import brand from '@/assets/brand/fenasoja-symbol-144.webp';
import type { CSSProperties } from 'react';
import { COMMERCIAL_MAP_SEGMENTS } from '../data/commercialMapSegments';
import { STATUS_CONFIG } from '../constants';
import type { PublicAreaDefinition } from './publicAreaRegistry';
import { EXTERNAL_LOT_PALETTE, externalLotFrameColor } from '../utils/externalLotPresentation';
import { PUBLIC_NUMBER_STYLES } from './publicLotNumberStyle';

export function PublicMapLegend({ area, hasCessions = false }: { area: PublicAreaDefinition; hasCessions?: boolean }) {
  const segment = COMMERCIAL_MAP_SEGMENTS.find(item => item.id === (area.segmentSlug ?? area.slug));
  const external = (area.kind === 'SEGMENT' && segment?.id === 'exporural')
    || (area.kind === 'SEGMENT_EXTERNAL' && segment?.id === 'industria-comercio-servicos')
    || (area.kind === 'ENTITY_SET' && segment?.id === 'espaco-automovel');
  return <div className="public-map-legend" aria-label="Legenda de disponibilidade"
    style={{ '--segment-color': segment?.palette.edge, '--segment-accent': segment?.palette.accent } as CSSProperties}>
    {segment && <strong className="public-map-segment" key={segment.id}>{segment.name}</strong>}
    <div className="public-map-legend__statuses">
      {hasCessions && <>
        <span><Ban className="public-cession-icon" aria-hidden="true" />Cedido a empresa ou instituição</span>
        <span><img className="public-cession-icon" src={brand} alt="" />Uso Fenasoja</span>
      </>}
      {(['AVAILABLE', 'SOLD', 'BLOCKED'] as const).map(status => {
        const plate = PUBLIC_NUMBER_STYLES[status === 'BLOCKED' ? 'UNAVAILABLE' : status];
        return <span key={status}><i aria-hidden="true" className={external && status !== 'BLOCKED' ? 'is-external-lot' : undefined}
          style={external && status !== 'BLOCKED' ? {
            '--grass': EXTERNAL_LOT_PALETTE.grass, '--grass-light': EXTERNAL_LOT_PALETTE.lightGrass,
            '--frame': externalLotFrameColor(status) ?? 'transparent',
          } as CSSProperties : { background: STATUS_CONFIG[status].color }} />
          {area.lotNumbers && <span className="is-number-plate" aria-hidden="true" data-mark={plate.mark ?? undefined}
            style={{ '--plate-border': plate.border, '--plate-background': plate.background } as CSSProperties} />}
          {STATUS_CONFIG[status].label}</span>;
      })}
    </div>
  </div>;
}
