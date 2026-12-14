import { EventMeetingEntry, EventMeetingHeading, useEventMeetingView } from '../meeting-intelligence/EventMeetingEntry';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { toast } from 'sonner';
import { useOptionalMeetingCapture } from '@/features/agenda-meeting-intelligence/provider/meetingCaptureContext';
import { COLLAPSE_NOTICE as MEETING_COLLAPSE_NOTICE } from '../meeting-intelligence/meetingCopy';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Edit3,
  History,
  Layers3,
  Loader2,
  LockKeyhole,
  MapPin,
  Route,
  Save,
  Sparkles,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getSubeventProgress } from '@/lib/cronograma-timeline';
import { cn } from '@/lib/utils';
import {
  CronogramaCategoryMarker,
  CronogramaMetaBadge,
  CronogramaPriorityIndicator,
  CronogramaStatusIndicator,
} from '../CronogramaBadges';
import { formatLongDate, formatLongDateRange } from '../dateUtils';
import { formatEventDurationLabel, formatEventPeriod } from '@/lib/cronograma-event-period';
import { getEventOperationalLines } from '@/lib/cronograma-event-details';
import { EventForm } from '../EventForm';
import { CronogramaAgendaModeNotice } from '../CronogramaAgendaModeNotice';
import { splitEventResponsibles } from '../EventRelationFields';
import type { CronogramaEvent, CronogramaHistoryEntry } from '../types';
import { EventoAnexosSection } from '../EventoAnexosSection';
import { PersonAvatar } from '../PersonAvatar';
import {
  LazyAgendaMeetingWorkspace,
  type AgendaMeetingContext,
} from '../meeting-intelligence/LazyAgendaMeetingWorkspace';
import { MobileConfirmDialog } from './MobileConfirmDialog';
import { MobileDialogFrame } from './MobileDialogFrame';
import { useMobileOverlayHistory } from './useMobileOverlayHistory';

type DiscardTarget = 'close' | 'read' | null;

