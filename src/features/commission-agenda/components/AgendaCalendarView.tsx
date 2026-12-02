import { useRef, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AgendaEventViewModel, AgendaMonthFilter } from '../types';
import { MONTH_LONG_LABELS, formatDayHeading, getDateParts, toDateKey } from '../lib/agenda-presentation';
import { AgendaEventCompactCard } from './AgendaEventCard';
import { AgendaEmptyState } from './AgendaStates';
import { IconButton, WorkspaceButton } from './primitives';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface AgendaCalendarViewProps {
  events: AgendaEventViewModel[];
  year: number;
  month: AgendaMonthFilter;
  todayKey: string;
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
  onMonthChange: (month: number, year: number) => void;
  onOpenEvent?: (event: AgendaEventViewModel) => void;
  className?: string;
}

export function AgendaCalendarView({ events, year, month, todayKey, selectedDay, onSelectDay, onMonthChange, onOpenEvent, className }: AgendaCalendarViewProps) {
  const today = getDateParts(todayKey);
  const firstDatedEvent = events.find((event) => event.date && event.date.slice(0, 4) === String(year));
  const resolvedMonth = month === 'all'
    ? (today.year === year ? today.month : firstDatedEvent ? getDateParts(firstDatedEvent.date).month : 1)
    : month;
  const monthKey = `${year}-${String(resolvedMonth).padStart(2, '0')}`;
  const monthName = MONTH_LONG_LABELS[resolvedMonth - 1];
  const dayCount = new Date(year, resolvedMonth, 0).getDate();
  const firstDay = new Date(year, resolvedMonth - 1, 1).getDay();
  const cellCount = Math.ceil((dayCount + firstDay) / 7) * 7;
  const [keyboardDay, setKeyboardDay] = useState<string>();
  const dayButtons = useRef(new Map<string, HTMLButtonElement>());
  const activeDay = selectedDay?.startsWith(monthKey) ? selectedDay : null;
  const tabDay = keyboardDay?.startsWith(monthKey) ? keyboardDay : activeDay ?? (todayKey.startsWith(monthKey) ? todayKey : `${monthKey}-01`);

  const matchesDay = (event: AgendaEventViewModel, date: string) => Boolean(event.date && event.date <= date && (event.endDate ?? event.date) >= date);
  const listEvents = activeDay
    ? events.filter((event) => matchesDay(event, activeDay))
    : events.filter((event) => !event.date || (
        event.date <= `${monthKey}-${dayCount}` && (event.endDate ?? event.date) >= `${monthKey}-01`
      ));

  const step = (delta: number) => {
    const date = new Date(year, resolvedMonth - 1 + delta, 1);
    onSelectDay(null);
    onMonthChange(date.getMonth() + 1, date.getFullYear());
  };

  const moveDay = (event: KeyboardEvent, day: number) => {
    const offsets: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    const nextDay = day + offset;
    if (nextDay < 1 || nextDay > dayCount) return;
    event.preventDefault();
    const key = `${monthKey}-${String(nextDay).padStart(2, '0')}`;
    setKeyboardDay(key);
    dayButtons.current.get(key)?.focus();
  };

  return (
    <div className={cn('ws-card ua-calendar', className)}>
      <div className="ua-calendar__header">
        <IconButton icon={ChevronLeft} label="Mês anterior" onClick={() => step(-1)} />
        <h3 className="ws-section-title" aria-live="polite">{monthName} {year}</h3>
        <IconButton icon={ChevronRight} label="Próximo mês" onClick={() => step(1)} />
      </div>

      <div className="ua-calendar__grid" role="group" aria-label={`Dias de ${monthName} de ${year}`}>
        {WEEKDAYS.map((label) => <span key={label} className="ua-calendar__weekday ws-caption">{label}</span>)}
        {Array.from({ length: cellCount }, (_, index) => {
          const day = index + 1 - firstDay;
          const key = toDateKey(new Date(year, resolvedMonth - 1, day));
          const outside = day < 1 || day > dayCount;
          if (outside) return <span key={key} aria-hidden="true" />;
          const dayEvents = events.filter((event) => matchesDay(event, key));
          const statuses = Array.from(new Set(dayEvents.map((event) => event.status))).slice(0, 3);
          return (
            <button
              key={key}
              ref={(node) => { if (node) dayButtons.current.set(key, node); else dayButtons.current.delete(key); }}
              type="button"
              className="ua-calendar__day ws-focus"
              data-today={key === todayKey || undefined}
              aria-current={key === todayKey ? 'date' : undefined}
              aria-pressed={key === activeDay}
              aria-label={`${formatDayHeading(key)}, ${dayEvents.length} ${dayEvents.length === 1 ? 'evento' : 'eventos'}`}
              tabIndex={key === tabDay ? 0 : -1}
              onFocus={() => setKeyboardDay(key)}
              onKeyDown={(event) => moveDay(event, day)}
              onClick={() => onSelectDay(key === activeDay ? null : key)}
            >
              <span>{day}</span>
              {statuses.length > 0 && (
                <span className="ua-calendar__dots" aria-hidden="true">
                  {statuses.map((status) => <span key={status} className="ua-calendar__dot" data-status={status} />)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid gap-2">
        <div className="ua-calendar__selection">
          <p className="ws-label px-1" aria-live="polite">{activeDay ? formatDayHeading(activeDay) : `Eventos de ${monthName}`}</p>
          {activeDay && <WorkspaceButton size="sm" variant="ghost" onClick={() => onSelectDay(null)}>Ver mês</WorkspaceButton>}
          {activeDay !== todayKey && <WorkspaceButton size="sm" variant="ghost" onClick={() => {
            setKeyboardDay(todayKey);
            onSelectDay(todayKey);
            onMonthChange(today.month, today.year);
          }}>Hoje</WorkspaceButton>}
        </div>
        {listEvents.length === 0 ? (
          <AgendaEmptyState compact title="Sem eventos neste período" detail="Escolha outro dia ou mês para ver os compromissos." />
        ) : (
          listEvents.map((event) => <AgendaEventCompactCard key={event.id} event={event} todayKey={todayKey} onOpen={onOpenEvent} />)
        )}
      </div>
    </div>
  );
}
