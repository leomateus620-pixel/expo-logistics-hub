import { cn } from '@/lib/utils';
import type { AgendaEventViewModel } from '../types';
import { groupEventsByMonth } from '../lib/agenda-presentation';
import { AgendaEventCard, type AgendaEventCardActions } from './AgendaEventCard';

interface AgendaTimelineProps extends AgendaEventCardActions {
  events: AgendaEventViewModel[];
  todayKey?: string;
  className?: string;
}

export function AgendaTimeline({ events, todayKey, className, ...actions }: AgendaTimelineProps) {
  const months = groupEventsByMonth(events);
  return (
    <div className={cn('ua-timeline', className)} aria-label="Linha do tempo de eventos">
      {months.map((month) => {
        const labelId = `ua-month-${month.monthKey || 'sem-data'}`;
        return (
          <section key={month.monthKey} className="ua-month-section" aria-labelledby={labelId} data-month={month.monthKey}>
            <header className="ua-month-section__header">
              <h3 id={labelId} className="ws-section-title">{month.label}</h3>
              <span className="ws-meta-secondary">{month.total} {month.total === 1 ? 'evento' : 'eventos'}</span>
            </header>
            <ul className="ua-month-section__events" role="list">
              {month.days.flatMap((day) => day.events.map((event) => (
                <li key={event.id}><AgendaEventCard event={event} todayKey={todayKey} {...actions} /></li>
              )))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
