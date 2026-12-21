import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarDays, History, Loader2, RefreshCw } from 'lucide-react';
import { useNavigate, useSearchParams } from '@/lib/app-router';
import { toast } from 'sonner';
import { CalendarMonthView } from '@/components/cronograma-eventos/CalendarMonthView';
import { UndatedBoard } from '@/components/cronograma-eventos/CronogramaBoards';
import { CronogramaCycleBar } from '@/components/cronograma-eventos/CronogramaCycleBar';
import { CronogramaCycleSlotProvider, CronogramaCycleSlotTarget } from '@/components/cronograma-eventos/CronogramaCycleSlot';

import { CronogramaFiltersTrigger } from '@/components/cronograma-eventos/CronogramaFiltersTrigger';
import { CronogramaSideNav } from '@/components/cronograma-eventos/CronogramaSideNav';
import type { AgendaReportSelection } from "@/components/cronograma-eventos/dashboard/AgendaReportCard";
import { useCronogramaSearch } from '@/components/cronograma-eventos/CronogramaSearchContext';
import { useCronogramaAgendaMode } from '@/components/cronograma-eventos/CronogramaAgendaModeContext';
import { useCronogramaShell } from '@/components/cronograma-eventos/CronogramaShellContext';

import {
  CronogramaTimelineBoard,
  CronogramaTimelineSkeleton,
} from '@/components/cronograma-eventos/CronogramaTimelineBoard';
import { ViewContentTransition } from '@/components/cronograma-eventos/CronogramaViewTabs';
import { EventDrawer } from '@/components/cronograma-eventos/EventDrawer';
import { EventForm } from '@/components/cronograma-eventos/EventForm';
import { MobileCreateEventScreen } from '@/components/cronograma-eventos/mobile/MobileCreateEventScreen';
import { MobileCronogramaErrorBoundary } from '@/components/cronograma-eventos/mobile/MobileCronogramaErrorBoundary';
import { MobileCronogramaFilters } from '@/components/cronograma-eventos/mobile/MobileCronogramaFilters';
import { MobileViewSwitcher } from '@/components/cronograma-eventos/mobile/MobileViewSwitcher';
import { MobileCronogramaTimeline } from '@/components/cronograma-eventos/mobile/MobileCronogramaTimeline';

import { MobileEventScreen } from '@/components/cronograma-eventos/mobile/MobileEventScreen';
import { compareEventDates } from '@/components/cronograma-eventos/dateUtils';
import {
  adaptCronogramaEvent,
  visualSubeventToSourceDraft,
  visualEventToDraft,
  visualEventToSourceUpdates,
} from '@/components/cronograma-eventos/modelAdapter';
import type {
  CronogramaEvent,
  CronogramaFilters,
  CronogramaSubevent,
  CronogramaSubeventInput,
  CronogramaSubeventPlanDraft,
  CronogramaView,
} from '@/components/cronograma-eventos/types';
import {
  CRONOGRAMA_VIEW_LABELS,
  resolveCronogramaView,
} from '@/components/cronograma-eventos/cronogramaViews';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useCronogramaDashboardActivity } from '@/hooks/useCronogramaDashboardActivity';
import { useCronogramaDashboardData } from '@/hooks/useCronogramaDashboardData';
import { useCronogramaEventHistory, useCronogramaEventos } from '@/hooks/useCronogramaEventos';
import { useCronogramaWeeklySummary } from '@/hooks/useCronogramaWeeklySummary';
import { meetingContext, useMeetingEventPermissions } from '@/features/agenda-meeting-intelligence/hooks/useMeetingEventPermissions';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import {
  getHarvestEventKey,
  mergeHarvestCompletionSnapshots,
  useEventHarvestCompletion,
} from '@/hooks/useEventHarvestCompletion';
import {
  shouldReleaseClosedMobileSelection,
  useCronogramaMobilePresentation,
} from '@/hooks/useCronogramaMobilePresentation';
import {
  getClosestCycleYear,
  isCycleMonthKey,
  isCronogramaCycleYear,
  type CronogramaCycleYear,
} from '@/lib/cronograma-cycle';
import { filterCronogramaAgendaMode } from '@/lib/cronograma-agenda-mode';
import { cronogramaSaveSuccessMessage } from '@/lib/cronograma-rpc';
import type { CronogramaEvent as SourceCronogramaEvent } from '@/lib/cronograma-eventos';
import type { DashboardDrilldown } from '@/lib/cronograma-dashboard-selectors';
import {
  buildCronogramaViewSearchParams,
  filterTimelineEvents,
  getTodayKey,
  partitionCronogramaEvents,
} from '@/lib/cronograma-timeline';
import '@/styles/cronograma-timeline-recovery.css';
import '@/styles/cronograma-timeline-flagship.css';
import '@/styles/cronograma-harvest-completion.css';
import '@/styles/cronograma-dashboard.css';
import '@/styles/agenda-meeting-intelligence.css';
import '@/styles/cronograma-refino.css';


const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CronogramaDashboardBoard = lazy(async () => {
  const module = await import(
    '@/components/cronograma-eventos/dashboard/CronogramaDashboardBoard'
  );
  return { default: module.default };
});

const EventRelationshipWorkspace = lazy(async () => {
  const module = await import('@/components/cronograma-eventos/workspace/EventRelationshipWorkspace');
  return { default: module.EventRelationshipWorkspace };
});

const emptyFilters: CronogramaFilters = {
  query: '',
  year: 'all',
  month: 'all',
  category: 'all',
  status: 'all',
  priority: 'all',
  period: 'all',
  commission: 'all',
  owner: 'all',
  officialOnly: false,
  missingOwner: false,
  fromDate: '',
  toDate: '',
};

function useCurrentCronogramaDay() {
  const [todayKey, setTodayKey] = useState(() => getTodayKey());

  useEffect(() => {
    const refreshDay = () => {
      const nextDay = getTodayKey();
      setTodayKey((currentDay) => currentDay === nextDay ? currentDay : nextDay);
    };
    const interval = window.setInterval(refreshDay, 60_000);
    window.addEventListener('focus', refreshDay);
    document.addEventListener('visibilitychange', refreshDay);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshDay);
      document.removeEventListener('visibilitychange', refreshDay);
    };
  }, []);

  return todayKey;
}

