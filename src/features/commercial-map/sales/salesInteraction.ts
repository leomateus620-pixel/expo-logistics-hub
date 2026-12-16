import { toast } from '@/hooks/use-toast';
import type { CommercialLot, CommercialStatus, MapEntity } from '../types';
import { isSellableLot, toSalesEntry } from './salesEntry';
import { useSalesStore } from './useSalesSelection';

const reasonLabels: Record<string, string> = {
  CONTRATO_ATIVO: 'Existe um contrato vigente neste espaço.',
  VENDA_ATIVA: 'Este espaço já tem uma venda.',
  NEGOCIACAO_ATIVA: 'Existe uma negociação ativa.',
  RESERVA_ATIVA: 'Existe uma reserva ativa.',
  SEM_AREA_OFICIAL: 'A área oficial ainda não foi cadastrada.',
  SEM_PRECO_2028: 'O preço oficial ainda não foi definido.',
  ESPACO_CEDIDO: 'Este espaço foi cedido.',
  INCLUIDO_NO_PACOTE: 'Selecione o pacote que inclui este espaço.',
  CONCILIACAO_PENDENTE: 'O pacote aguarda conciliação.',
  BLOQUEIO_COMERCIAL_EXPLICITO: 'O espaço está bloqueado para venda.',
  ARQUIVADO: 'Este espaço foi arquivado.',
};

function explainUnavailable(id?: string | null, status?: CommercialStatus | null) {
  const { eligibleLotIds, eligibilityFailed, ineligibleReasons } = useSalesStore.getState();
  const reason = id && ineligibleReasons.get(id);
  const description = eligibilityFailed ? 'Não foi possível consultar a disponibilidade. Reabra Vendas para tentar novamente.'
    : !eligibleLotIds ? 'Consultando a disponibilidade. Aguarde e selecione novamente.'
    : status === 'SOLD' || status === 'SALE_OPEN' ? reasonLabels.VENDA_ATIVA
    : status === 'CEDED' ? reasonLabels.ESPACO_CEDIDO
    : (reason && reasonLabels[reason]) || 'Confira a situação comercial nos detalhes do espaço.';
  toast({ title: 'Espaço não selecionado', description });
  return true;
}

/**
 * Despachante único do clique em modo Vendas. Retorna `true` quando o clique
 * foi consumido pelo carrinho — nesse caso o mapa NÃO deve selecionar a
 * entidade nem abrir o painel de detalhes padrão.
 */
export function dispatchSalesLotClick(
  lot: CommercialLot | null | undefined,
  context?: string | null,
  entity?: MapEntity | null,
  parent?: MapEntity | null,
): boolean {
  const state = useSalesStore.getState();
  if (!state.salesModeActive) return false;
  if (!isSellableLot(lot, state.eligibleLotIds)) return explainUnavailable(lot?.id, lot?.status);
  state.toggleLot(toSalesEntry(lot as CommercialLot, context, entity, parent));
  return true;
}

export function isSalesModeActive(): boolean {
  return useSalesStore.getState().salesModeActive;
}

export interface SalesModuleClickTarget {
  status?: CommercialStatus | null;
  lotId: string | null;
  publicIdentifier: string | null;
  displayName?: string | null;
  context?: string | null;
  number?: string | null;
  area?: string | null;
  location?: string | null;
}

/**
 * Clique de módulo interno do pavilhão em modo Vendas: alterna diretamente no
 * carrinho, sem passar pelo card do módulo.
 */
export function dispatchSalesModuleClick(target: SalesModuleClickTarget | null | undefined): boolean {
  const state = useSalesStore.getState();
  if (!state.salesModeActive) return false;
  const lotId = target?.lotId ?? null;
  if (!lotId || target?.status === 'CEDED' || target?.status === 'SOLD' || target?.status === 'SALE_OPEN' || !state.eligibleLotIds?.has(lotId)) return explainUnavailable(lotId, target?.status);
  const publicIdentifier = target?.publicIdentifier ?? lotId;
  state.toggleLot({
    lotId,
    publicIdentifier,
    displayName: target?.displayName || publicIdentifier,
    context: target?.context ?? null,
    title: target?.number ? `Módulo ${target.number}` : target?.displayName || publicIdentifier,
    location: target?.location ?? null,
    area: target?.area ?? null,
  });
  return true;
}
