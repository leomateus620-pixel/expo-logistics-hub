import { classifyCommercialMapFailure } from '../queries/commercialMapRetryPolicy';
import { captureCommercialMapStageRecorder, getCommercialMapBootSnapshot, measureCommercialMapStage, markCommercialMapStage } from '../utils/performanceDiagnostics';
import { createCommercialMapRouteDataObservation } from '../utils/routeDataObservation';
import { commercialMapQueryOptions, FULL_COMMERCIAL_MAP_SCOPE } from '../queries/commercialMapQuery';
export { commercialMapQueryKey, FULL_COMMERCIAL_MAP_SCOPE } from '../queries/commercialMapQuery';
export { presentCommercialMapData } from '../utils/presentCommercialMapData';
import { useEffect, useMemo, useRef, useState } from 'react';
import { replaceEqualDeep, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCapabilities } from '@/hooks/useCapabilities';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { fetchSaleLogoUrls } from '../sales/saleLogo';
import { applyLotBuyerSummary, markLotBuyerIdentityUnavailable } from '../utils/lotBuyerSummary';
import { toast } from 'sonner';
import {
  applyExporuralReference,
  bootstrapOfficialReference,
  createCommercialLot,
  signedReferenceUrl,
  fetchLotBuyerSummary,
  fetchLotActivity,
  fetchLotSaleHistory,
  fetchLotContractVersions,
  fetchLotContractHistory,
  mergeCommercialLots,
  publishCommercialMap,
  registerLotSale,
  reserveLot,
  saveMapCalibration,
  saveGeometryRevision,
  setCommercialLotAvailability,
  setMapLayerLock,
  setMapEntityVerification,
  splitCommercialLot,
  startLotNegotiation,
  uploadMapReference,
  uploadLotContract,
  updateLotContractMetadata,
  updateCommercialLot,
} from '../services/commercialMapService';
import { useCommercialMapStore } from '../state/useCommercialMapStore';
import type {
  CommercialLot,
  CommercialMapQueryScope,
  MapEntity,
  MapPermissions,
} from '../types';
import {
  buildEntityExplorerFacets,
  buildEntityExplorerIndex,
  filterAndSortEntityExplorerItems,
  normalizeExplorerText,
  type EntityExplorerFacets,
  type EntityExplorerItem,
  type EntityExplorerItemCache,
} from '../utils/entityExplorer';
import { resolveMapPermissions } from '../utils/permissions';
import { resolveContextualMapScope } from '../utils/contextualMapSummary';
import { foodPointsByStructure, getCommercialMapSegment } from '../data/commercialMapSegments';
import { LOT_CONTRACT_HISTORY_KEY, refreshLotContractHistory, scheduleCommercialMapRefresh } from '../queries/commercialMapRefresh';
import { applyPackageComponentStatus } from '../utils/commercialPackage';

