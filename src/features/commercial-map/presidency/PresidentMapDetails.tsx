import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, X } from 'lucide-react';
import { STATUS_CONFIG } from '../constants';
import { formatDashboardArea, formatDashboardCurrency } from '../dashboard/commercialDashboardFormatters';
import { useCommercialMapStore } from '../state/useCommercialMapStore';
import { toCommercialPhase, type CommercialLot, type MapEntity } from '../types';
import { resolveCommercialPavilionDefinition } from '../utils/commercialPavilions';
import { presidentRpc } from './access';
import type { PresidentOwner } from './usePresidentInventory';
import './map-details.css';

export function PresidentMapDetails({ owner, entity, lot, childrenLots, revision, embedded, locate }: {
  owner: PresidentOwner; entity: MapEntity; lot?: CommercialLot; childrenLots?: CommercialLot[];
  revision?: string | null; embedded?: boolean; locate: (id: string) => void;
}) {
  const { userId, orgId, scope } = owner;
  const client = useQueryClient();
  const detail = useQuery({ queryKey: ['president-detail',userId,orgId,scope.project_id,scope.commission_id,scope.slug,revision,lot?.id],
    enabled: Boolean(lot), queryFn: ({ signal }) => presidentRpc('president_map_detail', { p_org_id: orgId,
      p_project_id: scope.project_id, p_slug: scope.slug, p_lot_id: lot!.id }, signal),
    staleTime: 0, gcTime: 0, retry: false, refetchInterval: 60_000, meta: { persist: false } });
  useEffect(() => {
    if ((detail.error as { code?: string } | null)?.code === '42501') {
      void client.invalidateQueries({ queryKey: ['president-scopes',userId,orgId] });
      void client.invalidateQueries({ queryKey: ['president-inventory',userId,orgId,scope.project_id,scope.commission_id] });
    }
  }, [detail.error, client, userId, orgId, scope]);
  const row = detail.isSuccess && detail.data.id === lot?.id ? detail.data : null;
  const inside = entity.classification === 'PAVILION' && scope.slug === 'industria-comercio-servicos' && resolveCommercialPavilionDefinition(entity);
  const state = useCommercialMapStore.getState;
  return <aside className={'president-map-details' + (embedded ? ' is-embedded' : ' commercial-map-panel commercial-map-details-panel')} aria-label="Ficha do mapa">
    <header><h2>{lot?.displayName || entity.name || entity.publicIdentifier}</h2>
      <button aria-label="Fechar ficha" onClick={() => embedded ? state().setSelectedModuleId(null) : state().setSelectedEntityId(null)}><X /></button></header>
    {lot ? row ? <dl>
      <dt>Situação</dt><dd>{STATUS_CONFIG[row.status === 'UNAVAILABLE' ? row.status : toCommercialPhase(row.status)].label}</dd>
      <dt>Metragem oficial</dt><dd>{row.area == null ? 'Sem metragem cadastrada' : formatDashboardArea(row.area)}</dd>
      <dt>Tabela individual · renovação</dt><dd>{row.renewal == null ? 'Sob consulta' : formatDashboardCurrency(row.renewal)}</dd>
      <dt>Tabela individual · 2ª etapa</dt><dd>{row.second == null ? 'Sob consulta' : formatDashboardCurrency(row.second)}</dd>
    </dl> : <p role="status">{detail.isError ? 'Ficha indisponível para este recorte.' : 'Consultando a ficha…'}</p> : <>
      {inside && <button onClick={() => state().enterInterior(entity.id)}><Building2 />Entrar no pavilhão</button>}
      {childrenLots?.map(child => <button key={child.id} onClick={() => locate(child.entityId)}>{child.displayName || child.publicIdentifier}</button>)}
    </>}
  </aside>;
}
