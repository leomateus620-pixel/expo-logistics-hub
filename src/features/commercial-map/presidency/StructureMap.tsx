import { useMemo, useState } from 'react';
import { Focus, MapPin, Minus, Plus } from 'lucide-react';
import { MAP_REFERENCE_HEIGHT, MAP_REFERENCE_WIDTH } from '../constants';
import { safeLotAnchor } from '../utils/soldLotPresentation';
import type { DashboardLotRecord } from '../dashboard/commercialDashboardTypes';
import { contextLabel } from './inventory';
import type { ScopedContext } from './access';
import parkView from './parque-vista-superior.jpg';

const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));
function percentPosition([x, z]: readonly number[]) {
  return { x: (x / MAP_REFERENCE_WIDTH + 0.5) * 100, y: (z / MAP_REFERENCE_HEIGHT + 0.5) * 100 };
}

export function StructureMap({ contexts, selected, onSelect, lot, centerOnUnit, onViewLot }: {
  contexts: ScopedContext[]; selected: string; onSelect: (id: string) => void;
  lot?: DashboardLotRecord; centerOnUnit: boolean; onViewLot: (id: string) => void;
}) {
  const markers = useMemo(() => contexts.flatMap(ctx => {
    const anchor = safeLotAnchor(ctx.geometry?.coordinates ?? []);
    return anchor ? [{ id: ctx.id, name: contextLabel(ctx), ...percentPosition(anchor.point) }] : [];
  }), [contexts]);
  const active = markers.find(marker => marker.id === selected);
  const lotAnchor = lot?.entity.metadata.gastronomyMarkerPosition;
  const point = Array.isArray(lotAnchor) && lotAnchor.length === 2 ? lotAnchor : lot && safeLotAnchor(lot.entity.geometry.coordinates)?.point;
  const ownPosition = point ? percentPosition(point) : null;
  const unit = lot && (ownPosition ?? active);
  const [manual, setManual] = useState<{ scope: string; zoom: number } | null>(null);
  const zoom = manual?.scope === selected ? manual.zoom : active ? 2.2 : 1;
  const center = (centerOnUnit && unit ? unit : active) ?? { x: 50, y: 50 };
  const left = clamp(center.x * zoom - 50, 100 * (zoom - 1));
  const top = clamp(center.y * zoom - 50, 100 * (zoom - 1));
  const reposition = ({ x, y }: { x: number; y: number }) => ({ left: (x * zoom - left) + '%', top: (y * zoom - top) + '%' });
  return <section aria-label="Estruturas de alimentação no parque">
    <div className="president-park-tools"><span><MapPin />{markers.length} estruturas na planta</span>
      <div><button type="button" onClick={() => { setManual({ scope: 'all', zoom: 1 }); onSelect('all'); }} aria-label="Enquadrar parque inteiro"><Focus /></button>
        <button type="button" disabled={zoom <= 1} onClick={() => setManual({ scope: selected, zoom: Math.max(1, zoom - 1) })} aria-label="Diminuir zoom da planta"><Minus /></button>
        <button type="button" disabled={zoom >= 4} onClick={() => setManual({ scope: selected, zoom: Math.min(4, zoom + 1) })} aria-label="Aumentar zoom da planta"><Plus /></button></div>
    </div>
    <div className="president-park">
      <img className="president-park-base" alt="Vista superior da maquete do parque Fenasoja" src={parkView} draggable={false}
        style={{ width: (100 * zoom) + '%', left: -left + '%', top: -top + '%' }} />
      {markers.filter(marker => {
        const x = marker.x * zoom - left, y = marker.y * zoom - top;
        return x >= 0 && x <= 100 && y >= 0 && y <= 100;
      }).map(marker => <button type="button" className="president-park-marker" key={marker.id} aria-label={marker.name}
        aria-pressed={marker.id === selected} title={marker.name} style={reposition(marker)}
        onClick={() => { setManual(null); onSelect(marker.id); }}>
        <img src="/maps/gastronomy-marker.webp" alt="" /><span className="president-marker-caption">{marker.name}</span>
      </button>)}
      {lot && unit && <button type="button" className="president-unit-marker" style={reposition(unit)} onClick={() => onViewLot(lot.lot.id)}>
        <MapPin />{lot.lot.displayName}</button>}
    </div>
    {lot && <p className="president-park-caption">{ownPosition ? 'Localização da unidade' : 'Estrutura de referência da unidade'} · {lot.lot.displayName}</p>}
  </section>;
}