const MAP_ERROR_MESSAGES: Record<string, string> = {
  MAP_PERMISSION_DENIED: 'Você não possui permissão para concluir esta operação.',
  SALE_CHANGED: 'A venda deste ponto mudou. Atualize a ficha antes de tentar novamente.',
  SALE_NOT_SIGNED: 'Confirme a assinatura da venda antes de editar o contrato do ponto.',
  CONTRACT_CHANGED: 'O contrato foi atualizado por outra pessoa. Atualize a ficha antes de tentar novamente.',
  CONTRACT_OBJECT_NOT_FOUND: 'O armazenamento não confirmou o arquivo. Tente novamente.',
  GEOMETRY_VERSION_CONFLICT: 'A geometria foi alterada por outra pessoa. Recarregue o mapa antes de tentar novamente.',
  LOT_VERSION_CONFLICT: 'O cadastro do lote foi alterado por outra pessoa. Recarregue os dados antes de tentar novamente.',
  INVALID_POLYGON: 'O desenho gerou um polígono inválido. Corrija o traçado antes de salvar.',
  MAP_GEOMETRY_OVERLAP: 'A geometria invade a área de outro lote comercial.',
  MAP_LAYER_LOCKED: 'A camada está bloqueada. Desbloqueie-a antes de alterar geometrias.',
  VALIDATED_CALIBRATION_REQUIRED: 'Valide a calibração mais recente antes de aprovar ou publicar o mapa.',
  OFFICIAL_AREA_REQUIRED_FOR_VERIFICATION: 'Valide a área oficial deste lote antes de aprová-lo.',
  UNVERIFIED_MAP_ENTITIES: 'Todas as entidades ativas precisam estar verificadas antes da publicação.',
  LOT_HAS_ACTIVE_COMMERCIAL_FLOW: 'Conclua ou cancele a reserva/negociação antes de reorganizar este lote.',
  LOT_HAS_LINKED_RECORDS: 'Este lote possui reserva, negociação ou contrato ativo e não pode ser reorganizado.',
  INVALID_SPLIT_TOPOLOGY: 'A linha divisória não preserva integralmente a geometria original.',
  LOTS_NOT_ADJACENT_OR_INVALID_MERGE: 'Os lotes não compartilham um limite compatível para mesclagem.',
  DUPLICATE_CHILD_IDENTIFIER: 'Os lotes resultantes precisam de identificadores diferentes.',
  MAP_PROJECT_ALREADY_EXISTS: 'Já existe um projeto cartográfico ativo para esta organização.',
  VALIDATED_AREA_REQUIRED_FOR_SQM_PRICE: 'Valide a área oficial antes de usar preço por metro quadrado.',
  MINIMUM_PRICE_ABOVE_ASKING_PRICE: 'O preço mínimo não pode superar o valor solicitado.',
  EXPORURAL_LOT_OVERLAP: 'A revisão foi bloqueada porque dois lotes Exporural se sobrepõem.',
  EXPORURAL_LOT_ROAD_OVERLAP: 'A revisão foi bloqueada porque um lote invade uma rua da Exporural.',
  EXPORURAL_PROTECTED_STRUCTURE_OVERLAP: 'A revisão foi bloqueada para preservar Floriculturas, Cozinha da Soja ou Mirante.',
  EXPORURAL_AREA_TOLERANCE_EXCEEDED: 'A diferença entre área oficial e calculada excede a tolerância cadastral.',
  EXPORURAL_MANUAL_ENTITY_CONFLICT: 'Há uma entidade manual no mesmo identificador. A migração foi interrompida sem alterar dados.',
  EXPORURAL_LEGACY_SEMEAR_REQUIRES_MANUAL_LINEAGE: 'O Espaço Semear legado possui vínculos comerciais e exige migração manual de linhagem.',
  LOT_NOT_AVAILABLE: 'Este lote não está mais disponível para reserva.',
  LOT_NOT_NEGOTIABLE: 'A situação atual do lote não permite iniciar uma negociação.',
  LOT_CANNOT_BE_SOLD: 'A situação atual do lote não permite registrar a venda.',
  LOT_STATUS_TRANSITION_FORBIDDEN: 'Conclua o fluxo comercial ativo antes de alterar a disponibilidade.',
  LOT_ACTIVE_COMMERCIAL_FLOW_FORBIDS_AVAILABILITY_CHANGE: 'Conclua ou cancele a reserva, negociação ou venda antes de alterar a disponibilidade.',
  INVALID_AVAILABILITY_STATUS: 'Selecione uma situação operacional válida para o módulo.',
  lot_reservations_one_active_per_lot: 'Outra reserva ativa já foi registrada para este lote.',
  lot_sales_one_confirmed_per_lot: 'Este lote já possui uma venda confirmada.',
  MAP_SEGMENT_CONFIGURATION_UNAVAILABLE: 'A configuração segura deste segmento ainda não está disponível.',
  MAP_SEGMENT_EMPTY: 'Nenhuma entidade classificada foi encontrada para este segmento.',
  MAP_SEGMENT_GEOMETRY_INCOMPLETE: 'O segmento possui entidades sem geometria vigente e foi bloqueado por segurança.',
  MAP_SEGMENT_INVENTORY_MISMATCH: 'O inventário persistido diverge do perímetro aprovado e foi bloqueado por segurança.',
};

