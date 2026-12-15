import { useEffect, useRef, type ReactNode } from 'react';
import '@/styles/agenda-meeting-intelligence.css';
import { meetingContext, useMeetingEventPermissions } from '@/features/agenda-meeting-intelligence/hooks/useMeetingEventPermissions';
import { EventMeetingEntry, EventMeetingHeading, useEventMeetingView } from '@/components/cronograma-eventos/meeting-intelligence/EventMeetingEntry';
import { LazyAgendaMeetingWorkspace } from '@/components/cronograma-eventos/meeting-intelligence/LazyAgendaMeetingWorkspace';
import { CalendarDays, Clock3, Edit3, FileText, History, MapPin, Share2, Users } from 'lucide-react';
import type { AgendaEventViewModel, DocumentViewModel, EventHistoryEntry } from '../types';
import { formatLongDate, formatTimeRange, getDateParts, getEventDuration } from '../lib/agenda-presentation';
import { DocumentCard } from './DocumentCard';
import { EventHistory } from './EventHistory';
import { AgendaEmptyState } from './AgendaStates';
import { EventDateBadge, EventStatusBadge, NextEventFlag, PersonAvatar, UnitBadge, WorkspaceButton } from './primitives';
import { WorkspaceSheet } from './WorkspaceSheet';

export interface EventDetailProps {
  event: AgendaEventViewModel;
  unitId?: string;
  meetingEntry?: ReactNode;
  documents?: DocumentViewModel[];
  history?: EventHistoryEntry[];
  todayKey?: string;
  onEdit?: (event: AgendaEventViewModel) => void;
  documentsFirst?: boolean;
  onOpenDocument?: (document: DocumentViewModel) => void;
  onDownloadDocument?: (document: DocumentViewModel) => void;
  onAddDocument?: (event: AgendaEventViewModel) => void;
  onShare?: (event: AgendaEventViewModel) => void;
}

