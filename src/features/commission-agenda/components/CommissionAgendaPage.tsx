import { WorkersLauncherSlot } from '@/components/WorkersLauncherSlot';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useState } from 'react';
import { BarChart3, CalendarDays, CalendarPlus, ChevronDown, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type {
  AgendaCallbacks,
  AgendaDashboardViewModel,
  AgendaEventViewModel,
  AgendaFilterState,
  AgendaLoadState,
  AgendaMonthFilter,
  CommissionUnitViewModel,
  DocumentViewModel,
  EventHistoryEntry,
  PersonSummary,
  UnitSummary,
} from '../types';
import {
  buildDashboard,
  collectLocations,
  collectPeople,
  countActiveSecondaryFilters,
  countEventsByMonth,
  createDefaultFilters,
  filterEvents,
  getAvailableYears,
  getNextEvent,
  getTodayKey,
  isCompletedLike,
} from '../lib/agenda-presentation';
import { unitArticleLabel } from '../lib/workspace-navigation';
import { AgendaCalendarView } from './AgendaCalendarView';
import { AgendaMonthSelector, AgendaStatusTabs, AgendaToolbar, AgendaYearSelector } from './AgendaControls';
import { AgendaDashboard } from './AgendaDashboard';
import { AgendaFiltersSheet } from './AgendaFiltersSheet';
import { AgendaPageSkeleton } from './AgendaSkeleton';
import { AgendaErrorState, AgendaNoEventsState, AgendaSearchEmptyState } from './AgendaStates';
import { AgendaTimeline } from './AgendaTimeline';
import { DocumentsPanel } from './DocumentsPanel';
import { EventDetailSheet } from './EventDetail';
import { EventFormSheet, type AgendaEventDraft } from './EventFormShell';
import { CommissionAboutContent } from './CommissionWorkspaceShell';
import { WorkspaceButton } from './primitives';

export interface CommissionAgendaPageProps extends AgendaCallbacks {
  unit: CommissionUnitViewModel;
  events: AgendaEventViewModel[];
  documents?: DocumentViewModel[];
  /** When omitted the dashboard is derived from `events` and `documents`. */
  dashboard?: AgendaDashboardViewModel;
  state?: AgendaLoadState;
  /** ISO date used as "today" (defaults to the current date). */
  todayKey?: string;
  /** Options for the creation form. */
  peopleOptions?: PersonSummary[];
  unitOptions?: UnitSummary[];
  /** Presentation-only resolvers for the detail panel. */
  onAddEventDocument?: (event: AgendaEventViewModel) => void;
  getEventDocuments?: (eventId: string) => DocumentViewModel[];
  getEventHistory?: (eventId: string) => EventHistoryEntry[];
  onSubmitEvent?: (draft: AgendaEventDraft, editing: AgendaEventViewModel | null) => boolean | Promise<boolean>;
  canCreate?: boolean;
  saving?: boolean;
  canEditEvent?: (event: AgendaEventViewModel['id']) => boolean;
  ownerUnitId?: string;
  meetingOrgId?: string | null;
  /** Initial filter overrides (e.g. from the URL). */
  initialFilters?: Partial<AgendaFilterState>;
  className?: string;
  onCloseEvent?: () => void;
}

/** Imperative surface used by the workspace header ("+ Criar evento"). */
export interface CommissionAgendaPageHandle {
  openCreate: () => void;
  openEvent: (event: AgendaEventViewModel) => void;
}

export const CommissionAgendaPage = forwardRef<CommissionAgendaPageHandle, CommissionAgendaPageProps>(function CommissionAgendaPage({
  unit,
  events,
  documents = [],
  dashboard,
  state = 'ready',
  todayKey: todayKeyProp,
  peopleOptions,
  unitOptions,
  getEventDocuments,
  onAddEventDocument,
  getEventHistory,
  onSubmitEvent,
  canCreate = true,
  saving = false,
  canEditEvent = () => true,
  ownerUnitId,
  meetingOrgId,
  initialFilters,
  className,
  onCreateEvent,
  onOpenEvent,
  onCloseEvent,
  onEditEvent,
  onOpenDocuments,
  onOpenDocument,
  onDownloadDocument,
  onAddDocument,
  onFilterChange,
  onMonthChange,
  onYearChange,
  onRetry,
}, ref) {
  const todayKey = todayKeyProp ?? getTodayKey();
  const currentYear = Number(todayKey.slice(0, 4));
  const currentMonth = Number(todayKey.slice(5, 7));

  const [filters, setFilters] = useState<AgendaFilterState>(() => ({ ...createDefaultFilters(currentYear), ...initialFilters }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [showEventDocuments, setShowEventDocuments] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<AgendaEventViewModel | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AgendaEventViewModel | null>(null);

  useEffect(() => {
    onFilterChange?.(filters);
  }, [filters, onFilterChange]);

  const decoratedEvents = useMemo(() => {
    const next = getNextEvent(events, todayKey);
    return events.map((event) => ({ ...event, isNext: event.isNext ?? event.id === next?.id }));
  }, [events, todayKey]);

  const years = useMemo(() => [...new Set([...getAvailableYears(decoratedEvents, currentYear), filters.year])].sort((a, b) => a - b), [decoratedEvents, currentYear, filters.year]);
  const yearEvents = useMemo(() => decoratedEvents.filter((event) => event.date.startsWith(`${filters.year}-`)), [decoratedEvents, filters.year]);
  const monthCounts = useMemo(() => countEventsByMonth(decoratedEvents, filters.year), [decoratedEvents, filters.year]);
  const visibleEvents = useMemo(() => filterEvents(decoratedEvents, filters, todayKey), [decoratedEvents, filters, todayKey]);
  const resolvedDashboard = useMemo(() => dashboard ?? buildDashboard(decoratedEvents, documents.length, todayKey), [dashboard, decoratedEvents, documents.length, todayKey]);
  const people = useMemo(() => collectPeople(decoratedEvents), [decoratedEvents]);
  const locations = useMemo(() => collectLocations(decoratedEvents), [decoratedEvents]);

  const statusCounts = useMemo(() => {
    const scoped = filterEvents(decoratedEvents, { ...filters, status: 'all', search: '' }, todayKey);
    return {
      all: scoped.length,
      upcoming: scoped.filter((event) => event.date >= todayKey && !isCompletedLike(event, todayKey) && event.status !== 'cancelled').length,
      today: scoped.filter((event) => event.date <= todayKey && (event.endDate ?? event.date) >= todayKey).length,
      completed: scoped.filter((event) => isCompletedLike(event, todayKey)).length,
    };
  }, [decoratedEvents, filters, todayKey]);

  const activeSecondary = countActiveSecondaryFilters(filters.secondary);
  const activeFilters = activeSecondary + Number(filters.status !== 'all') + Number(filters.month !== 'all') + Number(filters.year !== currentYear);
  const hasAnyFilter = activeFilters > 0 || filters.search.trim().length > 0;
  const unitLabel = unitArticleLabel(unit.type);

  const patch = useCallback((next: Partial<AgendaFilterState>) => setFilters((current) => ({ ...current, ...next })), []);
  const changeMonth = (month: AgendaMonthFilter) => { patch({ month }); onMonthChange?.(month); };
  const changeYear = (year: number) => { patch({ year, month: 'all' }); onYearChange?.(year); };
  const clearFilters = () => {
    setSelectedDay(null);
    setFilters((current) => ({ ...createDefaultFilters(currentYear), view: current.view }));
  };

  const openEvent = (event: AgendaEventViewModel, documentsFirst = false) => {
    setShowEventDocuments(documentsFirst);
    setSelectedEvent(event);
    setDetailOpen(true);
    onOpenEvent?.(event);
  };
  const openCreate = () => {
    if (!canCreate || saving) return;
    setEditingEvent(null);
    setFormOpen(true);
    onCreateEvent?.();
  };
  const openEdit = (event: AgendaEventViewModel) => {
    if (!canEditEvent(event.id)) return;
    setEditingEvent(event);
    setDetailOpen(false);
    setFormOpen(true);
    onEditEvent?.(event);
  };
  const openDocuments = (event?: AgendaEventViewModel) => event ? openEvent(event, true) : onOpenDocuments?.();
  const submitEvent = async (draft: AgendaEventDraft) => {
    const saved = await onSubmitEvent?.(draft, editingEvent);
    if (saved !== true) return false;
    setFormOpen(false);
    if (editingEvent && selectedEvent?.id === editingEvent.id) onCloseEvent?.();
    return true;
  };

  useImperativeHandle(ref, () => ({
    openCreate,
    openEvent(event) {
      const year = Number(event.date.slice(0, 4));
      if (year) patch({ year, month: 'all' });
      openEvent(event);
    },
  }));

  const isEmptyAgenda = decoratedEvents.length === 0;
  const header = (
    <header className="ua-agenda-header">
      <div className="ua-agenda-header__identity">
        <span className="cw-brief-header__icon"><CalendarDays aria-hidden="true" /></span>
        <div>
          <h1 className="ws-title">Agenda</h1>
          <p className="ws-meta-secondary">{unit.name}</p>
        </div>
        <WorkersLauncherSlot />
      </div>
      {state === 'ready' && <div className="ua-agenda-header__actions">
        {!isEmptyAgenda && <AgendaToolbar
          search={filters.search}
          onSearchChange={(search) => patch({ search })}
          activeFilters={activeFilters}
          onOpenFilters={() => setFiltersOpen(true)}
          view={filters.view}
          onViewChange={(view) => patch({ view })}
        />}
        <Popover>
          <PopoverTrigger asChild>
            <WorkspaceButton icon={BarChart3} variant="ghost" className="ua-agenda-summary-trigger" aria-label="Resumo da agenda" title="Resumo da agenda">
              <span>Resumo</span><ChevronDown aria-hidden="true" className="ua-agenda-summary-trigger__indicator" />
            </WorkspaceButton>
          </PopoverTrigger>
          <PopoverContent align="end" aria-label="Resumo da agenda" className="unit-workspace commission-workspace-agenda-popover ua-agenda-summary-panel">
            <h2 className="ws-section-title">Resumo da agenda</h2>
            <AgendaDashboard dashboard={resolvedDashboard} showNextEvent={false} onOpenDocuments={() => openDocuments()} />
            <details className="ua-agenda-about">
              <summary className="ws-focus"><Info aria-hidden="true" /> Sobre a unidade <ChevronDown aria-hidden="true" className="ua-agenda-about__indicator" /></summary>
              <CommissionAboutContent unit={unit} />
            </details>
          </PopoverContent>
        </Popover>
        {canCreate && !isEmptyAgenda && <WorkspaceButton icon={CalendarPlus} onClick={openCreate} className="ua-agenda-header__create cw-primary-action"
          disabled={saving} aria-label={saving ? 'Salvando evento' : 'Criar evento'} title="Criar evento">
          <span className="ua-agenda-create__label">{saving ? 'Salvando…' : 'Criar evento'}</span>
          <span className="ua-agenda-create__label-short" aria-hidden="true">{saving ? 'Salvando…' : 'Criar'}</span>
        </WorkspaceButton>}
      </div>}
    </header>
  );

  if (state !== 'ready') {
    return (
      <div className={cn('ua-page', className)}>
        {header}
        {state === 'loading' ? <AgendaPageSkeleton /> : <AgendaErrorState onRetry={onRetry} />}
      </div>
    );
  }

  return (
    <div className={cn('ua-page', className)}>
      {header}

      {isEmptyAgenda ? (
        <AgendaNoEventsState unitLabel={unitLabel} onCreateEvent={canCreate && !saving ? openCreate : undefined} />
      ) : (
        <>
          <span className="sr-only" aria-live="polite">{visibleEvents.length} {visibleEvents.length === 1 ? 'evento' : 'eventos'}</span>

          <div className="ua-layout">
            <div className="min-w-0">
              {filters.view === 'calendar' ? (
                <AgendaCalendarView
                  events={visibleEvents}
                  year={filters.year}
                  month={filters.month}
                  todayKey={todayKey}
                  selectedDay={selectedDay}
                  onSelectDay={setSelectedDay}
                  onMonthChange={(month, year) => {
                    patch({ month, year });
                    if (year !== filters.year) onYearChange?.(year);
                    onMonthChange?.(month);
                  }}
                  onOpenEvent={openEvent}
                />
              ) : visibleEvents.length === 0 ? (
                hasAnyFilter ? (
                  <AgendaSearchEmptyState onClear={clearFilters} />
                ) : (
                  <AgendaNoEventsState unitLabel={unitLabel} />
                )
              ) : (
                <AgendaTimeline
                  events={visibleEvents}
                  todayKey={todayKey}
                  onOpen={openEvent}
                  onEdit={openEdit}
                  canEdit={canEditEvent}
                  onOpenDocuments={openDocuments}
                  onOpenHistory={openEvent}
                />
              )}
            </div>

            {documents.length > 0 && <aside className="ua-layout__aside" aria-label="Atalhos da agenda">
              <DocumentsPanel
                documents={documents}
                title="Documentos"
                unitLabel={unitLabel}
                limit={4}
                onOpenAll={() => openDocuments()}
                onAddDocument={onAddDocument}
                onOpenDocument={onOpenDocument}
                onDownloadDocument={onDownloadDocument}
              />
            </aside>}
          </div>
        </>
      )}

      <AgendaFiltersSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        value={filters.secondary}
        onChange={(secondary) => patch({ secondary })}
        people={people}
        locations={locations}
        resultCount={visibleEvents.length}
        onReset={clearFilters}
        controls={<>
          <AgendaYearSelector compact years={years} value={filters.year} currentYear={currentYear} onChange={changeYear} />
          <AgendaMonthSelector compact value={filters.month} onChange={changeMonth} counts={monthCounts} currentMonth={filters.year === currentYear ? currentMonth : null} totalCount={yearEvents.length} />
          <AgendaStatusTabs value={filters.status} onChange={(status) => patch({ status })} counts={statusCounts} />
        </>}
      />

      <EventDetailSheet
        meetingOrgId={meetingOrgId}
        open={detailOpen}
        onOpenChange={(open) => {
          setDetailOpen(open);
          if (!open) onCloseEvent?.();
        }}
        event={selectedEvent}
        unitId={unit.id}
        unitLabel={unit.shortName ?? unit.name}
        todayKey={todayKey}
        documents={selectedEvent ? getEventDocuments?.(selectedEvent.id) ?? documents.filter((document) => document.eventId === selectedEvent.id) : []}
        history={selectedEvent ? getEventHistory?.(selectedEvent.id) ?? [] : []}
        onEdit={selectedEvent && canEditEvent(selectedEvent.id) ? openEdit : undefined}
        documentsFirst={showEventDocuments}
        onOpenDocument={onOpenDocument}
        onDownloadDocument={onDownloadDocument}
        onAddDocument={selectedEvent && canEditEvent(selectedEvent.id) ? onAddEventDocument : undefined}
      />

      <EventFormSheet
        meetingOrgId={meetingOrgId}
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open && editingEvent && selectedEvent?.id === editingEvent.id) onCloseEvent?.();
        }}
        event={editingEvent}
        unitId={editingEvent?.ownerUnit?.commissionId ?? ownerUnitId ?? unit.id}
        unitLabel={editingEvent?.ownerUnit?.name ?? unit.shortName ?? unit.name}
        peopleOptions={peopleOptions ?? people}
        unitOptions={unitOptions}
        onSubmit={submitEvent}
      />
    </div>
  );
});