export function mapErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String(error.message) : '';
  const translated = Object.entries(MAP_ERROR_MESSAGES).find(([code]) => message.includes(code));
  if (translated) return translated[1];
  if (/failed to fetch|network|load failed/i.test(message)) return 'A conexão foi interrompida. Seus dados locais foram preservados; tente novamente.';
  return message || 'Não foi possível concluir a operação.';
}

export function useMapPermissions(): MapPermissions {
  const { myRole } = useCurrentOrg();
  const { capSet } = useCapabilities();
  return resolveMapPermissions(myRole, capSet);
}

export function useCommercialMap(scope: CommercialMapQueryScope = FULL_COMMERCIAL_MAP_SCOPE) {
  const { orgId } = useCurrentOrg();
  const { user } = useAuth();
  const initializeLayers = useCommercialMapStore((state) => state.initializeLayers);
  const setReferenceOpacity = useCommercialMapStore((state) => state.setReferenceOpacity);
  const activeScopeKey = useCommercialMapStore((state) => state.activeScopeKey);
  const syncedCalibration = useRef<string | null>(null);
  const scopeKey = scope.mode === 'commission'
    ? `commission:${scope.commissionId}:${scope.segmentId}`
    : 'full-map';
  const queryClient = useQueryClient();
  const options = commercialMapQueryOptions(user?.id, orgId, scope);
  const identity = JSON.stringify(options.queryKey); // internal comparison only
  const bootStartedAt = getCommercialMapBootSnapshot().startedAt;
  const routeData = useRef<{ identity: string; client: typeof queryClient; bootStartedAt: number;
    observation: ReturnType<typeof createCommercialMapRouteDataObservation> }>(undefined);
  if (options.enabled && (routeData.current?.identity !== identity || routeData.current.client !== queryClient
    || routeData.current.bootStartedAt !== bootStartedAt)) {
    routeData.current = { identity, client: queryClient, bootStartedAt, observation: createCommercialMapRouteDataObservation(
      queryClient.getQueryState(options.queryKey), captureCommercialMapStageRecorder(),
    ) };
  }
  // Mapa completo: a verificação leve de versão (useCommercialMapRevision) decide
  // quando recarregar; o intervalo longo é só uma rede de segurança.
  const fullScope = scope.mode !== 'commission';
  const query = useQuery({
    ...options,
    refetchOnWindowFocus: !fullScope,
    refetchOnReconnect: true,
    refetchInterval: fullScope ? 30 * 60_000 : 10 * 60_000,
  });
  if (options.enabled) routeData.current?.observation.observe(query.data !== undefined, query.isError);

  useEffect(() => {
    if (query.data) markCommercialMapStage('essential-data:cached');
  }, [query.data]);

  useEffect(() => {
    // CommercialMapPage activates (and resets) the store scope after hooks are
    // registered. Wait for that activation before hydrating persisted layer
    // visibility so cached queries cannot be reset back to "all visible".
    if (activeScopeKey === scopeKey && query.data?.layers) {
      initializeLayers(query.data.layers);
    }
  }, [activeScopeKey, initializeLayers, query.data?.layers, scopeKey]);

  useEffect(() => {
    const calibration = query.data?.calibration;
    if (!calibration) return;
    const calibrationKey = `${calibration.id}:${calibration.version}`;
    if (syncedCalibration.current === calibrationKey) return;
    syncedCalibration.current = calibrationKey;
    setReferenceOpacity(calibration.opacity);
  }, [query.data?.calibration, setReferenceOpacity]);

  const referenceNeeded = useCommercialMapStore((state) => state.referenceVisible
    || state.activePanel === 'calibration' || state.workspaceMode === 'edit' || state.workspaceMode === 'create');
  const calibration = query.data?.calibration;
  const reference = useQuery({
    queryKey: ['commercial-map', 'reference', user?.id, orgId, scopeKey, calibration?.id, calibration?.version, calibration?.referenceImagePath],
    queryFn: () => measureCommercialMapStage('reference-signing', () => signedReferenceUrl(calibration ?? null)),
    enabled: scope.mode === 'full' && Boolean(user && orgId && referenceNeeded && calibration?.referenceImagePath && !calibration.referenceImagePath.startsWith('/')),
    staleTime: 50 * 60_000,
    meta: { persist: false },
  });
  // Complementos fora do caminho crítico: o inventário aparece sem esperar por eles.
  const projectId = query.data?.source === 'database' ? query.data.project?.id ?? null : null;
  const buyers = useQuery({
    queryKey: ['commercial-map', 'lot-buyers', user?.id, orgId, projectId, query.dataUpdatedAt],
    queryFn: ({ signal }) => measureCommercialMapStage('lot-buyers', () => fetchLotBuyerSummary(projectId!, signal)),
    enabled: Boolean(user && orgId && projectId),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
    retry: 1,
    meta: { persist: false },
  });
  const logos = useQuery({
    queryKey: ['commercial-map', 'sale-logos', user?.id, orgId, projectId],
    queryFn: () => measureCommercialMapStage('sale-logos', () => fetchSaleLogoUrls({ projectId: projectId! })),
    enabled: Boolean(user && orgId && projectId),
    staleTime: 10 * 60_000,
    placeholderData: (previous) => previous,
    meta: { persist: false },
  });
  // Buyer and logo requests can return identical rows in a new response.
  // Share only equal rows in the current authorized project.
  const previousLots = useMemo<{ value?: CommercialLot[] }>(() => ({}), [identity, projectId]);
  const data = useMemo(() => {
    if (classifyCommercialMapFailure(query.error) === 'denied') return undefined;
    if (!query.data) return query.data;
    const base = reference.data?.referenceImageUrl ? { ...query.data, calibration: reference.data } : query.data;
    if (!projectId) return base;
    const buyerRows = buyers.data;
    const buyerFailed = buyers.isError && !buyerRows;
    const logoUrls = logos.data ?? {};
    const enrichedLots = buyerRows || buyerFailed || logos.data
      ? base.lots.map((lot) => {
        let next = buyerRows ? applyLotBuyerSummary(lot, buyerRows.get(lot.id)) : buyerFailed ? markLotBuyerIdentityUnavailable(lot) : lot;
        const logo = next.status === 'SOLD' ? logoUrls[next.id] ?? null : null;
        if (logo !== (next.saleLogoUrl ?? null)) next = { ...next, saleLogoUrl: logo };
        return next;
      }) : base.lots;
    const lots = replaceEqualDeep(previousLots.value ?? base.lots, applyPackageComponentStatus(enrichedLots));
    previousLots.value = lots;
    return lots === base.lots ? base : { ...base, lots };
  }, [query.data, query.error, reference.data, projectId, buyers.data, buyers.isError, logos.data, previousLots]);
  return { ...query, data };
}