/** Visual shell of the event detail. Used inside the side panel / full page. */
export function EventDetail({ event, unitId, meetingEntry, documents = [], history = [], todayKey, onEdit, documentsFirst, onOpenDocument, onDownloadDocument, onAddDocument, onShare }: EventDetailProps) {
  const documentsRef = useRef<HTMLElement>(null);
  const showDocuments = () => {
    const section = documentsRef.current;
    if (!section) return;
    section.focus({ preventScroll: true });
    section.scrollIntoView?.({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  useEffect(() => {
    if (!documentsFirst) return;
    const frame = requestAnimationFrame(showDocuments);
    return () => cancelAnimationFrame(frame);
  }, [documentsFirst, event.id]);

  const duration = getEventDuration(event);
  const { weekday } = getDateParts(event.date);
  const people = event.people ?? [];
  const units = event.units ?? [];

  return (
    <article className="ua-detail" aria-label={event.title}>
      <header className="ua-detail__hero">
        <div className="ua-detail__badges">
          <EventStatusBadge status={event.status} size="lg" withIcon />
          {event.isNext && <NextEventFlag />}
        </div>
        <div className="flex items-start gap-3">
          <EventDateBadge date={event.date} endDate={event.endDate} size="lg" showYear emphasis={event.isNext ? 'gold' : 'default'} />
          <h2 className="ua-detail__title ws-title min-w-0">{event.title}</h2>
        </div>
      </header>

      <div className="ua-detail__facts">
        <div className="ua-fact">
          <span className="ua-fact__label ws-caption"><CalendarDays aria-hidden="true" />Data</span>
          <span className="ua-fact__value ws-meta" style={{ fontWeight: 600 }}>
            {event.date ? `${weekday}, ${formatLongDate(event.date)}` : 'Data a definir'}
            {event.endDate && event.endDate !== event.date && <span className="block ws-caption" style={{ color: 'var(--text-muted)', fontWeight: 500 }}>até {formatLongDate(event.endDate)}</span>}
          </span>
        </div>
        <div className="ua-fact">
          <span className="ua-fact__label ws-caption"><Clock3 aria-hidden="true" />Horário</span>
          <span className="ua-fact__value ws-meta" style={{ fontWeight: 600 }}>
            {event.allDay ? 'Dia inteiro' : formatTimeRange(event.startTime, event.endTime) ?? (event.endTime ? `Até ${event.endTime}` : 'A definir')}
            {duration && <span className="block ws-caption" style={{ color: 'var(--text-muted)', fontWeight: 500 }}>Duração {duration}</span>}
          </span>
        </div>
        <div className="ua-fact ua-fact--wide">
          <span className="ua-fact__label ws-caption"><MapPin aria-hidden="true" />Local</span>
          <span className="ua-fact__value ws-meta" style={{ fontWeight: 600 }}>{event.location ?? 'Local a definir'}</span>
        </div>
      </div>

      <div className="ua-detail__actions">
        {onEdit && <WorkspaceButton size="sm" icon={Edit3} onClick={() => onEdit(event)}>Editar</WorkspaceButton>}
        <WorkspaceButton size="sm" icon={FileText} onClick={showDocuments}>Documentos</WorkspaceButton>
        <WorkspaceButton size="sm" icon={History} onClick={() => document.getElementById(`ua-history-${event.id}`)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })}>Histórico</WorkspaceButton>
        {onShare && <WorkspaceButton size="sm" icon={Share2} onClick={() => onShare(event)}>Compartilhar</WorkspaceButton>}
      </div>

      {meetingEntry}
      <section className="ua-detail__section" aria-labelledby={`ua-detail-people-${event.id}`}>
        <h3 id={`ua-detail-people-${event.id}`} className="ua-detail__section-title ws-label" style={{ color: 'var(--text-muted)' }}>
          Responsáveis <span className="ws-caption" style={{ fontWeight: 600 }}>{people.length}</span>
        </h3>
        {people.length === 0 ? (
          <AgendaEmptyState compact icon={Users} title="Nenhum responsável definido" />
        ) : (
          <ul className="ua-detail__people">
            {people.slice(0, 4).map((person, index) => (
              <li key={person.id} className="ua-detail__person">
                <PersonAvatar person={person} size="lg" tone="light" primary={index === 0} />
                <span className="min-w-0">
                  <span className="ua-detail__person-name ws-meta block" style={{ fontWeight: 600 }}>{person.name}</span>
                  <span className="ua-detail__person-role ws-caption block" style={{ fontWeight: 500 }}>{index === 0 ? `Responsável principal${person.role && !/^(principal|responsável principal)$/i.test(person.role) ? ` · ${person.role}` : ''}` : person.role ?? 'Responsável'}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {people.length > 4 && (
          <details className="ua-detail__more">
            <summary className="ws-focus ws-meta">Ver mais {people.length - 4} responsáveis <span>+{people.length - 4}</span></summary>
            <ul className="ua-detail__people">
              {people.slice(4).map((person) => (
                <li key={person.id} className="ua-detail__person">
                  <PersonAvatar person={person} size="sm" tone="light" />
                  <span className="min-w-0"><span className="ua-detail__person-name ws-meta block">{person.name}</span><span className="ws-caption">{person.role ?? 'Responsável'}</span></span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {units.length > 0 && (
        <section className="ua-detail__section" aria-labelledby={`ua-detail-units-${event.id}`}>
          <h3 id={`ua-detail-units-${event.id}`} className="ua-detail__section-title ws-label" style={{ color: 'var(--text-muted)' }}>Frentes relacionadas</h3>
          <div className="ua-units">
            {units.slice(0, 3).map((unit) => <UnitBadge key={unit.id} unit={unit} self={unit.id === unitId} />)}
          </div>
          {units.length > 3 && (
            <details className="ua-detail__more">
              <summary className="ws-focus ws-meta">Ver todas as frentes <span>+{units.length - 3}</span></summary>
              <ul className="ua-detail__unit-list">{units.slice(3).map((unit) => <li key={unit.id}><span className="ws-meta">{unit.name}</span><span className="ws-caption">{unit.type === 'assessoria' ? 'Assessoria' : 'Comissão'}</span></li>)}</ul>
            </details>
          )}
        </section>
      )}

      <section className="ua-detail__section" aria-labelledby={`ua-detail-description-${event.id}`}>
        <h3 id={`ua-detail-description-${event.id}`} className="ua-detail__section-title ws-label" style={{ color: 'var(--text-muted)' }}>Descrição</h3>
        <p className="ua-detail__description ws-body">
          {event.description || <span style={{ color: 'var(--text-muted)' }}>Sem descrição registrada para este evento.</span>}
        </p>
      </section>

      <section ref={documentsRef} tabIndex={-1} className="ua-detail__section ws-focus" style={{ scrollMarginTop: 12 }} aria-labelledby={`ua-detail-docs-${event.id}`}>
        <h3 id={`ua-detail-docs-${event.id}`} className="ua-detail__section-title ws-label" style={{ color: 'var(--text-muted)' }}>
          Documentos do evento
          {onAddDocument && <button type="button" className="ua-section__link ws-focus" onClick={() => onAddDocument(event)}>Adicionar</button>}
        </h3>
        <p className="ws-meta">{event.title} · {event.date ? formatLongDate(event.date) : 'Data a definir'}</p>
        {documents.length === 0 ? (
          <AgendaEmptyState compact icon={FileText} title="Nenhum documento vinculado" detail="Atas, pautas e anexos deste evento aparecerão aqui." />
        ) : (
          <div className="ua-documents">
            {documents.map((document) => (
              <DocumentCard key={document.id} document={document} hideEvent onOpen={onOpenDocument} onDownload={onDownloadDocument} />
            ))}
          </div>
        )}
      </section>

      <section id={`ua-history-${event.id}`} className="ua-detail__section" aria-labelledby={`ua-detail-history-${event.id}`} style={{ scrollMarginTop: 16 }}>
        <h3 id={`ua-detail-history-${event.id}`} className="ua-detail__section-title ws-label" style={{ color: 'var(--text-muted)' }}>Histórico</h3>
        <EventHistory entries={history} todayKey={todayKey} />
      </section>
    </article>
  );
}

function UnitEventDetail({ orgId, ...props }: EventDetailProps & { orgId: string }) {
  const { event } = props;
  const access = useMeetingEventPermissions(orgId, event.id);
  const context = meetingContext(orgId, event.id, access);
  const view = useEventMeetingView(true, context);
  if (view.active && context) return (
    <>
      <EventMeetingHeading title={event.title} onBack={view.back} />
      <LazyAgendaMeetingWorkspace {...context} eventTitle={event.title} onBack={view.back} />
    </>
  );
  return <EventDetail {...props} meetingEntry={context && <EventMeetingEntry context={context} entryRef={view.entryRef} onOpen={view.enter} />} />;
}

export interface EventDetailSheetProps extends Omit<EventDetailProps, 'event'> {
  meetingOrgId?: string | null;
  event: AgendaEventViewModel | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unitLabel: string;
}

export function EventDetailSheet({ event, open, onOpenChange, unitLabel, meetingOrgId, ...props }: EventDetailSheetProps) {
  return (
    <WorkspaceSheet open={open && Boolean(event)} onOpenChange={onOpenChange} eyebrow="Evento" title={unitLabel}>
      {event && open && (meetingOrgId
        ? <UnitEventDetail key={event.id} orgId={meetingOrgId} event={event} {...props} />
        : <EventDetail event={event} {...props} />)}
    </WorkspaceSheet>
  );
}
