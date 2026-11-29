import { OFFICIAL_REFERENCE_DATA as map } from '../../src/features/commercial-map/data/officialReference2026';
import { resolveCommercialMapSegment } from '../../src/features/commercial-map/data/commercialMapSegments';
import { isExternalPresentationLot } from '../../src/features/commercial-map/utils/externalLotPresentation';
import type { TimelineData, Sector } from '../../src/features/commercial-map/timeline/timeline';

export function syntheticHistory(): TimelineData {
  const entities = new Map(map.entities.map((e) => [e.id, e]));
  const born = '2026-10-01T09:00:00-03:00',
    at = (d: number) => '2026-11-' + String(d).padStart(2, '0') + 'T11:00:00-03:00';
  const rows = map.lots.flatMap((l) => {
    const e = entities.get(l.entityId)!;
    if (!isExternalPresentationLot(e, l)) return [];
    return [{ l, e, sector: resolveCommercialMapSegment(e, l)!.id as Sector }];
  });
  const data: TimelineData = {
    asOf: at(12),
    firstAt: at(1),
    undatedSales: 1,
    unverifiedCompletions: 1,
    lots: rows.map(({ l, sector }) => ({
      id: l.id,
      sector,
      born,
      retired: null,
      current: 'AVAILABLE',
      conflict: false,
    })),
    states: rows.slice(0, -1).map(({ l }) => ({ lot: l.id, status: 'AVAILABLE', at: born })),
    events: [],
    shapes: rows.map(({ l, e }) => ({
      lot: l.id,
      since: born,
      until: null,
      rings: e.geometry.coordinates,
      height: e.geometry.elevation + Math.max(0.04, e.geometry.extrusionHeight),
    })),
  };
  function order(
    sector: Sector,
    start: number,
    n: number,
    order: string,
    company: string,
    name: string,
    open: number,
    sign: number,
  ) {
    for (const lot of data.lots.filter((l) => l.sector === sector).slice(start, start + n)) {
      data.events.push({ lot: lot.id, order, company, name, kind: 'open', at: at(open) });
      data.states.push({ lot: lot.id, status: 'SALE_OPEN', at: at(open) });
      if (sign) {
        for (const kind of ['signed', 'completed'] as const)
          data.events.push({ lot: lot.id, order, company, name, kind, at: at(sign) });
        data.states.push({ lot: lot.id, status: 'SOLD', at: at(sign) });
      }
      lot.current = sign ? 'SOLD' : 'SALE_OPEN';
    }
  }
  order('espaco-automovel', 1, 2, 'order-a', 'company-a', 'Oficina Horizonte', 1, 3);
  order('exporural', 4, 4, 'order-b', 'company-b', 'Campo do Sul', 6, 10);
  order('exporural', 11, 1, 'order-c', 'company-c', 'Moinho Aurora', 8, 10);
  order('industria-comercio-servicos', 2, 2, 'order-d', 'company-d', 'Indústria Araucária', 11, 12);
  data.states.sort((a, b) => a.at.localeCompare(b.at));
  data.events.sort((a, b) => a.at.localeCompare(b.at));
  return data;
}
