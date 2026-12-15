import type { Destination, Screen } from './transport';
import catalog from '../../../supabase/functions/_shared/fenasoja-ai/catalog.json';
import { selectedLotHint } from './host';

const sectors = new Map([
  ...catalog.maps.map((m) => [m.segment, m.path] as const),
  ['gastronomia', '/comissoes/gastronomia/mapa-comercial'],
]);
const param = (key: string, id?: string) => (id ? '?' + key + '=' + encodeURIComponent(id) : '');
export function destinationPath(d: Destination): string | null {
  if (d.kind === 'portal') return '/portal';
  if (d.kind === 'venue') return '/eventos-restaurante-arena';
  if (d.kind === 'finance')
    return d.year === 2026 || d.year === 2028
      ? '/comissoes/financeiro-gerencial/dashboard?edicao=' + d.year
      : null;
  if (d.kind === 'agenda') {
    if (d.month) {
      if (d.event || d.unit || !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(d.month)) return null;
      return '/cronograma-eventos?view=completed&completedMonth=' + d.month;
    }
    const route = d.unit ? catalog.units.find((u) => u.slug === d.unit)?.agenda : '/cronograma-eventos';
    return route ? route + param('event', d.event) : null;
  }
  if (d.kind === 'module') {
    const unit = catalog.units.find((u) => u.slug === d.slug);
    if (!unit) return null;
    if (d.pending)
      return d.slug === 'logistica' && d.menu === 'checklist' && d.year === 2028
        ? '/comissoes/logistica/checklist?pendentes=1'
        : null;
    if (d.menu === 'home') return unit.home;
    const local =
      (unit.workspace && ['equipe', 'documentos', 'tarefas'].includes(d.menu)) ||
      (unit.slug === 'soja-store' && d.menu === 'estoque') ||
      (unit.slug === 'soy-summit' && d.menu === 'centro-civico-3d');
    if (!local && !catalog.modules.some((m) => m.slug === d.slug && m.menus.includes(d.menu))) return null;
    return '/comissoes/' + unit.slug + '/' + d.menu;
  }
  if (d.kind !== 'map' || (d.segment && !sectors.has(d.segment)) || (d.president && !d.segment)) return null;
  const params = new URLSearchParams();
  if (d.president && d.segment) params.set('presidencia', d.segment);
  if (d.lot) params.set('lote', d.lot);
  else if (d.dashboard) params.set('painel', 'dashboard');
  const path = !d.dashboard && !d.president && d.segment ? sectors.get(d.segment) : '/mapa-comercial';
  return path ? path + (params.size ? '?' + params : '') : null;
}
export function screenFor(path: string, search: string): Screen {
  const params = new URLSearchParams(search);
  const slug = path.match(/^\/comissoes\/([^/]+)/)?.[1] ?? params.get('presidencia');
  const unit = catalog.units.find((u) => u.slug === slug || (u.map && u.map === slug))?.slug;
  const year = Number(params.get('edicao') ?? params.get('timelineYear') ?? params.get('ano'));
  const cycle = year === 2028 || year === 2026 ? year : undefined;
  const lot = path.includes('mapa-comercial') ? selectedLotHint() : undefined;
  return unit || lot || cycle ? { unit, lot, cycle } : undefined;
}