export default function CronogramaEventosPage() {
  const cronograma = useCronogramaEventos();
  const org = useCurrentOrg();
  const { orgId } = org;
  const viewportIsMobilePresentation = useCronogramaMobilePresentation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const todayKey = useCurrentCronogramaDay();
  const [filters, setFilters] = useState<CronogramaFilters>(emptyFilters);
  const headerSearch = useCronogramaSearch();
  const agendaMode = useCronogramaAgendaMode()?.mode ?? 'general';
  const headerQuery = headerSearch?.query ?? '';
  useEffect(() => {
    setFilters((current) => (current.query === headerQuery ? current : { ...current, query: headerQuery }));
  }, [headerQuery]);

  const [selectedEvent, setSelectedEvent] = useState<CronogramaEvent | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerStartsEditing, setDrawerStartsEditing] = useState(false);
  const [selectedSourceUnavailable, setSelectedSourceUnavailable] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingCreatedEvent, setPendingCreatedEvent] = useState<CronogramaEvent | null>(null);
  const [presentationLock, setPresentationLock] = useState<boolean | null>(null);
  const [completionAnnouncement, setCompletionAnnouncement] = useState('');
  const harvestCompletion = useEventHarvestCompletion();
  const { jobs: harvestJobs } = harvestCompletion;
  const overlayIsMobilePresentation = presentationLock ?? viewportIsMobilePresentation;
  // Preserve the trigger, scroll context and form tree during rotation. Overlay CSS
  // adapts the locked presentation to the physical viewport until the interaction closes.
  const contentIsMobilePresentation = overlayIsMobilePresentation;
  const drawerReturnFocusRef = useRef<HTMLElement>(null);
  const timelinePositionRef = useRef({ x: 0, y: 0 });
  const workspacePositionRef = useRef({ x: 0, y: 0 });
  const workspaceTransitionRef = useRef(false);
  const pageMounted = useRef(false);
  useEffect(() => {
    pageMounted.current = true;
    return () => { pageMounted.current = false; };
  }, []);
  const completionAnimationEventKeyRef = useRef<string | null>(null);
  const selectedPresenceRef = useRef({ id: '', seenInData: false });
  const overlayOpenRef = useRef({ drawer: false, create: false, filters: false });
  const activeView = resolveCronogramaView(searchParams);
  // Mobile and desktop mount separate dashboard trees. Only the filter keys
  // and format can survive rotation, never the rows, document or worker.
  const reportSelection = useRef<AgendaReportSelection | null>(null);
  useEffect(() => {
    if (activeView !== "overview" || org.myRole !== "admin")
      reportSelection.current = null;
  }, [activeView, org.myRole]);
  useEffect(() => {
    if (activeView !== 'timeline') completionAnimationEventKeyRef.current = null;
  }, [activeView]);
  // Ao recarregar ou voltar a uma aba antiga, o mês gravado no endereço é
  // posição antiga, não link direto: a agenda deve reabrir no mês atual.
  const staleTimelineCleanedRef = useRef(false);
  useEffect(() => {
    if (staleTimelineCleanedRef.current) return;
    staleTimelineCleanedRef.current = true;
    const entry = typeof performance !== 'undefined'
      ? performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined
      : undefined;
    const restored = entry?.type === 'reload' || entry?.type === 'back_forward';
    if (!restored || !searchParams.has('timelineMonth') || searchParams.has('event')) return;
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('timelineYear');
      next.delete('timelineMonth');
      return next;
    }, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A direct link to a closing is a filter, independent of scroll history.
  const closing = searchParams.get('completedMonth');
  const completedMonth = activeView === 'completed' && isCycleMonthKey(closing) ? closing : null;
  const missingClosing = Boolean(completedMonth && (cronograma.isSeedFallback || cronograma.listRefreshFailed));
  const timelineYear = completedMonth?.slice(0, 4) ?? searchParams.get('timelineYear');
  const timelineMonth = completedMonth ?? searchParams.get('timelineMonth');
  const requestedTimelineYear = isCronogramaCycleYear(timelineYear)
    ? Number(timelineYear) as CronogramaCycleYear
    : null;
  const requestedTimelineMonth = isCycleMonthKey(timelineMonth)
    ? timelineMonth
    : null;
  const deepLinkEvent = searchParams.get('event');
  const deepLinkSubevent = searchParams.get('subevent');
  const deepLinkMode = searchParams.get('mode') === 'edit' ? 'edit' : 'view';
  const setActiveView = (view: CronogramaView) => {
    setSearchParams((current) => {
      return buildCronogramaViewSearchParams(current, activeView, view);
    }, { replace: true });
  };
  const pendingSection = searchParams.get('pendencias') === 'sem-data' ? 'no_date' as const : 'overdue' as const;
  /** Abre Pendências na seção indicada (eventos sem data ou atrasados). */
  const openPendingSection = (section: 'overdue' | 'no_date') => {
    setSearchParams((current) => (
      buildCronogramaViewSearchParams(current, activeView, 'undated', section === 'no_date' ? 'sem-data' : undefined)
    ), { replace: true });
  };

  const persistedEvents = useMemo(
    () => cronograma.events.map((event) => adaptCronogramaEvent(event, todayKey)),
    [cronograma.events, todayKey],
  );
  const events = useMemo(
    () => filterCronogramaAgendaMode(persistedEvents, agendaMode),
    [persistedEvents, agendaMode],
  );
  const eventBuckets = useMemo(() => partitionCronogramaEvents(events, todayKey), [events, todayKey]);
  // Only the outgoing timeline card retains its pre-save appearance. History follows the saved records.
  const timelineJobs = useMemo(() => {
    if (!Object.keys(harvestJobs).length) return harvestJobs;
    const visible: typeof harvestJobs = {};
    for (const event of events) {
      const key = getHarvestEventKey(event);
      const job = harvestJobs[key];
      if (job && (job.phase === 'preparing' || event.status === 'completed')) visible[key] = job;
    }
    return visible;
  }, [events, harvestJobs]);
  const eventsForView = useMemo(() => {
    // The general archive also includes past dates. A closing counts only
    // explicit completions, once in the month of the exact start date.
    if (completedMonth) return missingClosing ? [] : eventBuckets.completed.filter(
      (event) => event.status === 'completed' && event.date?.slice(0, 7) === completedMonth,
    );
    if (filters.scopeEventIds?.length) return events;
    if (activeView === 'timeline' && Object.keys(timelineJobs).length) {
      return partitionCronogramaEvents(mergeHarvestCompletionSnapshots(events, timelineJobs), todayKey).timeline;
    }
    if (activeView === 'timeline') return eventBuckets.timeline;
    if (activeView === 'completed') return eventBuckets.completed;
    return events;
  }, [activeView, completedMonth, missingClosing, eventBuckets, events, filters.scopeEventIds, timelineJobs, todayKey]);
  const workspaceIdentity = searchParams.get('workspace');
  const workspaceEvent = useMemo(() => (
    workspaceIdentity
      ? persistedEvents.find((event) => event.id === workspaceIdentity || event.sourceKey === workspaceIdentity) ?? null
      : null
  ), [persistedEvents, workspaceIdentity]);
  const sourceById = useMemo(() => {
    const map = new Map<string, SourceCronogramaEvent>();
    cronograma.events.forEach((event) => {
      map.set(event.id, event);
      if (event.sourceKey) map.set(event.sourceKey, event);
    });
    return map;
  }, [cronograma.events]);
  const selectedSourceId = useMemo(() => {
    if (!selectedEvent) return null;
    return sourceById.get(selectedEvent.id)?.id
      ?? (selectedEvent.sourceKey ? sourceById.get(selectedEvent.sourceKey)?.id : null)
      ?? null;
  }, [selectedEvent, sourceById]);
  const eventHistory = useCronogramaEventHistory(selectedSourceId);
  const meetingEventId = drawerOpen && selectedSourceId && UUID_PATTERN.test(selectedSourceId)
    && !cronograma.isSeedFallback && !selectedSourceUnavailable ? selectedSourceId : null;
  const meetingAccess = useMeetingEventPermissions(orgId, meetingEventId);
  const meetingIntelligence = meetingContext(orgId, meetingEventId, meetingAccess);

  useEffect(() => {
    overlayOpenRef.current.drawer = drawerOpen;
    overlayOpenRef.current.create = createOpen;
  }, [createOpen, drawerOpen]);

  useEffect(() => {
    if (!selectedEvent) {
      selectedPresenceRef.current = { id: '', seenInData: false };
      setSelectedSourceUnavailable(false);
      return;
    }
    if (selectedPresenceRef.current.id !== selectedEvent.id) {
      selectedPresenceRef.current = { id: selectedEvent.id, seenInData: false };
    }
    const freshEvent = persistedEvents.find((event) => event.id === selectedEvent.id || (selectedEvent.sourceKey && event.sourceKey === selectedEvent.sourceKey));
    if (freshEvent) {
      selectedPresenceRef.current.seenInData = true;
      setSelectedSourceUnavailable(false);
      if (freshEvent !== selectedEvent) setSelectedEvent(freshEvent);
      return;
    }
    if (cronograma.isLoading || !selectedPresenceRef.current.seenInData) return;
    if (overlayIsMobilePresentation && drawerOpen) {
      setSelectedSourceUnavailable(true);
      return;
    }
    overlayOpenRef.current.drawer = false;
    setDrawerOpen(false);
    setDrawerStartsEditing(false);
    setSelectedSourceUnavailable(false);
    setSelectedEvent(null);
    const { x, y } = timelinePositionRef.current;
    window.setTimeout(() => window.scrollTo({ left: x, top: y, behavior: 'auto' }), 0);
    if (!overlayOpenRef.current.create && !overlayOpenRef.current.filters) {
      setPresentationLock(null);
    }
  }, [cronograma.isLoading, drawerOpen, overlayIsMobilePresentation, persistedEvents, selectedEvent]);

  const filteredEvents = useMemo(
    () => filterTimelineEvents(eventsForView, filters, todayKey).sort(compareEventDates),
    [eventsForView, filters, todayKey],
  );
  const dashboardEventIds = useMemo(
    () => events.map((event) => event.id),
    [events],
  );
  const dashboardActivity = useCronogramaDashboardActivity(
    dashboardEventIds,
    activeView === 'overview',
  );
  const dashboardModel = useCronogramaDashboardData({
    events: filteredEvents,
    logs: dashboardActivity.logs,
    logStatus: dashboardActivity.status,
    todayKey,
  });
  const temporalFocusKey = useMemo(() => [
    filters.year,
    filters.month,
    filters.period,
    filters.fromDate,
    filters.toDate,
  ].join('|'), [filters.fromDate, filters.month, filters.period, filters.toDate, filters.year]);
  const mobileFocusKey = useMemo(() => [
    filters.query,
    filters.year,
    filters.month,
    filters.category,
    filters.status,
    filters.priority,
    filters.period,
    filters.commission,
    filters.owner,
    filters.officialOnly,
    filters.missingOwner,
    filters.fromDate,
    filters.toDate,
  ].join('|'), [filters]);
  const preferredTemporalYear = isCronogramaCycleYear(filters.year) ? filters.year : null;
  const mobileCreationYear = requestedTimelineYear
    ?? preferredTemporalYear
    ?? getClosestCycleYear(new Date().toISOString().slice(0, 10));

  // Deep-link from the personal weekly summary: ?week=me scopes the timeline
  // to the events linked to the authenticated user in the current week.
  const weeklySummary = useCronogramaWeeklySummary();
  const weekScopeRequested = searchParams.get('week') === 'me';
  const weeklySummaryReady = !weeklySummary.isLoading;
  const weeklyScopeSignature = weeklySummary.summary.eventIds.join('|');
  useEffect(() => {
    if (!weekScopeRequested || !weeklySummaryReady) return;
    const { window: weekWindow, eventIds } = weeklySummary.summary;
    setFilters({
      ...emptyFilters,
      fromDate: weekWindow.startKey,
      toDate: weekWindow.endKey,
      scopeEventIds: eventIds,
      scopeLabel: 'Minha semana',
    });
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('week');
      return next;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekScopeRequested, weeklySummaryReady, weeklyScopeSignature, setSearchParams]);

  const clearClosing = useCallback(() => {
    if (!completedMonth) return;
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('completedMonth');
      return next;
    }, { replace: true });
  }, [completedMonth, setSearchParams]);
  const clearFilters = useCallback(() => {
    clearClosing();
    headerSearch?.setQuery('');
    setFilters(emptyFilters);
  }, [clearClosing, headerSearch]);

  const applyFilters = useCallback((next: CronogramaFilters) => {
    if (headerSearch && next.query !== headerSearch.query) headerSearch.setQuery(next.query);
    // "Sem data" é uma visão própria: o recorte temporal leva até ela em vez de esvaziar a visão atual.
    if (next.period === 'undated') {
      setFilters({ ...next, period: 'all', month: 'all', fromDate: '', toDate: '' });
      setSearchParams((current) => (
        buildCronogramaViewSearchParams(current, activeView, 'undated', 'sem-data')
      ), { replace: true });
      return;
    }
    setFilters(next);
  }, [activeView, headerSearch, setSearchParams]);


  const returnToFullCycle = useCallback(() => {
    clearClosing();
    setFilters((current) => ({
      ...current,
      year: 'all',
      month: 'all',
      period: 'all',
      fromDate: '',
      toDate: '',
      scopeEventIds: undefined,
      scopeLabel: undefined,
    }));
  }, [clearClosing]);
  const handleDashboardDrilldown = useCallback((drilldown: DashboardDrilldown) => {
    setFilters({
      ...emptyFilters,
      ...drilldown.filterPatch,
      scopeEventIds: drilldown.eventIds,
      scopeLabel: drilldown.label,
    });
    setSearchParams((current) => (
      drilldown.view === 'no_date'
        ? buildCronogramaViewSearchParams(current, activeView, 'undated', 'sem-data')
        : buildCronogramaViewSearchParams(current, activeView, drilldown.view)
    ), { replace: true });
  }, [activeView, setSearchParams]);
  const handleTimelinePositionChange = useCallback(({
    year,
    month,
    replace,
    reason,
  }: {
    year: CronogramaCycleYear;
    month: string | null;
    replace: boolean;
    reason?: string;
  }) => {
    // A rolagem não grava o mês no endereço: senão, ao reabrir a agenda
    // (PWA/histórico/favorito) o último mês rolado — ex.: junho — vira
    // "link direto" e substitui o mês atual.
    if (reason === 'observer') return;
    setSearchParams((current) => {
      if (completedMonth && !['year-select', 'period-control', 'today'].includes(reason ?? '')) return current;
      const currentYear = current.get('timelineYear');
      const currentMonth = current.get('timelineMonth');
      if (!completedMonth && currentYear === String(year) && currentMonth === month) return current;

      const next = new URLSearchParams(current);
      next.delete('completedMonth');
      next.set('timelineYear', String(year));
      if (month) next.set('timelineMonth', month);
      else next.delete('timelineMonth');
      return next;
    }, { replace });
  }, [completedMonth, setSearchParams]);

  const openEvent = useCallback((
    event: CronogramaEvent,
    edit = false,
    action?: 'complete' | 'created',
  ) => {
    overlayOpenRef.current.drawer = true;
    setPresentationLock((current) => current ?? viewportIsMobilePresentation);
    timelinePositionRef.current = { x: window.scrollX, y: window.scrollY };
    const activeTrigger = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    if (activeTrigger) drawerReturnFocusRef.current = activeTrigger;
    setSelectedSourceUnavailable(false);
    setSelectedEvent(event);
    completionAnimationEventKeyRef.current = activeView === 'timeline' && action === 'complete'
      ? getHarvestEventKey(event)
      : null;
    setDrawerStartsEditing(edit);
    setDrawerOpen(true);
    const identity = event.id || event.sourceKey;
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      // One navigation keeps the new month and event together under TanStack.
      if (action === 'created' && event.date && isCronogramaCycleYear(event.year)) {
        next.set('timelineYear', String(event.year));
        next.set('timelineMonth', event.date.slice(0, 7));
      }
      if (identity) next.set('event', identity);
      if (edit) next.set('mode', 'edit'); else next.delete('mode');
      next.delete('subevent');
      return next;
    }, { replace: true });
  }, [activeView, setSearchParams, viewportIsMobilePresentation]);

  // Deep-link sync: ?event=<id|sourceKey>&mode=view|edit&subevent=<id>
  useEffect(() => {
    if (!deepLinkEvent) return;
    if (cronograma.isLoading) return;
    const current = selectedEvent?.id || selectedEvent?.sourceKey;
    if (drawerOpen && current === deepLinkEvent) return;
    // Authorized direct links remain usable; an out-of-mode detail carries an explicit notice.
    const match = persistedEvents.find((event) => event.id === deepLinkEvent || event.sourceKey === deepLinkEvent);
    if (!match) return;
    openEvent(match, deepLinkMode === 'edit');
  }, [persistedEvents, cronograma.isLoading, deepLinkEvent, deepLinkMode, drawerOpen, openEvent, selectedEvent]);


  const openWorkspace = useCallback((event: CronogramaEvent) => {
    workspaceTransitionRef.current = overlayIsMobilePresentation;
    workspacePositionRef.current = { x: window.scrollX, y: window.scrollY };
    overlayOpenRef.current.drawer = false;
    setDrawerOpen(false);
    setDrawerStartsEditing(false);
    setSelectedEvent(null);
    setSelectedSourceUnavailable(false);
    completionAnimationEventKeyRef.current = null;
    setPresentationLock(null);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('workspace', (event.id || event.sourceKey)!);
      return next;
    });
    window.setTimeout(() => window.scrollTo({ left: 0, top: 0, behavior: 'auto' }), 0);
  }, [overlayIsMobilePresentation, setSearchParams]);

  const closeWorkspace = useCallback(() => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('workspace');
      return next;
    }, { replace: true });
    const { x, y } = workspacePositionRef.current;
    window.setTimeout(() => window.scrollTo({ left: x, top: y, behavior: 'auto' }), 0);
  }, [setSearchParams]);

  const handleDrawerOpenChange = (open: boolean) => {
    overlayOpenRef.current.drawer = open;
    setDrawerOpen(open);
    if (!open) {
      completionAnimationEventKeyRef.current = null;
      setDrawerStartsEditing(false);
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete('event');
        next.delete('subevent');
        next.delete('mode');
        return next;
      }, { replace: true });
      const { x, y } = timelinePositionRef.current;
      const closingEventIdentity = selectedEvent?.id || selectedEvent?.sourceKey;
      window.setTimeout(() => {
        if (workspaceTransitionRef.current) {
          workspaceTransitionRef.current = false;
          return;
        }
        window.scrollTo({ left: x, top: y, behavior: 'auto' });
        if (overlayIsMobilePresentation) {
          setSelectedEvent((current) => (
            shouldReleaseClosedMobileSelection(
              overlayOpenRef.current.drawer,
              current?.id || current?.sourceKey,
              closingEventIdentity,
            ) ? null : current
          ));
        }
        if (!overlayOpenRef.current.create && !overlayOpenRef.current.drawer && !overlayOpenRef.current.filters) {
          setPresentationLock(null);
        }
      }, overlayIsMobilePresentation ? 230 : 0);
    }
  };

  const openCreate = () => {
    overlayOpenRef.current.create = true;
    setPresentationLock((current) => current ?? viewportIsMobilePresentation);
    cronograma.create.reset();
    setCreateOpen(true);
  };

  const shell = useCronogramaShell();
  const registerCreateAction = shell?.registerCreateAction;
  const canManageEvents = cronograma.canManage;
  const openCreateRef = useRef(openCreate);
  openCreateRef.current = openCreate;

  useEffect(() => {
    if (!registerCreateAction) return;
    registerCreateAction(canManageEvents ? () => openCreateRef.current() : null);
    return () => registerCreateAction(null);
  }, [registerCreateAction, canManageEvents]);


  const handleCreateOpenChange = (open: boolean) => {
    overlayOpenRef.current.create = open;
    if (open) {
      openCreate();
      return;
    }
    setCreateOpen(false);
    window.setTimeout(() => {
      if (!overlayOpenRef.current.create && !overlayOpenRef.current.drawer && !overlayOpenRef.current.filters) {
        setPresentationLock(null);
      }
    }, overlayIsMobilePresentation ? 230 : 0);
  };

  const handleMobileFiltersOpenChange = useCallback((open: boolean) => {
    overlayOpenRef.current.filters = open;
    if (open) {
      setPresentationLock((current) => current ?? viewportIsMobilePresentation);
      return;
    }
    window.setTimeout(() => {
      if (!overlayOpenRef.current.create && !overlayOpenRef.current.drawer && !overlayOpenRef.current.filters) {
        setPresentationLock(null);
      }
    }, 230);
  }, [viewportIsMobilePresentation]);

  const notifySavedWithoutDate = (event: { date?: string | null }) => {
    if (event.date) return;
    toast.success('Evento salvo sem data', {
      description: 'Ele fica em Pendências › Sem data até receber uma data.',
      action: { label: 'Ver em Pendências', onClick: () => openPendingSection('no_date') },
    });
  };

  const handleSave = async (nextEvent: CronogramaEvent) => {
    const sourceEvent = sourceById.get(nextEvent.id)
      || (nextEvent.sourceKey ? sourceById.get(nextEvent.sourceKey) : undefined);
    if (sourceEvent) {
      const updated = await cronograma.update.mutateAsync({
        id: sourceEvent.id,
        updates: visualEventToSourceUpdates(nextEvent, sourceEvent),
      });
      const updatedEvent = adaptCronogramaEvent(updated, todayKey);
      setSelectedEvent(updatedEvent);
      if (updated.restaurantForwarding) toast.success(cronogramaSaveSuccessMessage(updated));
      notifySavedWithoutDate(updatedEvent);
      return;
    }
    const created = await cronograma.create.mutateAsync(visualEventToDraft(nextEvent));
    const createdEvent = adaptCronogramaEvent(created, todayKey);
    setSelectedEvent(createdEvent);
    notifyCreated(createdEvent, created.restaurantForwarding ? cronogramaSaveSuccessMessage(created) : undefined);
  };

  const handleDeleteEvent = async (event: CronogramaEvent) => {
    const sourceEvent = sourceById.get(event.id)
      || (event.sourceKey ? sourceById.get(event.sourceKey) : undefined);
    const targetId = sourceEvent?.id ?? event.id;
    try {
      await cronograma.deleteEvent.mutateAsync({
        id: targetId,
        expectedLockVersion: event.lockVersion ?? sourceEvent?.lockVersion,
      });
      setSelectedEvent(null);
      toast.success('Evento excluído.', {
        description: `${event.title} foi removido do cronograma e da agenda dos usuários conectados.`,
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível excluir o evento.',
      );
      throw error;
    }
  };


  const handleCompleteEvent = async (event: CronogramaEvent) => {
    if (!cronograma.canEditEvent(event.id)) {
      throw new Error(
        'A conclusão exige conexão com a base sincronizada. O evento foi mantido na Linha do tempo sem alterações.',
      );
    }
    const source = sourceById.get(event.id) ?? (event.sourceKey ? sourceById.get(event.sourceKey) : undefined);
    if (!source) throw new Error('Evento indisponível. Atualize o cronograma e tente novamente.');
    if (source.status === 'concluido') {
      if (event.status === 'completed') throw new Error('O evento já foi concluído. Reabra a ficha para conferir as alterações.');
      return;
    }
    const snapshot = adaptCronogramaEvent(source, todayKey);
    const key = getHarvestEventKey(snapshot);
    if (!harvestCompletion.prepare(snapshot)) throw new Error('A conclusão deste evento já está em andamento.');
    const animate = completionAnimationEventKeyRef.current === key;
    setCompletionAnnouncement(`Salvando a conclusão de ${snapshot.title}.`);
    try {
      // The editor may submit other edited fields along with the completed status.
      const updates = event.status === 'completed'
        ? visualEventToSourceUpdates(event, source)
        : { status: 'concluido' as const, lockVersion: event.lockVersion ?? source.lockVersion };
      const saved = await cronograma.update.mutateAsync({ id: source.id, updates });
      if (saved.status !== 'concluido') throw new Error('O servidor não confirmou a conclusão. Atualize o evento.');
      if (!pageMounted.current) return;
      if (animate && completionAnimationEventKeyRef.current === key) {
        drawerReturnFocusRef.current = document.getElementById('cronograma-view-panel');
        harvestCompletion.play(snapshot);
      } else {
        harvestCompletion.cancel(snapshot);
      }
      completionAnimationEventKeyRef.current = null;
      setCompletionAnnouncement(`${saved.title} foi movido para Eventos concluídos.`);
      toast.success('Evento movido para Eventos concluídos.', {
        description: saved.title,
        action: { label: 'Ver concluídos', onClick: () => setActiveView('completed') },
      });
    } catch (error) {
      if (pageMounted.current) {
        harvestCompletion.cancel(snapshot);
        setCompletionAnnouncement(`A conclusão de ${snapshot.title} não foi aplicada.`);
      }
      throw error;
    }
  };

  const handleCreateSubevent = async (input: CronogramaSubeventInput) => {
    if (!workspaceEvent) throw new Error('Evento principal não encontrado. Atualize a página e tente novamente.');
    const draft = visualSubeventToSourceDraft({
      title: input.title,
      description: input.description,
      date: input.date,
      endDate: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
      owner: input.responsible,
      status: input.status,
      priority: 'medium',
      commissionSlug: input.commissionSlug || undefined,
      storage: 'relational',
    }, workspaceEvent.subevents?.length ?? 0);
    const result = await cronograma.createSubevent.mutateAsync({
      eventId: (workspaceEvent.id || workspaceEvent.sourceKey)!,
      draft,
      requestId: input.requestId,
    });
    return result.mode;
  };

  const handleUpdateSubevent = async (subevent: CronogramaSubevent, input: CronogramaSubeventInput) => {
    if (!workspaceEvent || !subevent.id) {
      throw new Error('Não foi possível identificar este subevento. Atualize a página e tente novamente.');
    }
    const draft = visualSubeventToSourceDraft({
      ...subevent,
      title: input.title,
      description: input.description,
      date: input.date,
      endDate: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
      owner: input.responsible,
      status: input.status,
      commissionSlug: input.commissionSlug || undefined,
    }, subevent.sortOrder ?? 0);
    await cronograma.updateSubevent.mutateAsync({
      eventId: (workspaceEvent.id || workspaceEvent.sourceKey)!,
      subeventId: subevent.id,
      draft,
    });
  };

  const handleRemoveSubevent = async (subevent: CronogramaSubevent) => {
    if (!workspaceEvent || !subevent.id) {
      throw new Error('Não foi possível identificar este subevento. Atualize a página e tente novamente.');
    }
    await cronograma.deleteSubevent.mutateAsync({
      eventId: (workspaceEvent.id || workspaceEvent.sourceKey)!,
      subeventId: subevent.id,
    });
  };

  const handleSaveSubeventPlan = async (items: CronogramaSubeventPlanDraft[]) => {
    if (!workspaceEvent) throw new Error('Evento principal não encontrado. Atualize a página e tente novamente.');
    const existingCount = workspaceEvent.subevents?.length ?? 0;
    await cronograma.saveSubeventPlan.mutateAsync({
      eventId: (workspaceEvent.id || workspaceEvent.sourceKey)!,
      subevents: items.map((item, index) => {
        const draft = visualSubeventToSourceDraft({
          id: item.id,
          title: item.title,
          description: item.description,
          date: item.date,
          endDate: item.date,
          startTime: item.startTime,
          endTime: item.endTime,
          owner: (item.responsiblesRel ?? []).find((link) => link.isPrimary)?.name
            ?? (item.responsiblesRel ?? [])[0]?.name
            ?? item.responsible,
          status: item.status,
          priority: 'medium',
          commissionSlug: (item.commissionsRel ?? []).find((link) => link.isPrimary)?.commissionSlug
            ?? (item.commissionsRel ?? [])[0]?.commissionSlug
            ?? item.commissionSlug
            ?? undefined,
          storage: 'relational',
        }, item.id ? index : existingCount + index);
        return {
          id: item.id,
          title: draft.title,
          description: draft.description,
          start_date: draft.startDate,
          end_date: draft.endDate,
          start_time: draft.startTime,
          end_time: draft.endTime,
          status: draft.status,
          priority: draft.priority,
          commission_slug: draft.commissionSlug,
          responsible_name: draft.responsibleName,
          sort_order: draft.sortOrder,
          commissions: (item.commissionsRel ?? []).map((link) => ({
            commission_id: link.commissionId ?? null,
            commission_slug: link.commissionSlug ?? null,
            commission_name: link.commissionName ?? null,
            relation_role: link.isPrimary ? ('principal' as const) : ('participante' as const),
          })),
          responsibles: (item.responsiblesRel ?? []).map((link) => ({
            person_id: link.personId ?? null,
            user_id: link.personId ? null : link.userId ?? null,
            name: link.name ?? null,
            role: link.role ?? null,
            is_primary: link.isPrimary ?? false,
            responsible_type: link.responsibleType ?? (link.userId ? ('member' as const) : ('external' as const)),
          })),
          actions: item.actions.map((action, position) => ({
            title: action.title.trim(),
            start_time: action.startTime || null,
            notes: action.notes ?? null,
            responsible_name: action.responsibleName?.trim() || null,
            commission_slug: action.commissionSlug ?? null,
            commission_name: action.commissionName ?? null,
            is_done: action.isDone ?? false,
            sort_order: position,
          })),
          provisions: item.provisions.map((provision, position) => ({
            description: provision.description.trim(),
            responsible_name: provision.responsibleName?.trim() || null,
            commission_slug: provision.commissionSlug ?? null,
            commission_name: provision.commissionName ?? null,
            note: provision.note ?? null,
            is_done: provision.isDone ?? false,
            sort_order: position,
          })),
          guests: item.guests.map((guest, position) => ({
            name: guest.name.trim(),
            category: guest.category ?? null,
            sort_order: position,
          })),
          budget: (item.budget ?? []).map((line, position) => ({
            item: line.item.trim(),
            supplier: line.supplier?.trim() || null,
            amount: Math.max(0, Number(line.amount) || 0),
            sort_order: position,
          })),
        };
      }),
    });
  };

  const prepareNewEvent = (event: CronogramaEvent) => {
    const id = event.id || `custom-${crypto.randomUUID()}`;
    return {
      ...event,
      id,
      sourceKey: event.sourceKey ?? `manual-${id}`,
      isOfficial: false,
      isMain: false,
    };
  };

  const notifyCreated = (event: CronogramaEvent, message?: string) => {
    if (event.date || message) {
      toast.success(message || 'Evento criado.', {
        style: { color: '#145233', background: '#ecfdf3', borderColor: '#9edbbb' },
      });
    }
    notifySavedWithoutDate(event);
  };

  const handleCreate = (event: CronogramaEvent) => {
    const nextEvent = prepareNewEvent(event);
    cronograma.create.mutate(visualEventToDraft(nextEvent), {
      onSuccess: (sourceEvent) => {
        const createdEvent = adaptCronogramaEvent(sourceEvent, todayKey);
        notifyCreated(createdEvent, sourceEvent.restaurantForwarding ? cronogramaSaveSuccessMessage(sourceEvent) : undefined);
        overlayOpenRef.current.create = false;
        setCreateOpen(false);
        openEvent(createdEvent);
      },
    });
  };

  const handleMobileCreate = async (event: CronogramaEvent) => {
    const created = await cronograma.create.mutateAsync(visualEventToDraft(prepareNewEvent(event)));
    const createdEvent = adaptCronogramaEvent(created, todayKey);
    notifyCreated(createdEvent, created.restaurantForwarding ? cronogramaSaveSuccessMessage(created) : undefined);
    setPendingCreatedEvent(createdEvent);
  };

  useEffect(() => {
    if (createOpen || !pendingCreatedEvent) return;
    const timeout = window.setTimeout(() => {
      if (
        overlayOpenRef.current.create
        || overlayOpenRef.current.drawer
        || overlayOpenRef.current.filters
      ) {
        setPendingCreatedEvent(null);
        return;
      }
      setPendingCreatedEvent(null);
      openEvent(pendingCreatedEvent, false, 'created');
    }, 230);
    return () => window.clearTimeout(timeout);
  }, [createOpen, openEvent, pendingCreatedEvent]);

  const preferredCalendarYear = filters.year === 'all' ? undefined : filters.year;
  const operationalContent = (
    <>
      {completedMonth && (
        <div className="cronograma-agenda-scope">
          <span>Concluídos com início em {new Intl.DateTimeFormat('pt-BR', {
            month: 'long', year: 'numeric', timeZone: 'UTC',
          }).format(new Date(completedMonth + '-01T12:00Z'))}</span>
          <Button type="button" variant="outline" className="min-h-11" onClick={clearClosing}>
            Limpar mês
          </Button>
        </div>
      )}
      {agendaMode === 'volunteers' && (
        <div className="cronograma-agenda-scope" role="status">
          <span> Sala dos Voluntários</span>
          <small>Eventos do local, com os filtros atuais.</small>
        </div>
      )}
      {!missingClosing && (
        <p className="sr-only" aria-live="polite">
          Exibindo {filteredEvents.length} de {eventsForView.length} {eventsForView.length === 1 ? 'evento' : 'eventos'}.
        </p>
      )}

      {(cronograma.isSeedFallback || cronograma.listRefreshFailed || cronograma.pendingRelationshipCount > 0) && !cronograma.isLoading && (
        <div className="cronograma-sync-alert" role={cronograma.isSeedFallback ? 'alert' : 'status'}>
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">
              {cronograma.pendingRelationshipCount > 0
                ? `${cronograma.pendingRelationshipCount} ${cronograma.pendingRelationshipCount === 1 ? 'conexão aguarda' : 'conexões aguardam'} sincronização`
                : cronograma.listRefreshFailed && !cronograma.isSeedFallback
                  ? 'A lista não foi atualizada agora'
                  : 'Exibindo a base oficial consolidada'}
            </p>
            <p className="mt-0.5 text-xs opacity-80">
              {cronograma.pendingRelationshipCount > 0
                ? 'Os rascunhos estão preservados neste dispositivo e sairão da fila somente após confirmação do servidor.'
                : cronograma.listRefreshFailed && !cronograma.isSeedFallback
                  ? 'Mostrando a última versão carregada. Você pode continuar cadastrando e editando eventos.'
                  : 'A sincronização online não respondeu. Nenhum dado foi descartado.'}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (cronograma.pendingRelationshipCount > 0) {
                void cronograma.retryRelationships().catch(() => undefined);
                return;
              }
              void cronograma.refetch();
            }}
            disabled={cronograma.isRefreshing || cronograma.isSyncingRelationships}
            className="h-8 rounded-lg bg-white/70 text-xs"
          >
            {cronograma.isRefreshing || cronograma.isSyncingRelationships
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : <RefreshCw className="h-3.5 w-3.5" />}
            {cronograma.pendingRelationshipCount > 0 ? 'Sincronizar agora' : 'Tentar novamente'}
          </Button>
        </div>
      )}

      {cronograma.isLoading && persistedEvents.length === 0 ? (
        <CronogramaTimelineSkeleton />
      ) : (
        <ViewContentTransition
          view={activeView}
          ariaLabel={contentIsMobilePresentation
            ? CRONOGRAMA_VIEW_LABELS[activeView]
            : undefined}
        >
          {activeView === 'overview' && (
            <Suspense fallback={<DashboardLoadingState />}>
              <CronogramaDashboardBoard
                report={{
                  events,
                  mode: agendaMode,
                  source: cronograma,
                  org,
                  selection: reportSelection,
                }}
                model={dashboardModel}
                logStatus={dashboardActivity.status}
                isFallback={cronograma.isSeedFallback}
                onOpenEvent={(event) => openEvent(event)}
                onDrilldown={handleDashboardDrilldown}
                onRetryActivity={() => {
                  void dashboardActivity.refetch();
                }}
              />
            </Suspense>
          )}

          {activeView === 'timeline' && (
            <button type="button" className="cronograma-harvest-history focus-ring" onClick={() => setActiveView('completed')}>
              <History size={16} aria-hidden="true" />Eventos concluídos <strong>{eventBuckets.completed.length}</strong>
            </button>
          )}
          {activeView === 'timeline' && (
            contentIsMobilePresentation ? (
              <MobileCronogramaTimeline
                events={filteredEvents}
                allEvents={events}
                onOpen={(event) => openEvent(event, false, 'complete')}
                onClearFilters={clearFilters}
                onReturnToFullCycle={returnToFullCycle}
                onOpenUndated={() => openPendingSection('no_date')}
                requestedYear={requestedTimelineYear}
                requestedMonth={requestedTimelineMonth}
                temporalFocusKey={mobileFocusKey}
                datasetScopeKey={agendaMode}
                preferredTemporalYear={preferredTemporalYear}
                onPositionChange={handleTimelinePositionChange}
                todayKey={todayKey}
                harvestJobs={timelineJobs}
              />
            ) : (
              <CronogramaTimelineBoard
                events={filteredEvents}
                allEvents={events}
                selectedEventId={selectedEvent?.id ?? null}
                onOpen={(event) => openEvent(event, false, 'complete')}
                onClearFilters={clearFilters}
                onReturnToFullCycle={returnToFullCycle}
                onOpenUndated={() => openPendingSection('no_date')}
                requestedYear={requestedTimelineYear}
                requestedMonth={requestedTimelineMonth}
                temporalFocusKey={temporalFocusKey}
                datasetScopeKey={agendaMode}
                preferredTemporalYear={preferredTemporalYear}
                onPositionChange={handleTimelinePositionChange}
                todayKey={todayKey}
                harvestJobs={timelineJobs}
              />
            )
          )}

          {activeView === 'completed' && !missingClosing && (
            contentIsMobilePresentation ? (
              <MobileCronogramaTimeline
                events={filteredEvents}
                allEvents={events}
                onOpen={(event) => openEvent(event)}
                onClearFilters={clearFilters}
                onReturnToFullCycle={returnToFullCycle}
                requestedYear={requestedTimelineYear}
                requestedMonth={requestedTimelineMonth}
                temporalFocusKey={mobileFocusKey}
                datasetScopeKey={agendaMode}
                preferredTemporalYear={preferredTemporalYear}
                onPositionChange={handleTimelinePositionChange}
                todayKey={todayKey}
                variant="completed"
              />
            ) : (
              <CronogramaTimelineBoard
                events={filteredEvents}
                allEvents={events}
                selectedEventId={selectedEvent?.id ?? null}
                onOpen={(event) => openEvent(event)}
                onClearFilters={clearFilters}
                onReturnToFullCycle={returnToFullCycle}
                requestedYear={requestedTimelineYear}
                requestedMonth={requestedTimelineMonth}
                temporalFocusKey={temporalFocusKey}
                datasetScopeKey={agendaMode}
                preferredTemporalYear={preferredTemporalYear}
                onPositionChange={handleTimelinePositionChange}
                todayKey={todayKey}
                variant="completed"
              />
            )
          )}

          {activeView === 'calendar' && (
            <CalendarMonthView
              events={filteredEvents}
              preferredYear={preferredCalendarYear}
              onOpen={(event) => openEvent(event)}
              onEdit={openWorkspace}
            />
          )}

          {activeView === 'undated' && (
            <UndatedBoard
              events={filteredEvents}
              todayKey={todayKey}
              section={pendingSection}
              onSectionChange={openPendingSection}
              onOpen={(event) => openEvent(event)}
              onEdit={openWorkspace}
            />
          )}
        </ViewContentTransition>
      )}
    </>
  );

  return (
    <main
      id="cronograma-main"
      className={`cronograma-page min-h-screen ${workspaceIdentity ? '' : 'pb-10'}`}
      data-presentation={contentIsMobilePresentation ? 'mobile' : 'desktop'}
      data-agenda-mode={agendaMode}
    >
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {completionAnnouncement}
      </span>
      {workspaceIdentity ? (
        workspaceEvent ? (
          <Suspense fallback={<WorkspaceLoadingState />}>
            <EventRelationshipWorkspace
              event={workspaceEvent}
              onBack={closeWorkspace}
              onSaveEvent={handleSave}
              onCreateSubevent={handleCreateSubevent}
              onUpdateSubevent={handleUpdateSubevent}
              onRemoveSubevent={handleRemoveSubevent}
              onSaveSubeventPlan={handleSaveSubeventPlan}
              canManage={cronograma.canManage}
              canEditMain={cronograma.canEditEvent(workspaceEvent.id)}
              canDeleteSubevents={cronograma.canDeleteSubevents}
              relationshipsUnavailable={cronograma.relationshipSyncUnavailable}
              pendingRelationshipCount={cronograma.pendingRelationshipCount}
              failedRelationshipCount={cronograma.failedRelationshipCount}
              isSyncingRelationships={cronograma.isSyncingRelationships}
              onRetryRelationships={cronograma.retryRelationships}
            />
          </Suspense>
        ) : (
          <div className="flex min-h-[60vh] items-center justify-center" role="status">
            {cronograma.isLoading ? (
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Preparando workspace…
              </span>
            ) : (
              <div className="max-w-md rounded-2xl border border-border/50 bg-white p-6 text-center shadow-sm">
                <h1 className="text-lg font-black">Evento não encontrado</h1>
                <p className="mt-2 text-sm text-muted-foreground">O registro pode ter sido atualizado ou removido por outra pessoa.</p>
                <Button type="button" variant="outline" onClick={closeWorkspace} className="mt-4 rounded-xl">Voltar ao cronograma</Button>
              </div>
            )}
          </div>
        )
      ) : (
      <>
      {contentIsMobilePresentation ? (
        <MobileCronogramaErrorBoundary
          resetKey={`${activeView}:${events.length}:${cronograma.isLoading ? 'loading' : 'ready'}`}
          onRetry={() => cronograma.refetch()}
        >
          <CronogramaCycleSlotProvider>
            <div className="cronograma-mobile-experience mx-auto flex w-full min-w-0 flex-col gap-2.5 overflow-x-clip px-3">
              <MobileCronogramaFilters
                leading={(
                  <>
                    <MobileViewSwitcher activeView={activeView} onChange={setActiveView} />
                    <CronogramaCycleSlotTarget className="cronograma-mobile-cycle-slot" />
                  </>
                )}
                filters={filters}
                events={events}
                onChange={applyFilters}
                onClear={clearFilters}
                resultCount={filteredEvents.length}
                totalCount={eventsForView.length}
                syncing={cronograma.isRefreshing}
                onOverlayOpenChange={handleMobileFiltersOpenChange}
              />
              {operationalContent}
            </div>
          </CronogramaCycleSlotProvider>
        </MobileCronogramaErrorBoundary>
      ) : (
        <CronogramaCycleSlotProvider>
          <div className="cronograma-workbench flex w-full gap-4">
            <CronogramaSideNav
              activeView={activeView}
              onChange={setActiveView}
              filters={(
                <CronogramaFiltersTrigger
                  filters={filters}
                  events={events}
                  onChange={applyFilters}
                  onClear={clearFilters}
                  resultCount={filteredEvents.length}
                  syncing={cronograma.isRefreshing}
                />
              )}
            />

            <div className="cronograma-workbench__content flex min-w-0 flex-1 flex-col gap-3">
              {activeView !== 'timeline' && activeView !== 'completed' && (
                <CronogramaCycleBar
                  label="Visão operacional"
                  title={CRONOGRAMA_VIEW_LABELS[activeView]}
                />
              )}

              {operationalContent}
            </div>
          </div>
        </CronogramaCycleSlotProvider>
      )}





      {overlayIsMobilePresentation ? (
        <MobileCronogramaErrorBoundary
          resetKey={`${selectedEvent?.id ?? 'none'}:${drawerOpen ? 'open' : 'closed'}`}
          onRetry={() => handleDrawerOpenChange(false)}
        >
          <MobileEventScreen
            event={selectedEvent}
            open={drawerOpen}
            onOpenChange={handleDrawerOpenChange}
            onSave={handleSave}
            onComplete={handleCompleteEvent}
            onEditWorkspace={openWorkspace}
            onDelete={handleDeleteEvent}
            startInEdit={drawerStartsEditing}
            canManage={Boolean(selectedEvent && cronograma.canEditEvent(selectedEvent.id))}
            canDelete={Boolean(selectedEvent && cronograma.canDeleteEvent(selectedEvent.id))}
            returnFocusRef={drawerReturnFocusRef}
            history={eventHistory.entries}
            historyLoading={eventHistory.isLoading}
            historyError={eventHistory.error}
            canViewHistory={eventHistory.canViewHistory}
            sourceUnavailable={selectedSourceUnavailable}
            meetingIntelligence={meetingIntelligence}
            canEditLinks={meetingAccess?.can_edit_links === true}
          />
        </MobileCronogramaErrorBoundary>
      ) : (
        <EventDrawer
          event={selectedEvent}
          open={drawerOpen}
          onOpenChange={handleDrawerOpenChange}
          onSave={handleSave}
          onComplete={handleCompleteEvent}
          onEditWorkspace={openWorkspace}
          onDelete={handleDeleteEvent}
          startInEdit={drawerStartsEditing}
          canManage={Boolean(selectedEvent && cronograma.canEditEvent(selectedEvent.id))}
          canDelete={Boolean(selectedEvent && cronograma.canDeleteEvent(selectedEvent.id))}
          returnFocusRef={drawerReturnFocusRef}
          history={eventHistory.entries}
          historyLoading={eventHistory.isLoading}
          historyError={eventHistory.error}
          canViewHistory={eventHistory.canViewHistory}
          meetingIntelligence={meetingIntelligence}
          canEditLinks={meetingAccess?.can_edit_links === true}
        />
      )}


      {overlayIsMobilePresentation ? (
        <MobileCreateEventScreen
          open={createOpen}
          onOpenChange={handleCreateOpenChange}
          onSubmit={handleMobileCreate}
          isSaving={cronograma.create.isPending}
          submitError={cronograma.create.error instanceof Error ? cronograma.create.error.message : null}
          defaultYear={mobileCreationYear}
        />
      ) : (
        <Dialog open={createOpen} onOpenChange={handleCreateOpenChange}>
          <DialogContent className="cronograma-create-dialog max-w-3xl">
            <DialogHeader className="cronograma-create-dialog__header">
              <DialogTitle className="cronograma-create-dialog__title">
                <span className="cronograma-create-dialog__badge" aria-hidden="true">
                  <CalendarDays />
                </span>
                Novo evento
              </DialogTitle>
              <DialogDescription className="sr-only">
                Formulário de cadastro de evento do cronograma.
              </DialogDescription>
            </DialogHeader>

            <div className="overflow-y-auto pr-1">
              <EventForm
                onSubmit={handleCreate}
                onCancel={() => handleCreateOpenChange(false)}
                submitLabel="Criar evento"
                isSaving={cronograma.create.isPending}
                submitError={cronograma.create.error instanceof Error ? cronograma.create.error.message : null}
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
      </>
      )}
    </main>
  );
}

function WorkspaceLoadingState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4" role="status">
      <div className="glass-panel flex items-center gap-3 rounded-2xl px-5 py-4 text-sm font-semibold text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        Preparando conexões do evento…
      </div>
    </div>
  );
}

function DashboardLoadingState() {
  return (
    <div className="grid gap-3" role="status" aria-label="Preparando Dashboard executivo">
      <div className="h-44 animate-pulse rounded-2xl border border-border/50 bg-white/65 motion-reduce:animate-none" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-xl border border-border/50 bg-white/65 motion-reduce:animate-none"
          />
        ))}
      </div>
      <span className="sr-only">Preparando indicadores, gráficos e análises do cronograma.</span>
    </div>
  );
}
