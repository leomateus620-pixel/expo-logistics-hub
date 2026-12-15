import type {
  CronogramaEvent,
  CronogramaFilters,
  CronogramaStatus,
  CronogramaView,
} from '@/components/cronograma-eventos/types';
import { eventCoversMonthNumber, eventOverlapsRange } from '@/lib/cronograma-event-period';

export { eventCoversDay, eventCoversMonthNumber, eventOverlapsRange, getEventPeriod } from '@/lib/cronograma-event-period';

const DAY_MS = 86_400_000;
export const CRONOGRAMA_TIME_ZONE = 'America/Sao_Paulo';

export type CronogramaPrimaryView = 'timeline' | 'completed' | 'undated';

export interface CronogramaTimelineBuckets {
  timeline: CronogramaEvent[];
  completed: CronogramaEvent[];
  undated: CronogramaEvent[];
}

function normalizeSearch(value: string | null | undefined) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

function toUtcDate(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

function fromUtcDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function getTodayKey(reference = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CRONOGRAMA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(reference);
}

export function addDays(dateKey: string, amount: number) {
  const date = toUtcDate(dateKey);
  date.setUTCDate(date.getUTCDate() + amount);
  return fromUtcDate(date);
}

export function differenceInCalendarDays(dateKey: string, baseKey: string) {
  return Math.round((toUtcDate(dateKey).getTime() - toUtcDate(baseKey).getTime()) / DAY_MS);
}

export function isCronogramaDateKey(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromUtcDate(toUtcDate(value)) === value;
}

export function getCronogramaEventDeadline(
  event: Pick<CronogramaEvent, 'date' | 'endDate'>,
) {
  if (
    isCronogramaDateKey(event.endDate)
    && (!isCronogramaDateKey(event.date) || event.endDate >= event.date)
  ) return event.endDate;
  return isCronogramaDateKey(event.date) ? event.date : null;
}

export function isCronogramaEventOverdue(
  event: Pick<CronogramaEvent, 'date' | 'endDate' | 'status'>,
  todayKey = getTodayKey(),
) {
  const deadline = getCronogramaEventDeadline(event);
  return Boolean(
    deadline
    && deadline < todayKey
    && !['completed', 'cancelled', 'rescheduled'].includes(event.status),
  );
}

export function deriveOperationalStatus(
  event: Pick<CronogramaEvent, 'date' | 'status'> & Partial<Pick<CronogramaEvent, 'endDate'>>,
  todayKey = getTodayKey(),
): CronogramaStatus {
  if (event.status === 'completed' || event.status === 'cancelled' || event.status === 'rescheduled') {
    return event.status;
  }
  if (!event.date) return 'undated';
  if (event.status === 'in_progress' || event.status === 'blocked' || event.status === 'in_definition') {
    return event.status;
  }
  const effectiveEndDate = event.endDate && event.endDate >= event.date
    ? event.endDate
    : event.date;
  if (effectiveEndDate < todayKey) return 'overdue';
  return event.status;
}

/**
 * Classifies an event for the three flagship views without mutating its
 * persisted status. Explicit completion wins; otherwise undated items stay in
 * the operational backlog and dated items before today move to the archive.
 */
export function classifyCronogramaEvent(
  event: Pick<CronogramaEvent, 'date' | 'endDate' | 'status'>,
  todayKey = getTodayKey(),
): CronogramaPrimaryView {
  if (event.status === 'completed') return 'completed';
  if (!event.date) return 'undated';
  const effectiveEndDate = event.endDate && event.endDate >= event.date
    ? event.endDate
    : event.date;
  if (effectiveEndDate < todayKey) return 'completed';
  return 'timeline';
}

export function partitionCronogramaEvents(
  events: CronogramaEvent[],
  todayKey = getTodayKey(),
): CronogramaTimelineBuckets {
  return events.reduce<CronogramaTimelineBuckets>((buckets, event) => {
    buckets[classifyCronogramaEvent(event, todayKey)].push(event);
    return buckets;
  }, { timeline: [], completed: [], undated: [] });
}

export function buildCronogramaViewSearchParams(
  current: URLSearchParams,
  currentView: CronogramaView,
  nextView: CronogramaView,
  pendingSection?: 'sem-data',
) {
  const next = new URLSearchParams(current);
  // Seção interna de Pendências; só sobrevive quando pedida explicitamente.
  next.delete('pendencias');
  if (nextView === 'undated' && pendingSection) next.set('pendencias', pendingSection);
  if (currentView !== nextView) {
    next.delete('timelineYear');
    next.delete('timelineMonth');
    next.delete('completedMonth');
  }
  if (nextView === 'timeline') next.delete('view');
  else next.set('view', nextView);
  return next;
}

export function resetCronogramaTemporalFilters(filters: CronogramaFilters) {
  if (
    filters.month === 'all'
    && filters.period === 'all'
    && !filters.fromDate
    && !filters.toDate
  ) return filters;

  return {
    ...filters,
    month: 'all' as const,
    period: 'all' as const,
    fromDate: '',
    toDate: '',
  };
}

export function monthKeyFromDate(date: string) {
  return date.slice(0, 7);
}

export function getInitialTimelineMonth(events: CronogramaEvent[], todayKey = getTodayKey()) {
  const dated = events
    .filter((event): event is CronogramaEvent & { date: string } => Boolean(event.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const currentMonth = todayKey.slice(0, 7);
  if (dated.some((event) => monthKeyFromDate(event.date) === currentMonth)) return currentMonth;
  return dated.find((event) => event.date >= todayKey)?.date.slice(0, 7)
    ?? dated.at(-1)?.date.slice(0, 7)
    ?? currentMonth;
}

export function groupTimelineByMonth(events: CronogramaEvent[]) {
  const grouped = new Map<string, CronogramaEvent[]>();
  events
    .filter((event): event is CronogramaEvent & { date: string } => Boolean(event.date))
    .sort((a, b) => `${a.date}-${a.startTime ?? '99:99'}`.localeCompare(`${b.date}-${b.startTime ?? '99:99'}`))
    .forEach((event) => {
      const key = monthKeyFromDate(event.date);
      const month = grouped.get(key) ?? [];
      month.push(event);
      grouped.set(key, month);
    });
  return grouped;
}

export function getSubeventProgress(event: Pick<CronogramaEvent, 'subevents'>) {
  const actionable = (event.subevents ?? []).filter((subevent) => subevent.status !== 'cancelled');
  const completed = actionable.filter((subevent) => subevent.status === 'completed').length;
  return {
    completed,
    total: actionable.length,
    percent: actionable.length ? Math.round((completed / actionable.length) * 100) : 0,
  };
}

export function getMonthOperationalSummary(
  events: CronogramaEvent[],
  todayKey = getTodayKey(),
) {
  const completed = events.filter((event) => event.status === 'completed').length;
  const overdue = events.filter((event) => isCronogramaEventOverdue(event, todayKey)).length;
  const pending = events.filter((event) => !['completed', 'cancelled', 'rescheduled'].includes(event.status)).length;
  return {
    total: events.length,
    completed,
    overdue,
    pending,
    nearestDate: events.find((event) => event.date)?.date ?? null,
  };
}

export function getCountdownLabel(date: string | null, todayKey = getTodayKey()) {
  if (!date) return 'Data a definir';
  const days = differenceInCalendarDays(date, todayKey);
  if (days === 0) return 'Hoje';
  if (days === 1) return 'Amanhã';
  if (days > 1) return `Em ${days} dias`;
  return `${Math.abs(days)} dias atrás`;
}

export function getTimelineSnapshot(events: CronogramaEvent[], todayKey = getTodayKey()) {
  const dated = events.filter((event): event is CronogramaEvent & { date: string } => Boolean(event.date));
  const active = dated.filter((event) => !['cancelled', 'rescheduled'].includes(event.status));
  const completed = active.filter((event) => event.status === 'completed').length;
  const upcoming = active
    .filter((event) => event.date >= todayKey && !['completed', 'cancelled'].includes(event.status))
    .sort((a, b) => a.date.localeCompare(b.date));
  const edition = [...events]
    .filter((event) => event.date && /fenasoja 2028/i.test(event.title) && (event.isMain || event.isOfficial))
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))[0] ?? null;

  return {
    nextAction: upcoming[0] ?? null,
    nextOfficialAction: upcoming.find((event) => event.isOfficial || event.isMain) ?? upcoming[0] ?? null,
    edition,
    overdue: events.filter((event) => isCronogramaEventOverdue(event, todayKey)).length,
    undated: events.filter((event) => !event.date).length,
    missingOwner: events.filter((event) => !event.owner).length,
    completed,
    actionable: active.length,
    progress: active.length ? Math.round((completed / active.length) * 100) : 0,
  };
}

function startOfWeek(todayKey: string) {
  const date = toUtcDate(todayKey);
  const day = date.getUTCDay();
  const distanceToMonday = day === 0 ? -6 : 1 - day;
  return addDays(todayKey, distanceToMonday);
}

export function filterTimelineEvents(
  events: CronogramaEvent[],
  filters: CronogramaFilters,
  todayKey = getTodayKey(),
) {
  const query = normalizeSearch(filters.query.trim());
  const weekStart = startOfWeek(todayKey);
  const weekEnd = addDays(weekStart, 6);
  const next30 = addDays(todayKey, 30);

  return events.filter((event) => {
    if (filters.scopeEventIds?.length && !filters.scopeEventIds.includes(event.id)) return false;
    if (query) {
      const haystack = normalizeSearch([
        event.title,
        event.summary,
        event.location,
        event.owner,
        event.commission,
        event.pendingReason,
        event.decisionNeeded,
        event.sourceSheet,
      ].filter(Boolean).join(' '));
      if (!haystack.includes(query)) return false;
    }
    if (filters.year !== 'all' && event.year !== filters.year) return false;
    /** Multi-day events match any month they cover, never duplicated. */
    if (filters.month !== 'all' && !eventCoversMonthNumber(event, filters.month)) return false;
    if (filters.category !== 'all' && event.category !== filters.category) return false;
    if (filters.status !== 'all' && event.status !== filters.status) return false;
    if (filters.priority !== 'all' && event.priority !== filters.priority) return false;
    if (filters.commission !== 'all' && event.commission !== filters.commission) return false;
    if (filters.owner !== 'all' && event.owner !== filters.owner) return false;
    if (filters.officialOnly && !event.isOfficial && !event.isMain) return false;
    if (filters.missingOwner && event.owner) return false;
    if ((filters.fromDate || filters.toDate) && !eventOverlapsRange(event, filters.fromDate || null, filters.toDate || null)) return false;

    if (filters.period === 'today' && !eventOverlapsRange(event, todayKey, todayKey)) return false;
    if (filters.period === 'week' && !eventOverlapsRange(event, weekStart, weekEnd)) return false;
    if (filters.period === '30days' && !eventOverlapsRange(event, todayKey, next30)) return false;
    if (
      filters.period === 'upcoming'
      && (!eventOverlapsRange(event, todayKey, null) || ['completed', 'cancelled', 'rescheduled'].includes(event.status))
    ) return false;
    if (filters.period === 'overdue') {
      if (!isCronogramaEventOverdue(event, todayKey)) return false;
    }
    if (filters.period === 'undated' && event.date) return false;
    return true;
  });
}