export function MobileEventScreen({
  event,
  open,
  onOpenChange,
  onSave,
  onComplete,
  onEditWorkspace,
  onDelete,
  startInEdit = false,
  canManage = false,
  canDelete = false,
  returnFocusRef,
  history = [],
  historyLoading = false,
  historyError,
  canViewHistory = false,
  sourceUnavailable = false,
  meetingIntelligence,
  canEditLinks = true,
}: {
  event: CronogramaEvent | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (event: CronogramaEvent) => Promise<void> | void;
  onComplete?: (event: CronogramaEvent) => Promise<void> | void;
  onEditWorkspace?: (event: CronogramaEvent) => void;
  onDelete?: (event: CronogramaEvent) => Promise<void> | void;
  startInEdit?: boolean;
  canManage?: boolean;
  canDelete?: boolean;
  returnFocusRef?: RefObject<HTMLElement | null>;
  history?: CronogramaHistoryEntry[];
  historyLoading?: boolean;
  historyError?: unknown;
  canViewHistory?: boolean;
  sourceUnavailable?: boolean;
  meetingIntelligence?: AgendaMeetingContext;
  canEditLinks?: boolean;
}) {
  const [editMode, setEditMode] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [discardTarget, setDiscardTarget] = useState<DiscardTarget>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // The recording lives in the app-level provider: back/close only change the interface.
  const meetingCapture = useOptionalMeetingCapture();
  const meeting = useEventMeetingView(open, meetingIntelligence);
  const meetingCaptureActive = Boolean(
    meetingIntelligence?.eventId && meetingCapture?.isActive && meetingCapture.target?.eventId === meetingIntelligence.eventId
    && meetingCapture.target.orgId === meetingIntelligence.orgId,
  );
  const workspaceTargetRef = useRef<CronogramaEvent | null>(null);
  const completionPendingRef = useRef(false);
  const eventIdentity = event?.sourceKey ?? event?.id;


  useEffect(() => {
    if (!open) return;
    setEditMode(startInEdit && canManage);
    setDirty(false);
    setSaving(false);
    setSaveError(null);
    setDiscardTarget(null);
  }, [canManage, eventIdentity, open, startInEdit]);

  const progress = useMemo(() => (event ? getSubeventProgress(event) : null), [event]);
  const { responsibles: eventResponsibles, guests: eventGuests } = useMemo(
    () => (event ? splitEventResponsibles(event) : { responsibles: [], guests: [] }),
    [event],
  );
  const overlayHistory = useMobileOverlayHistory({
    open: open && Boolean(event),
    dirty: (editMode && dirty) || saving,
    onBackWithinOverlay: () => {
      if (!meeting.active) return false;
      meeting.back();
      return true;
    },
    onClose: () => {
      onOpenChange(false);
      if (meetingCaptureActive) toast.info(MEETING_COLLAPSE_NOTICE);
      const workspaceTarget = workspaceTargetRef.current;
      workspaceTargetRef.current = null;
      if (workspaceTarget && onEditWorkspace) {
        window.setTimeout(() => onEditWorkspace(workspaceTarget), 0);
      }
    },
    onDirtyClose: () => {
      if (!saving) setDiscardTarget('close');
    },
  });
  const requestOverlayClose = overlayHistory.requestClose;

  useEffect(() => {
    if (!open || !sourceUnavailable || saving) return;
    requestOverlayClose();
  }, [open, requestOverlayClose, saving, sourceUnavailable]);

  if (!event) return null;

  const performSave = async (nextEvent: CronogramaEvent, leaveEditMode = true) => {
    if (saving) return;
    if (sourceUnavailable) {
      setSaveError('Este evento não está mais disponível. Revise o formulário antes de descartar suas alterações.');
      return;
    }
    const completesEvent = event.status !== 'completed' && nextEvent.status === 'completed' && Boolean(onComplete);
    if (completesEvent && completionPendingRef.current) return;
    if (completesEvent) completionPendingRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      if (completesEvent && onComplete) await onComplete(nextEvent);
      else await onSave(nextEvent);
      setDirty(false);
      if (leaveEditMode) setEditMode(false);
      if (completesEvent) {
        setSaving(false);
        overlayHistory.discardAndClose();
      }
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar as alterações. Seus dados continuam no formulário.',
      );
    } finally {
      if (completesEvent) completionPendingRef.current = false;
      setSaving(false);
    }
  };

  const performCompletion = async () => {
    if (saving || completionPendingRef.current) return;
    if (sourceUnavailable) {
      setSaveError('Este evento não está mais disponível. A conclusão não foi salva.');
      return;
    }

    completionPendingRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      if (onComplete) await onComplete(event);
      else await onSave({ ...event, status: 'completed' });
      setDirty(false);
      setSaving(false);
      overlayHistory.discardAndClose();
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Não foi possível concluir o evento. Ele permanece na Linha do tempo.',
      );
    } finally {
      completionPendingRef.current = false;
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    if (saving) return;
    if (dirty) {
      setDiscardTarget('read');
      return;
    }
    setEditMode(false);
  };

  const handleEdit = () => {
    if (!onEditWorkspace) {
      setEditMode(true);
      return;
    }
    workspaceTargetRef.current = event;
    overlayHistory.requestClose();
  };

  const handleConfirmDiscard = () => {
    const target = discardTarget;
    setDiscardTarget(null);
    setDirty(false);
    if (target === 'close') {
      overlayHistory.discardAndClose();
      return;
    }
    setEditMode(false);
  };

  const handleToggleSubevent = async (index: number) => {
    if (!canManage || saving || !event.subevents) return;
    const nextSubevents = event.subevents.map((subevent, itemIndex) => {
      if (itemIndex !== index) return subevent;
      return {
        ...subevent,
        status: subevent.status === 'completed' ? 'planned' as const : 'completed' as const,
      };
    });
    await performSave({ ...event, subevents: nextSubevents }, false);
  };

  const headerContent = (
    <>
      <p className="cronograma-mobile-dialog-event-title">{event.title}</p>
      {meetingIntelligence && (!editMode || !meetingIntelligence.persistedEvent) && <EventMeetingEntry context={meetingIntelligence} entryRef={meeting.entryRef} onOpen={meeting.enter} />}
      <div className="cronograma-mobile-event-header-meta">
        <CronogramaCategoryMarker category={event.category} />
        {event.isOfficial && <CronogramaMetaBadge icon={Sparkles} tone="gold">Oficial</CronogramaMetaBadge>}
        {event.isCentralMeeting && <CronogramaMetaBadge icon={Route} tone="green">Reunião central</CronogramaMetaBadge>}
      </div>
      <div className="meeting-dock-slot" ref={meetingCapture?.setDockHost} />
      <div className="cronograma-mobile-event-statuses">
        <CronogramaStatusIndicator status={event.status} />
        <CronogramaPriorityIndicator priority={event.priority} />
        {editMode && <span className="cronograma-editing-badge"><Edit3 className="h-3.5 w-3.5" />Editando</span>}
      </div>
    </>
  );

  return (
    <>
      <MobileDialogFrame
        open={open}
        title={meeting.active ? `Fenasoja Meeting · ${event.title}` : event.title}
        description={meeting.active ? 'Gravação, transcrição e relatório' : editMode ? `Formulário de edição de ${event.title}.` : event.summary}
        bodyRef={meeting.bodyRef}
        headerContent={meeting.active ? <EventMeetingHeading title={event.title} onBack={meeting.back} /> : <>{headerContent}<CronogramaAgendaModeNotice event={event} /></>}
        onRequestClose={() => {
          if (meeting.active) meeting.back();
          else if (!saving) overlayHistory.requestClose();
        }}
        closeDisabled={saving}
        closeLabel={meeting.active ? 'Fechar Meeting e voltar ao evento' : 'Fechar detalhes do evento'}
        returnFocusRef={returnFocusRef}
        testId="cronograma-mobile-event-dialog"
        footer={meeting.active ? null : editMode ? (
          <div className="cronograma-mobile-event-actions is-editing">
            <Button type="button" variant="outline" onClick={handleCancelEdit} disabled={saving} className="rounded-xl">
              <X className="h-4 w-4" />Cancelar
            </Button>
            <Button type="submit" form="cronograma-mobile-event-form" disabled={saving || sourceUnavailable} className="rounded-xl">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        ) : (
          <div className="cronograma-mobile-event-actions">
            {!canManage ? (
              <Button type="button" variant="outline" onClick={overlayHistory.requestClose} className="is-wide rounded-xl">
                <LockKeyhole className="h-4 w-4" />Fechar detalhes
              </Button>
            ) : (
              <>
                {event.status !== 'completed' && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={performCompletion}
                    disabled={saving}
                    className="is-wide rounded-xl"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    {saving ? 'Salvando conclusão…' : 'Marcar como concluído'}
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={overlayHistory.requestClose} disabled={saving} className="rounded-xl">
                  Fechar
                </Button>
                <Button
                  type="button"
                  onClick={handleEdit}
                  disabled={saving}
                  className="rounded-xl"
                >
                  <Edit3 className="h-4 w-4" />Editar
                </Button>
                {canDelete && onDelete && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmDelete(true)}
                    disabled={saving || deleting || meetingCaptureActive}
                    className="is-wide rounded-xl border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                  >
                    <Trash2 className="h-4 w-4" />Excluir evento
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      >

        {meeting.active && meetingIntelligence ? <LazyAgendaMeetingWorkspace {...meetingIntelligence} eventTitle={event.title} onBack={meeting.back} /> : <>
        {sourceUnavailable && (
          <p className="cronograma-mobile-event-error" role="alert">
            Este evento não está mais disponível. Suas alterações continuam neste formulário.
          </p>
        )}
        {saveError && <p className="cronograma-mobile-event-error" role="alert">{saveError}</p>}

        {editMode ? (
          <EventForm
            event={event}
            canEditLinks={canEditLinks}
            formId="cronograma-mobile-event-form"
            presentation="mobile"
            onSubmit={(nextEvent) => performSave(nextEvent)}
            onCancel={handleCancelEdit}
            showActions={false}
            isSaving={saving}
            submitError={saveError}
            onDirtyChange={setDirty}
          />
        ) : (
          <div>
            <section className="cronograma-mobile-event-section" aria-labelledby="cronograma-mobile-essential-title">
              <h2 id="cronograma-mobile-essential-title" className="text-base font-black tracking-tight text-foreground">
                Informações do evento
              </h2>
              <div className="cronograma-mobile-info-list">
                <MobileInfo
                  icon={CalendarClock}
                  label="Período"
                  value={`${formatEventPeriod(event)}${formatEventDurationLabel(event) ? ` (${formatEventDurationLabel(event)})` : ''}`}
                />
                <MobileInfo icon={MapPin} label="Local" value={event.location || 'Local a definir'} />
                <MobileInfo
                  icon={UserRound}
                  label={eventResponsibles.length > 1 ? 'Responsáveis' : 'Responsável'}
                  value={eventResponsibles.map((person) => person.label).join(' · ') || event.owner || 'Responsável a definir'}
                />
                {eventGuests.length > 0 && (
                  <MobileInfo
                    icon={UsersRound}
                    label={eventGuests.length > 1 ? 'Convidados' : 'Convidado'}
                    value={eventGuests.map((guest) => guest.label).join(' · ')}
                  />
                )}
                <MobileInfo icon={Layers3} label="Comissão" value={event.commission || 'Comissão a definir'} />
              </div>
            </section>

            {getEventOperationalLines(event).length > 0 && (
              <section className="cronograma-mobile-event-section" aria-labelledby="cronograma-mobile-operational-title">
                <h2 id="cronograma-mobile-operational-title" className="text-base font-black tracking-tight text-foreground">
                  Detalhes e orientações
                </h2>
                <ul className="mt-3 space-y-2">
                  {getEventOperationalLines(event).map((line) => (
                    <li key={`${line.source}-${line.text}`} className="rounded-xl border border-border/60 bg-white/60 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-foreground/55">{line.source}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground/80">{line.text}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}


            {(event.pendingReason || event.decisionNeeded || !event.date) && (
              <section className="cronograma-mobile-event-section" aria-labelledby="cronograma-mobile-pending-title">
                <div className="flex items-start gap-3">
                  <span className="cronograma-mobile-info-icon bg-amber-50 text-amber-800" aria-hidden="true">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 id="cronograma-mobile-pending-title" className="text-sm font-black text-foreground">
                      Definição pendente
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-foreground/80">
                      {event.pendingReason || 'Este item ainda não possui data oficial definida.'}
                    </p>
                    {event.decisionNeeded && (
                      <p className="mt-2 text-sm font-semibold text-amber-950">
                        Decisão necessária: {event.decisionNeeded}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {event.subevents && event.subevents.length > 0 && (
              <section className="cronograma-mobile-event-section" aria-labelledby="cronograma-mobile-subevents-title">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 id="cronograma-mobile-subevents-title" className="text-base font-black text-foreground">
                      Subeventos
                    </h2>
                  </div>
                  <span className="cronograma-progress-label">{progress?.completed ?? 0}/{progress?.total ?? 0}</span>
                </div>
                <div className="cronograma-progress-track mt-3" aria-label={`${progress?.percent ?? 0}% concluído`}>
                  <span style={{ width: `${progress?.percent ?? 0}%` }} />
                </div>
                <div className="mt-2">
                  {event.subevents.map((subevent, index) => {
                    const completed = subevent.status === 'completed';
                    return (
                      <div key={`${index}-${subevent.date ?? 'sem-data'}`} className="cronograma-mobile-subevent">
                        <button
                          type="button"
                          disabled={!canManage || saving || sourceUnavailable}
                          onClick={() => handleToggleSubevent(index)}
                          className={cn('cronograma-mobile-subevent-toggle focus-ring', completed && 'is-completed')}
                          aria-label={completed ? `Reabrir subevento ${subevent.title}` : `Concluir subevento ${subevent.title}`}
                        >
                          {completed ? <Check className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
                        </button>
                        <div className="min-w-0">
                          <p className={cn('text-sm font-bold leading-5 text-foreground', completed && 'line-through opacity-65')}>
                            {subevent.title}
                          </p>
                          <p className="mt-1 text-xs leading-5 text-muted-foreground">
                            {subevent.date ? formatLongDate(subevent.date) : 'Sem data'}
                            {subevent.owner ? ` · ${subevent.owner}` : ''}
                          </p>
                        </div>
                        {subevent.status && <CronogramaStatusIndicator status={subevent.status} compact />}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}



            {event.id && <EventoAnexosSection eventId={event.id} className="cronograma-mobile-event-section" />}

            {canViewHistory && (
              <section className="cronograma-mobile-event-section" aria-labelledby="cronograma-mobile-history-title">
                <details>
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 focus-ring">
                    <span>
                      <span id="cronograma-mobile-history-title" className="flex items-center gap-2 text-sm font-black text-foreground">
                        <History className="h-4 w-4 text-primary" />Histórico de alterações
                      </span>
                    </span>
                    {history.length > 0 && <span className="cronograma-progress-label">{history.length}</span>}
                  </summary>
                  {historyLoading ? (
                    <div className="mt-3 space-y-2" aria-busy="true" aria-label="Carregando histórico">
                      <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                      <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                    </div>
                  ) : historyError ? (
                    <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-950">
                      Não foi possível carregar o histórico.
                    </p>
                  ) : history.length === 0 ? (
                    <p className="mt-3 text-xs leading-5 text-muted-foreground">Nenhuma alteração registrada.</p>
                  ) : (
                    <ol className="mt-3 space-y-2">
                      {history.slice(0, 5).map((entry) => (
                        <li key={entry.id} className="rounded-lg border border-border bg-slate-50/70 p-3">
                          <p className="text-xs font-bold text-foreground">
                            {entry.changedFields.length > 0 ? `Alteração em ${entry.changedFields.join(', ')}` : 'Dados atualizados'}
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                            <PersonAvatar
                              name={entry.userLabel}
                              userId={entry.userId}
                              size="xs"
                              fallback={<span className="cronograma-person-avatar" data-size="xs" aria-hidden="true">{entry.userLabel.slice(0, 1)}</span>}
                            />
                            <span>{entry.userLabel} · {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(entry.createdAt))}</span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </details>
              </section>
            )}
          </div>
        )}
        </>}
      </MobileDialogFrame>

      <MobileConfirmDialog
        open={discardTarget !== null}
        title="Descartar alterações?"
        description="As alterações ainda não foram salvas."
        confirmLabel={discardTarget === 'close' ? 'Descartar e fechar' : 'Descartar alterações'}
        onConfirm={handleConfirmDiscard}
        onCancel={() => setDiscardTarget(null)}
      />

      {onDelete && (
        <MobileConfirmDialog
          open={confirmDelete}
          title="Excluir evento?"
          description={`O evento "${event.title}" será removido do cronograma e do Google Agenda de todos os usuários conectados. Esta ação não pode ser desfeita.`}
          confirmLabel={deleting ? 'Excluindo…' : 'Sim, excluir'}
          cancelLabel="Cancelar"
          onConfirm={async () => {
            if (deleting) return;
            setDeleting(true);
            try {
              await onDelete(event);
              setConfirmDelete(false);
              overlayHistory.discardAndClose();
            } catch (error) {
              setSaveError(
                error instanceof Error
                  ? error.message
                  : 'Não foi possível excluir o evento. Tente novamente.',
              );
              setConfirmDelete(false);
            } finally {
              setDeleting(false);
            }
          }}
          onCancel={() => { if (!deleting) setConfirmDelete(false); }}
        />
      )}
    </>
  );
}


function MobileInfo({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof CalendarClock;
  label: string;
  value: string;
}) {
  return (
    <div className="cronograma-mobile-info-item">
      <span className="cronograma-mobile-info-icon" aria-hidden="true"><Icon className="h-4 w-4" /></span>
      <div className="min-w-0">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold leading-5 text-foreground">{value}</p>
      </div>
    </div>
  );
}
