// Load styles from the route itself. Production builds can omit the re-export barrel.
import '@/styles/commission-agenda.css';
import '@/styles/commission-workspace-refinement.css';
import '@/styles/commission-workspace-agenda.css';
import '@/styles/commission-workspace-forms.css';

import { VolunteerTeamById } from '@/features/volunteers/VolunteerTeam';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from '@/lib/app-router';
import { CalendarPlus, LayoutDashboard, MapPinned, Building2, ArrowUpRight } from 'lucide-react';
import { SOY_SUMMIT_ROUTE } from '@/config/soy-summit';
import { useCapabilities } from '@/hooks/useCapabilities';
import { getCommissionMapPortal } from '@/modules/commissions/commissionMapPortalRegistry';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { useCommissionPeople } from '@/hooks/useCommissionPeople';
import { useAgendaPermissions } from '@/hooks/useAgendaPermissions';
import { useCronogramaRelationOptions } from '@/components/cronograma-eventos/useCronogramaRelationOptions';
import { useUnitAgenda } from '@/hooks/useUnitAgenda';
import { useUnitDocuments } from '@/hooks/useUnitDocuments';
import { toast } from '@/hooks/use-toast';
import { cronogramaSaveEvent, cronogramaSaveSuccessMessage, type CronogramaRestaurantForwarding } from '@/lib/cronograma-rpc';
import CommissionLayout from '@/components/commissions/CommissionLayout';
import PageTransition from '@/components/PageTransition';
import type { CommissionMenuItem, CommissionModule } from '@/modules/commissions/commissionRegistry';
import type { OfficialUnitEntry } from '@/modules/commissions/officialCommissionCatalog';
import {
  CommissionAgendaPage,
  CommissionDocumentsPage,
  CommissionOverviewPage,
  CommissionTasksPage,
  CommissionWorkspaceShell,
  WORKSPACE_SECTION_PATHS,
  buildWorkspaceNavigation,
  resolveWorkspaceSection,
  toCommissionUnitViewModel,
  type AgendaEventViewModel,
  type AgendaLoadState,
  type CommissionAgendaPageHandle,
  type DocumentViewModel,
  type PersonSummary,
} from '@/features/commission-agenda';
import { draftToSaveEventPayload, validateDraft } from '@/features/commission-agenda/lib/event-draft';
import type { AgendaEventDraft } from '@/features/commission-agenda/components/EventFormShell';
import { SojaStoreWorkspaceRoute } from '@/features/soja-store/components/SojaStoreWorkspaceRoute';
import { SojaStoreRouteNotice } from '@/features/soja-store/components/SojaStoreRouteNotice';
import { StoreFailure, StoreHeading } from '@/features/soja-store/components/StoreElements';
import { useSojaStoreAccess } from '@/features/soja-store/hooks/useSojaStoreAccess';
import { buildSojaStoreMenu, SOJA_STORE_IMPORTS_PATH, SOJA_STORE_SECTION_PATHS, SOJA_STORE_UNIT, SOJA_STORE_WORKSPACE_PATHS, type SojaStoreSection } from '@/features/soja-store/navigation';
import '@/features/soja-store/components/store-summary.css';

const SojaStoreSummary = lazy(() => import('@/features/soja-store/components/SojaStoreSummary')
  .then(({ SojaStoreSummary }) => ({ default: SojaStoreSummary })));

interface CommissionWorkspacePageProps {
  module: CommissionModule;
  entry: OfficialUnitEntry;
}

function OverviewContent({ store, children }: { store: boolean; children: ReactNode }) {
  return store ? <div className="ss-overview-stack">{children}</div> : <>{children}</>;
}

