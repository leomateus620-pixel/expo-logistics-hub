import { useId } from 'react';
import { ArrowUpRight, Edit3, FileText, History, MoreHorizontal, Paperclip } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { AgendaEventViewModel } from '../types';
import { getDateParts, getEventDuration } from '../lib/agenda-presentation';
import { AvatarStack, EventLocation, EventPeople, EventStatusBadge, EventTimeRange, IconButton, NextEventFlag, UnitBadgeList } from './primitives';

export interface AgendaEventCardActions {
  onOpen?: (event: AgendaEventViewModel) => void;
  onEdit?: (event: AgendaEventViewModel) => void;
  canEdit?: (eventId: string) => boolean;
  onOpenDocuments?: (event: AgendaEventViewModel) => void;
  onOpenHistory?: (event: AgendaEventViewModel) => void;
}

interface AgendaEventCardProps extends AgendaEventCardActions {
  event: AgendaEventViewModel;
  unitId?: string;
  className?: string;
}

function EventSchedule({ event, id, compact }: { event: AgendaEventViewModel; id?: string; compact?: boolean }) {
  const date = event.date ? getDateParts(event.date) : null;
  const endDate = event.endDate && event.endDate !== event.date ? getDateParts(event.endDate) : null;
  return (
    <span className="ua-event-schedule" id={id}>
      {date ? <span className="ua-event-schedule__dates">
        <time dateTime={event.date}>
          <span className="ua-event-schedule__weekday">{date.weekday}</span>
          <strong>{String(date.day).padStart(2, '0')} {date.monthShort}</strong>
        </time>
        {endDate && <span className="ua-event-schedule__end">
          até <time dateTime={event.endDate!}>{String(endDate.day).padStart(2, '0')} {endDate.monthShort}{endDate.year !== date.year && ` ${endDate.year}`}</time>
        </span>}
      </span> : <span className="ua-event-schedule__weekday">Data a definir</span>}
      <EventTimeRange
        startTime={event.startTime}
        endTime={event.endTime}
        duration={compact || endDate ? undefined : getEventDuration(event)}
        allDay={event.allDay}
        showIcon
      />
    </span>
  );
}

function EventState({ event, compact, id }: { event: AgendaEventViewModel; compact?: boolean; id?: string }) {
  return (
    <span className="ua-event-state" id={id}>
      <EventStatusBadge status={event.status} size={compact ? 'sm' : 'md'} withIcon />
      {event.isNext && event.status !== 'cancelled' && <NextEventFlag />}
    </span>
  );
}

export function AgendaEventCard({ event, unitId, onOpen, onEdit, canEdit, onOpenDocuments, onOpenHistory, className }: AgendaEventCardProps) {
  const id = useId();
  const mayEdit = onEdit && (!canEdit || canEdit(event.id));
  const next = event.isNext && event.status !== 'cancelled';
  const hasMeta = Boolean(event.location || event.people?.length);
  const documentCount = event.documentCount ?? 0;

  return (
    <article className={cn('ua-scheduled-row ua-scheduled-row--full', className)} data-next={next || undefined} aria-labelledby={id}>
      <EventSchedule event={event} id={`${id}-schedule`} />
      <div className="ua-scheduled-row__body">
        <h3 className="ua-scheduled-row__title ws-event-title" id={id}>
          {onOpen ? <button type="button" aria-describedby={`${id}-schedule ${id}-status`}
            className="ua-scheduled-row__link ws-focus" data-agenda-event={event.id}
            onClick={() => onOpen(event)}>{event.title}</button> : event.title}
        </h3>
        <EventState event={event} id={`${id}-status`} />
        {hasMeta && <div className="ua-scheduled-row__meta">
          {event.location && <EventLocation location={event.location} />}
          {!!event.people?.length && <EventPeople people={event.people} />}
        </div>}
        {Boolean(event.units?.length || documentCount) && <div className="ua-scheduled-row__meta">
          <UnitBadgeList units={event.units ?? []} selfId={unitId} max={2} />
          {documentCount > 0 && (
            <span className="ua-event-card__docs ws-caption" aria-label={`${documentCount} ${documentCount === 1 ? 'documento' : 'documentos'}`}>
              <Paperclip aria-hidden="true" /> {documentCount}
            </span>
          )}
        </div>}
      </div>
      <div className="ua-scheduled-row__actions">
        {onOpen && <ArrowUpRight aria-hidden="true" />}
        {(mayEdit || onOpenDocuments || onOpenHistory) && <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton icon={MoreHorizontal} label={`Ações de ${event.title}`} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="unit-workspace commission-workspace-menu min-w-[200px]">
            {mayEdit && <DropdownMenuItem onSelect={() => onEdit(event)}><Edit3 className="mr-2 h-4 w-4" />Editar</DropdownMenuItem>}
            {onOpenDocuments && <DropdownMenuItem onSelect={() => onOpenDocuments(event)}><FileText className="mr-2 h-4 w-4" />Documentos</DropdownMenuItem>}
            {onOpenHistory && <DropdownMenuItem onSelect={() => onOpenHistory(event)}><History className="mr-2 h-4 w-4" />Histórico</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>
    </article>
  );
}

interface AgendaEventCompactCardProps {
  event: AgendaEventViewModel;
  onOpen?: (event: AgendaEventViewModel) => void;
  className?: string;
}

export function AgendaEventCompactCard({ event, onOpen, className }: AgendaEventCompactCardProps) {
  const id = useId();
  const next = event.isNext && event.status !== 'cancelled';
  const content = <>
    <EventSchedule event={event} compact id={`${id}-schedule`} />
    <span className="ua-scheduled-row__body">
      <span className="ua-scheduled-row__title" id={id}>{event.title}</span>
      <EventState event={event} compact id={`${id}-status`} />
      {(event.location || !!event.people?.length) && <span className="ua-scheduled-row__meta">
        {event.location && <EventLocation location={event.location} />}
        {!!event.people?.length && <AvatarStack people={event.people} size="xs" max={2} tone="light" />}
      </span>}
    </span>
    {onOpen && <ArrowUpRight className="ua-scheduled-row__arrow" aria-hidden="true" />}
  </>;
  const rowClass = cn('ua-scheduled-row ua-scheduled-row--compact', className);
  return onOpen
    ? <button type="button" className={cn(rowClass, 'ws-focus')} data-next={next || undefined} data-agenda-event={event.id}
        aria-labelledby={id} aria-describedby={`${id}-schedule ${id}-status`} onClick={() => onOpen(event)}>{content}</button>
    : <div className={rowClass} data-next={next || undefined}>{content}</div>;
}