export interface MapEntityFilterResult {
  appliedSearch: string;
  entities: MapEntity[];
  items: EntityExplorerItem[];
  matchingEntityIds: ReadonlySet<string>;
  hasActiveCriteria: boolean;
  totalCount: number;
  filteredCount: number;
  facets: EntityExplorerFacets;
}

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedValue(value), delay);
    return () => window.clearTimeout(timeout);
  }, [delay, value]);

  return debouncedValue;
}

export function useMapEntityFilter(entities: MapEntity[], lots: CommercialLot[]): MapEntityFilterResult {
  const search = useCommercialMapStore((state) => state.search);
  const statusFilters = useCommercialMapStore((state) => state.statusFilters);
  const classificationFilters = useCommercialMapStore((state) => state.classificationFilters);
  const locationFilter = useCommercialMapStore((state) => state.locationFilter);
  const verificationFilters = useCommercialMapStore((state) => state.verificationFilters);
  const sortOrder = useCommercialMapStore((state) => state.sortOrder);
  const layerVisibility = useCommercialMapStore((state) => state.layerVisibility);
  const activeSegmentId = useCommercialMapStore((state) => state.activeSegmentId);
  const interiorEntityId = useCommercialMapStore((state) => state.interiorEntityId);
  const activeSegment = getCommercialMapSegment(activeSegmentId);
  const debouncedSearch = useDebouncedValue(search, 140);
  const itemCache = useMemo<EntityExplorerItemCache>(() => new WeakMap(), []);
  const indexedItems = useMemo(() => buildEntityExplorerIndex(entities, lots, itemCache), [entities, lots, itemCache]);
  const itemsById = useMemo(() => new Map(indexedItems.map((item) => [item.entity.id, item])), [indexedItems]);
  const foodStructures = useMemo(() => foodPointsByStructure(entities, lots), [entities, lots]);
  const visibleItems = useMemo(
    () => indexedItems.filter((item) => layerVisibility[item.entity.layerId] !== false),
    [indexedItems, layerVisibility],
  );
  const interiorScope = useMemo(() => {
    const interiorEntity = entities.find((entity) => entity.id === interiorEntityId);
    return interiorEntity ? resolveContextualMapScope({ entities, lots, interiorEntity }) : null;
  }, [entities, lots, interiorEntityId]);
  const segmentItems = useMemo(
    () => interiorScope
      ? visibleItems.filter((item) => interiorScope.entityIds.has(item.entity.id))
      : activeSegment?.behavior.interaction === 'filter-and-focus'
        ? visibleItems.filter((item) => item.segment?.id === activeSegmentId
          || (activeSegmentId === 'gastronomia' && foodStructures.has(item.entity.id)))
        : visibleItems,
    [activeSegment?.behavior.interaction, activeSegmentId, foodStructures, interiorScope, visibleItems],
  );
  const facets = useMemo(() => buildEntityExplorerFacets(segmentItems), [segmentItems]);

  const stableResult = useMemo(() => {
    const matches = filterAndSortEntityExplorerItems(segmentItems, {
      query: debouncedSearch,
      statusFilters,
      classificationFilters,
      locationFilter,
      verificationFilters,
      sortOrder,
    });
    const searching = Boolean(normalizeExplorerText(debouncedSearch));
    const explorerItems = new Map<string, EntityExplorerItem>();
    const sceneEntities = new Map<string, MapEntity>();
    const matchingEntityIds = new Set<string>();
    for (const item of matches) {
      const parentId = item.entity.parentEntityId;
      const target = item.entity.classification === 'FOOD_POINT'
        ? (parentId && foodStructures.get(parentId)?.some(({ entity }) => entity.id === item.entity.id)
          ? itemsById.get(parentId) : null)
        : item;
      if (!target) continue;
      const result = searching ? item : target;
      explorerItems.set(result.entity.id, result);
      sceneEntities.set(target.entity.id, target.entity);
      matchingEntityIds.add(item.entity.id);
      matchingEntityIds.add(target.entity.id);
    }

    return {
      appliedSearch: debouncedSearch,
      entities: [...sceneEntities.values()],
      items: [...explorerItems.values()],
      matchingEntityIds,
      hasActiveCriteria: Boolean(
        searching
        || statusFilters.length
        || classificationFilters.length
        || locationFilter
        || verificationFilters.length
        || (!interiorScope && activeSegmentId)
      ),
      totalCount: interiorScope ? segmentItems.length : visibleItems.length,
      filteredCount: explorerItems.size,
      facets,
    };
  }, [activeSegmentId, classificationFilters, debouncedSearch, facets, foodStructures, interiorScope, itemsById, locationFilter, segmentItems, sortOrder, statusFilters, verificationFilters, visibleItems.length]);

  return stableResult;
}