export default function CommissionWorkspacePage({ module, entry }: CommissionWorkspacePageProps) {
  const { orgId } = useCurrentOrg();
  const { byUnit, isLoading: peopleLoading } = useCommissionPeople();
  const location = useLocation();
  const navigate = useNavigate();
  const { moduleSlug } = useParams();
  const agendaRef = useRef<CommissionAgendaPageHandle>(null);
  const handledEventId = useRef<string | null>(null);
  const workspaceState = location.state as { openEventId?: string; fromOverview?: boolean; focusEventId?: string } | null;
  const [pendingCreate, setPendingCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const submissionPending = useRef(false);
  const permissions = useAgendaPermissions();
  const relations = useCronogramaRelationOptions();

  const isSojaStore = entry.id === SOJA_STORE_UNIT;
  const currentBasePath = moduleSlug ? `/comissoes/${moduleSlug}` : module.basePath;
  const section = resolveWorkspaceSection(location.pathname, currentBasePath, isSojaStore ? SOJA_STORE_WORKSPACE_PATHS : undefined);
  const storeSection = isSojaStore && Object.prototype.hasOwnProperty.call(SOJA_STORE_WORKSPACE_PATHS, section);

  const {
    commissionId,
    commissionIdBySlug,
    commissionSlug,
    unitOptions,
    byCanonicalId,
    events,
    metrics,
    identityLoading,
    identityError,
    isLoading: agendaLoading,
    isError,
    refetch,
    invalidate,
    cacheSavedEvent,
  } = useUnitAgenda(entry.id);
  const storeAccess = useSojaStoreAccess(isSojaStore ? commissionIdBySlug : null);

  const unit = useMemo(
    () => toCommissionUnitViewModel({ module: { ...module, basePath: currentBasePath }, entry, people: byUnit.get(entry.id) }),
    [module, entry, byUnit, currentBasePath],
  );

  const eventTitles = useMemo(() => {
    const map: Record<string, string> = {};
    for (const event of events) map[event.id] = event.title;
    return map;
  }, [events]);

  const {
    documents,
    isLoading: documentsLoading,
    isError: documentsError,
    refetch: refetchDocuments,
    upload,
    remove: removeDocument,
    openDocument,
  } = useUnitDocuments(commissionId, { eventTitles });

  const peopleOptions = useMemo<PersonSummary[]>(() => {
    const map = new Map<string, PersonSummary>();
    const directory = new Map(relations.units.flatMap(area => area.responsibles.map(person => [person.personId ?? person.userId ?? person.id, person] as const)));
    for (const option of relations.responsibleOptions) {
      const personId = option.id.startsWith('person:') ? option.id.slice(7) : undefined;
      const id = personId ?? option.id;
      const person = directory.get(id);
      map.set(id, { id, personId, name: option.label, role: option.description ?? option.hint,
        unitLabel: option.context, userId: person?.userId ?? (!personId && !id.startsWith('legacy:') ? id : null),
        photoUrl: person?.photoUrl, legacyPhoto: person?.legacyPhoto });
    }
    for (const event of events) {
      for (const person of event.people ?? []) if (!map.has(person.id)) map.set(person.id, person);
    }
    return Array.from(map.values());
  }, [relations.units, relations.responsibleOptions, events]);

  const mayManageDocuments = permissions.canCreateInUnit(commissionId);

  const state: AgendaLoadState = isError ? 'error' : agendaLoading || peopleLoading ? 'loading' : 'ready';
  const canCreate = permissions.canCreateInUnit(commissionId) && !identityError;

  const navigation = useMemo(
    () => buildWorkspaceNavigation(currentBasePath, {
      agenda: metrics.total || events.length,
      team: unit.leads.length + unit.members.length,
      documents: documents.length,
    }),
    [currentBasePath, metrics.total, events.length, unit.leads.length, unit.members.length, documents.length],
  );

  const { hasCapability } = useCapabilities();
  const mapPortal = entry.mapPortalSlug ? getCommissionMapPortal(entry.mapPortalSlug) : undefined;
  const sidebarItems = useMemo<CommissionMenuItem[]>(() => {
    const items: CommissionMenuItem[] = navigation.map((item) => ({
      label: item.label,
      path: WORKSPACE_SECTION_PATHS[item.id],
      description: `${item.label} da frente.`,
      icon: item.icon,
    })).concat(
      mapPortal && hasCapability(mapPortal.capability)
        ? [{ label: 'Mapa Comercial', path: mapPortal.mapPath, description: 'Mapa comercial do segmento.', icon: MapPinned }]
        : [],
      entry.id === 'soy-summit'
        ? [{ label: 'Centro Cívico 3D', path: SOY_SUMMIT_ROUTE, description: 'Visita ao Centro Cívico e contagem do Soy Summit 2027.', icon: Building2 }]
        : [],
    );
    return isSojaStore ? buildSojaStoreMenu(items, storeAccess.isError ? undefined : storeAccess.data) : items;
  }, [navigation, mapPortal, hasCapability, entry.id, isSojaStore, storeAccess.data, storeAccess.isError]);

  const agendaPath = `${currentBasePath}/${WORKSPACE_SECTION_PATHS.agenda}`;
  const overviewPath = `${currentBasePath}/${WORKSPACE_SECTION_PATHS.overview}`;
  const documentsPath = `${currentBasePath}/${WORKSPACE_SECTION_PATHS.documents}`;

  const requestCreate = useCallback(() => {
    if (!canCreate || submissionPending.current) return;
    if (section === 'agenda' && agendaRef.current) {
      agendaRef.current.openCreate();
      return;
    }
    setPendingCreate(true);
    navigate(agendaPath);
  }, [section, navigate, agendaPath, canCreate]);

  useEffect(() => {
    if (!pendingCreate || section !== 'agenda') return;
    const frame = window.requestAnimationFrame(() => {
      agendaRef.current?.openCreate();
      setPendingCreate(false);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pendingCreate, section]);

  const openEventInAgenda = useCallback(
    (event: AgendaEventViewModel) => {
      if (section === 'agenda' && agendaRef.current) {
        agendaRef.current.openEvent(event);
        return;
      }
      navigate(`${agendaPath}?event=${encodeURIComponent(event.id)}`, { state: { fromOverview: true } });
    },
    [section, navigate, agendaPath],
  );

  const openEventId = new URLSearchParams(location.search).get('event') ?? workspaceState?.openEventId;
  useEffect(() => {
    if (!openEventId || section !== 'agenda') {
      handledEventId.current = null;
      return;
    }
    if (state !== 'ready' || handledEventId.current === openEventId) return;
    const target = events.find((event) => event.id === openEventId);
    const frame = window.requestAnimationFrame(() => {
      if (!target) return;
      handledEventId.current = openEventId;
      agendaRef.current?.openEvent(target);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openEventId, section, state, events]);

  useEffect(() => {
    if (section !== 'overview' || !workspaceState?.focusEventId || state !== 'ready') return;
    const eventId = workspaceState.focusEventId;
    const frame = window.requestAnimationFrame(() => {
      const opener = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-agenda-event]'))
        .find((button) => button.dataset.agendaEvent === eventId);
      (opener ?? document.getElementById('overview-next-events'))?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [section, state, workspaceState?.focusEventId]);

  const closeEvent = () => {
    if (!openEventId) return;
    if (workspaceState?.fromOverview) {
      navigate(overviewPath, { replace: true, state: { focusEventId: openEventId } });
      return;
    }
    const params = new URLSearchParams(location.search);
    params.delete('event');
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  };

  const retry = () => void refetch();

  const submitEvent = useCallback(
    async (draft: AgendaEventDraft, editing: AgendaEventViewModel | null) => {
      if (submissionPending.current) return false;
      if (!orgId || !commissionId || !commissionSlug) {
        toast({ title: 'Não foi possível salvar', description: identityError ?? 'Unidade institucional não identificada nesta organização.', variant: 'destructive' });
        return false;
      }
      const problem = validateDraft(draft);
      if (problem) {
        toast({ title: 'Revise o formulário', description: problem, variant: 'destructive' });
        return false;
      }

      if (editing ? !permissions.canEditEvent(editing.id) : !canCreate) {
        throw new Error('Você não tem permissão para salvar eventos nesta unidade. Solicite a revisão do seu vínculo institucional.');
      }
      submissionPending.current = true;
      setSaving(true);
      try {
        const payload = draftToSaveEventPayload(draft, {
          orgId,
          owner: { commissionId, slug: commissionSlug, name: unit.name },
          editing,
          resolveUnit: (canonicalId) => byCanonicalId.get(canonicalId),
          resolvePerson: (personId) => peopleOptions.find((person) => person.id === personId),
        });

        const saved = (await cronogramaSaveEvent(payload, editing?.lockVersion)) as { id?: string; restaurant_forwarding?: CronogramaRestaurantForwarding | null } | null;
        handledEventId.current = null;
        cacheSavedEvent(saved);
        await invalidate();
        toast({
          title: editing ? 'Evento atualizado' : 'Evento criado',
          description: cronogramaSaveSuccessMessage({ restaurantForwarding: saved?.restaurant_forwarding }, 'Disponível na agenda da sua comissão e na Agenda Fenasoja.'),
        });
        if (saved?.id) navigate(`${agendaPath}?event=${encodeURIComponent(saved.id)}`, { replace: true });
        return true;
      } catch (error) {
        toast({
          title: 'Falha ao salvar o evento',
          description: error instanceof Error ? error.message : 'Tente novamente.',
          variant: 'destructive',
        });
        throw error;
      } finally {
        submissionPending.current = false;
        setSaving(false);
      }
    },
    [orgId, commissionId, commissionSlug, unit.name, byCanonicalId, peopleOptions, invalidate, cacheSavedEvent, identityError, permissions, canCreate, navigate, agendaPath],
  );

  const chooseDocument = useCallback((event?: AgendaEventViewModel) => {
    if (!mayManageDocuments || (event && !permissions.canEditEvent(event.id))) {
      toast({ title: 'Sem permissão', description: 'Somente responsáveis da frente podem publicar documentos.', variant: 'destructive' });
      return;
    }
    const input = window.document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        await upload({ file, eventId: event?.id });
        toast({ title: event ? 'Documento vinculado ao evento' : 'Documento publicado', description: event ? `${file.name} · ${event.title}` : file.name });
      } catch (error) {
        toast({
          title: 'Falha no envio',
          description: error instanceof Error ? error.message : 'Tente novamente.',
          variant: 'destructive',
        });
      }
    };
    input.click();
  }, [mayManageDocuments, permissions, upload]);
  const handleAddDocument = () => chooseDocument();

  const handleOpenDocument = useCallback(
    async (documentModel: DocumentViewModel, download = false) => {
      const url = await openDocument(documentModel.id, { download });
      if (!url) {
        toast({ title: 'Não foi possível abrir o arquivo', variant: 'destructive' });
        return;
      }
      window.location.assign(url);
    },
    [openDocument],
  );

  const handleDeleteDocument = useCallback(
    async (documentModel: DocumentViewModel) => {
      if (!mayManageDocuments) return;
      try {
        await removeDocument(documentModel.id);
        toast({ title: 'Documento removido', description: documentModel.name });
      } catch (error) {
        toast({
          title: 'Falha ao remover',
          description: error instanceof Error ? error.message : 'Tente novamente.',
          variant: 'destructive',
        });
      }
    },
    [mayManageDocuments, removeDocument],
  );

  const documentsState: AgendaLoadState = documentsError ? 'error' : documentsLoading ? 'loading' : 'ready';
  const storeRoute = (routeSection: SojaStoreSection) => (
    <SojaStoreWorkspaceRoute
      section={routeSection}
      commissionId={commissionIdBySlug}
      identityLoading={identityLoading}
      accessQuery={storeAccess}
    />
  );

  return (
    <CommissionLayout module={module} variant="workspace" menuItems={sidebarItems}>
      <CommissionWorkspaceShell
        unit={unit}
        navigation={navigation}
        section={section}
        identitySection={isSojaStore ? 'agenda' : undefined}
        action={!canCreate || section === 'agenda' || section === 'team' || storeSection || isSojaStore ? undefined : { label: saving ? 'Salvando…' : 'Criar evento', icon: CalendarPlus, onClick: requestCreate }}
      >
        <PageTransition>
          {identityError && <p role="alert" className="mb-4 text-sm text-destructive">{identityError}</p>}
          {permissions.isError && <p role="alert" className="mb-4 text-sm text-destructive">Não foi possível verificar as permissões da agenda. Atualize a página para tentar novamente.</p>}
          {entry.id === 'soy-summit' && section === 'overview' && <Link to={SOY_SUMMIT_ROUTE}
            className="mb-5 flex min-h-16 items-center gap-3 rounded-xl border border-amber-700/20 bg-amber-50 p-4 text-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
            <Building2 className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span className="flex-1"><strong className="block text-sm">Centro Cívico 3D</strong><span className="text-xs">Conheça o espaço do Soy Summit 2027 e acompanhe a contagem oficial.</span></span>
            <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
          </Link>}
          <Routes>
            <Route index element={<Navigate to={overviewPath} replace />} />
            <Route
              path={WORKSPACE_SECTION_PATHS.overview}
              element={
                <OverviewContent store={isSojaStore}>
                  {isSojaStore && (
                    <div className="ss-page ss-overview-identity">
                      <StoreHeading eyebrow="Soja Store" title="Visão geral" icon={LayoutDashboard}
                        description="Operação da loja e atividades da comissão." />
                    </div>
                  )}
                  {isSojaStore && storeAccess.isError && (
                    <StoreFailure message="Não foi possível verificar o acesso à operação da loja." retry={() => void storeAccess.refetch()} />
                  )}
                  {isSojaStore && commissionIdBySlug && !storeAccess.isError && storeAccess.data?.enabled && (
                    <Suspense fallback={<p role="status">Carregando operação da loja…</p>}>
                      <SojaStoreSummary commissionId={commissionIdBySlug} access={storeAccess.data} />
                    </Suspense>
                  )}
                  <CommissionOverviewPage
                    unit={unit}
                    events={events}
                    documents={documents}
                    state={state}
                    onOpenEvent={openEventInAgenda}
                    onCreateEvent={isSojaStore || !canCreate ? undefined : requestCreate}
                    onOpenDocument={(doc) => void handleOpenDocument(doc)}
                    onDownloadDocument={(doc) => void handleOpenDocument(doc, true)}
                    onAddDocument={mayManageDocuments ? handleAddDocument : undefined}
                    onRetry={retry}
                    variant={isSojaStore ? 'soja-store' : undefined}
                    documentsLoading={documentsLoading}
                    onRetryDocuments={documentsError ? () => void refetchDocuments() : undefined}
                  />
                </OverviewContent>
              }
            />
            <Route
              path={WORKSPACE_SECTION_PATHS.agenda}
              element={
                <CommissionAgendaPage
                  ref={agendaRef}
                  meetingOrgId={orgId}
                  unit={unit}
                  events={events}
                  documents={documents}
                  state={state}
                  peopleOptions={peopleOptions}
                  unitOptions={unitOptions}
                  onRetry={retry}
                  onAddDocument={mayManageDocuments ? handleAddDocument : undefined}
                  onOpenDocument={(doc) => void handleOpenDocument(doc)}
                  onDownloadDocument={(doc) => void handleOpenDocument(doc, true)}
                  onOpenDocuments={() => navigate(documentsPath)}
                  onAddEventDocument={mayManageDocuments ? chooseDocument : undefined}
                  canCreate={canCreate}
                  saving={saving}
                  canEditEvent={permissions.canEditEvent}
                  ownerUnitId={commissionId ?? undefined}
                  onOpenEvent={(event) => {
                    handledEventId.current = event.id;
                    const params = new URLSearchParams(location.search);
                    if (params.get('event') === event.id) return;
                    params.set('event', event.id);
                    navigate({ pathname: agendaPath, search: params.toString() }, { replace: true, state: workspaceState });
                  }}
                  onCloseEvent={closeEvent}
                  onSubmitEvent={submitEvent}
                />
              }
            />
            <Route
              path={WORKSPACE_SECTION_PATHS.documents}
              element={
                <CommissionDocumentsPage
                  unit={unit}
                  documents={documents}
                  state={documentsState}
                  standalone={isSojaStore}
                  onRetry={() => void refetchDocuments()}
                  onOpenDocument={(doc) => void handleOpenDocument(doc)}
                  onDownloadDocument={(doc) => void handleOpenDocument(doc, true)}
                  onDeleteDocument={mayManageDocuments ? (doc) => void handleDeleteDocument(doc) : undefined}
                  onAddDocument={mayManageDocuments ? handleAddDocument : undefined}
                />
              }
            />
            <Route path={WORKSPACE_SECTION_PATHS.team} element={<VolunteerTeamById commissionId={commissionId} />} />
            <Route path={WORKSPACE_SECTION_PATHS.tasks} element={<CommissionTasksPage unit={unit} standalone={isSojaStore} />} />
            {isSojaStore && (
              <>
                <Route path={SOJA_STORE_SECTION_PATHS.produtos} element={storeRoute('produtos')} />
                <Route path={`${SOJA_STORE_SECTION_PATHS.produtos}/:detailId`} element={storeRoute('produtos')} />
                <Route path={SOJA_STORE_SECTION_PATHS.estoque} element={storeRoute('estoque')} />
                <Route path={SOJA_STORE_SECTION_PATHS.vendas} element={storeRoute('vendas')} />
                <Route path={SOJA_STORE_SECTION_PATHS.caixa} element={storeRoute('caixa')} />
                <Route path={SOJA_STORE_SECTION_PATHS.fornecedores} element={storeRoute('fornecedores')} />
                <Route path={SOJA_STORE_SECTION_PATHS.compras} element={storeRoute('compras')} />
                <Route path={`${SOJA_STORE_SECTION_PATHS.compras}/:detailId`} element={storeRoute('compras')} />
                <Route path={SOJA_STORE_SECTION_PATHS.clientes} element={storeRoute('clientes')} />
                <Route path={`${SOJA_STORE_SECTION_PATHS.clientes}/:detailId`} element={storeRoute('clientes')} />
                <Route path={SOJA_STORE_SECTION_PATHS.financeiro} element={storeRoute('financeiro')} />
                <Route path={`${SOJA_STORE_IMPORTS_PATH}/*`} element={<SojaStoreRouteNotice imports />} />
                <Route path={SOJA_STORE_SECTION_PATHS.configuracoes} element={storeRoute('configuracoes')} />
              </>
            )}
            <Route path="*" element={isSojaStore ? <SojaStoreRouteNotice /> : <Navigate to={overviewPath} replace />} />
          </Routes>
        </PageTransition>
      </CommissionWorkspaceShell>
    </CommissionLayout>
  );
}