export function useFilteredMapEntities(entities: MapEntity[], lots: CommercialLot[]) {
  return useMapEntityFilter(entities, lots).entities;
}

export function useMapMutations() {
  const queryClient = useQueryClient();
  const { orgId } = useCurrentOrg();
  const invalidate = () => scheduleCommercialMapRefresh(queryClient);
  const errorMessage = mapErrorMessage;

  const bootstrap = useMutation({
    mutationFn: () => bootstrapOfficialReference(orgId!),
    onSuccess: async () => {
      await invalidate();
      toast.success('Cartografia oficial 2026 sincronizada como rascunho auditável.');
    },
    onError: (error) => toast.error('Falha ao iniciar a base cartográfica', { description: errorMessage(error) }),
  });
  const exporuralSync = useMutation({
    mutationFn: () => applyExporuralReference(orgId!),
    onSuccess: async (result) => {
      await invalidate();
      toast.success('Exporural 2026.4 persistida e versionada.', {
        description: `${result.lotsValidated} lotes validados; snapshot de rollback registrado.`,
      });
    },
    onError: (error) => toast.error('A revisão Exporural não foi aplicada', { description: errorMessage(error) }),
  });
  const geometry = useMutation({
    mutationFn: saveGeometryRevision,
    onSuccess: async () => {
      await invalidate();
      toast.success('Nova revisão geométrica salva.');
    },
    onError: (error) => toast.error('A geometria não foi salva', { description: errorMessage(error) }),
  });
  const lotCreation = useMutation({
    mutationFn: createCommercialLot,
    onSuccess: async () => {
      await invalidate();
      toast.success('Lote criado como geometria auditável.');
    },
    onError: (error) => toast.error('O lote não foi criado', { description: errorMessage(error) }),
  });
  const calibration = useMutation({
    mutationFn: saveMapCalibration,
    onSuccess: async () => {
      await invalidate();
      toast.success('Nova versão de calibração salva.');
    },
    onError: (error) => toast.error('A calibração não foi salva', { description: errorMessage(error) }),
  });
  const split = useMutation({
    mutationFn: splitCommercialLot,
    onSuccess: async () => {
      await invalidate();
      toast.success('Lote dividido com linhagem e auditoria preservadas.');
    },
    onError: (error) => toast.error('O lote não foi dividido', { description: errorMessage(error) }),
  });
  const lotUpdate = useMutation({
    mutationFn: updateCommercialLot,
    onSuccess: async () => {
      await invalidate();
      toast.success('Cadastro e preço do lote atualizados com auditoria.');
    },
    onError: (error) => toast.error('O lote não foi atualizado', { description: errorMessage(error) }),
  });
  const lotAvailability = useMutation({
    mutationFn: setCommercialLotAvailability,
    onSuccess: async () => {
      await invalidate();
      toast.success('Disponibilidade comercial do módulo atualizada.');
    },
    onError: (error) => toast.error('A disponibilidade não foi alterada', { description: errorMessage(error) }),
  });
  const layerLock = useMutation({
    mutationFn: setMapLayerLock,
    onSuccess: async () => {
      await invalidate();
      toast.success('Bloqueio da camada atualizado.');
    },
    onError: (error) => toast.error('A camada não foi alterada', { description: errorMessage(error) }),
  });
  const verification = useMutation({
    mutationFn: setMapEntityVerification,
    onSuccess: async () => {
      await invalidate();
      toast.success('Estado de verificação atualizado.');
    },
    onError: (error) => toast.error('A verificação não foi alterada', { description: errorMessage(error) }),
  });
  const publish = useMutation({
    mutationFn: publishCommercialMap,
    onSuccess: async () => {
      await invalidate();
      toast.success('Nova versão do mapa publicada para a equipe.');
    },
    onError: (error) => toast.error('O mapa não foi publicado', { description: errorMessage(error) }),
  });
  const merge = useMutation({
    mutationFn: mergeCommercialLots,
    onSuccess: async () => {
      await invalidate();
      toast.success('Lotes mesclados com linhagem e auditoria preservadas.');
    },
    onError: (error) => toast.error('Os lotes não foram mesclados', { description: errorMessage(error) }),
  });
  const referenceUpload = useMutation({
    mutationFn: uploadMapReference,
    onError: (error) => toast.error('Falha no envio da referência', { description: errorMessage(error) }),
  });
  const reservation = useMutation({
    mutationFn: reserveLot,
    onSuccess: async () => {
      await invalidate();
      toast.success('Reserva confirmada e registrada no histórico.');
    },
    onError: (error) => toast.error('Não foi possível reservar o lote', { description: errorMessage(error) }),
  });
  const negotiation = useMutation({
    mutationFn: startLotNegotiation,
    onSuccess: async () => {
      await invalidate();
      toast.success('Negociação iniciada e registrada no histórico.');
    },
    onError: (error) => toast.error('Não foi possível iniciar a negociação', { description: errorMessage(error) }),
  });
  const sale = useMutation({
    mutationFn: registerLotSale,
    onSuccess: async () => {
      await invalidate();
      toast.success('Venda em aberto registrada no mapa comercial.', { description: 'O espaço ficará amarelo até a confirmação da assinatura do contrato.' });
    },
    onError: (error) => toast.error('A venda não foi registrada', { description: errorMessage(error) }),
  });
  const contract = useMutation({
    mutationFn: uploadLotContract,
    onSuccess: async (_data, variables) => {
      await Promise.all([
        refreshLotContractHistory(queryClient),
        queryClient.invalidateQueries({ queryKey: ['commercial-sale-order-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['commercial-sale-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['commercial-map', 'contracts', variables.lotId] }),
        queryClient.invalidateQueries({ queryKey: ['commercial-map', 'activity', variables.lotId] }),
      ]);
      toast.success('Contrato armazenado com acesso privado.');
    },
    onError: (error) => toast.error('Falha no envio do contrato', { description: errorMessage(error) }),
  });

  const contractMetadata = useMutation({
    mutationFn: updateLotContractMetadata,
    onSuccess: async (_data, { lotId }) => {
      await Promise.all([
        refreshLotContractHistory(queryClient),
        queryClient.invalidateQueries({ queryKey: ['commercial-sale-order-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['commercial-map', 'contracts', lotId] }),
        queryClient.invalidateQueries({ queryKey: ['commercial-map', 'activity', lotId] }),
      ]);
      toast.success('Dados do contrato atualizados.');
    },
  });

  return { bootstrap, exporuralSync, geometry, lotCreation, lotUpdate, lotAvailability, layerLock, verification, publish, calibration, split, merge, referenceUpload, reservation, negotiation, sale, contract, contractMetadata };
}

export function useLotContractHistory(lotId: string | null, enabled = true) {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  return useQuery({
    queryKey: [...LOT_CONTRACT_HISTORY_KEY, lotId, orgId, user?.id],
    queryFn: ({ signal }) => fetchLotContractHistory(lotId!, signal),
    enabled: Boolean(lotId && enabled && orgId && user?.id && !lotId.startsWith('reference:')),
    staleTime: 15_000,
  });
}

export function useLotActivity(lotId: string | null) {
  return useQuery({
    queryKey: ['commercial-map', 'activity', lotId],
    queryFn: () => fetchLotActivity(lotId!),
    enabled: Boolean(lotId && !lotId.startsWith('reference:')),
    staleTime: 15_000,
  });
}

export function useLotSaleHistory(lotId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['commercial-map', 'sale-history', lotId],
    queryFn: () => fetchLotSaleHistory(lotId as string),
    enabled: Boolean(lotId && enabled && !lotId.startsWith('reference:')),
    staleTime: 30_000,
  });
}

export function useLotContractVersions(lotId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['commercial-map', 'contracts', lotId],
    queryFn: () => fetchLotContractVersions(lotId!),
    enabled: Boolean(lotId && enabled && !lotId.startsWith('reference:')),
    staleTime: 4 * 60_000,
  });
}
