import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useOptionalMeetingCapture } from '@/features/agenda-meeting-intelligence/provider/meetingCaptureContext';
import { useAgendaMeetingSessionDetail, useAgendaMeetingSessions } from '@/features/agenda-meeting-intelligence/hooks/useAgendaMeetingSessions';
import type { AgendaMeetingContext } from './LazyAgendaMeetingWorkspace';
import { CAPTURE_PHASE_LABELS, isMeetingProcessing, SERVER_STAGE_LABELS, serverStageOf } from './meetingCopy';
import { MeetingIntelligenceMark } from './MeetingIntelligenceMark';

export function useEventMeetingView(open: boolean, context?: AgendaMeetingContext) {
  const scope = open && context?.persistedEvent && context.eventId && context.orgId
    ? context.orgId + '/' + context.eventId : null;
  const [selected, setSelected] = useState<string | null>(null);
  const entryRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const previousScroll = useRef(0);
  const returning = useRef(false);
  const active = scope !== null && selected === scope;
  useLayoutEffect(() => {
    if (selected !== scope) setSelected(null);
    if (bodyRef.current) bodyRef.current.scrollTop = returning.current ? previousScroll.current : 0;
    if (returning.current) entryRef.current?.focus({ preventScroll: true });
    returning.current = false;
  }, [active, scope, selected]);
  return {
    active, entryRef, bodyRef,
    enter: () => {
      previousScroll.current = bodyRef.current?.scrollTop ?? 0;
      setSelected(scope);
    },
    back: () => { returning.current = true; setSelected(null); },
  };
}

/** The header only observes the open event. Confirm a report version before advertising it. */
function EventSessionStatus({ context, otherCapture }: { context: AgendaMeetingContext; otherCapture: boolean }) {
  const { eventId, orgId } = context;
  const sessions = useAgendaMeetingSessions({
    eventId, orgId, staleTime: 0,
    refetchInterval: (rows) => {
      const latest = rows?.[0];
      if (!latest) return false;
      const stage = serverStageOf(latest);
      return isMeetingProcessing(stage) || stage === 'recording' || stage === 'paused' || stage === 'created' ? 10_000 : false;
    },
  });
  const latest = sessions.data?.[0];
  const stage = latest && latest.eventId === eventId && latest.orgId === orgId ? serverStageOf(latest) : null;
  const checkReport = stage === 'report_ready' || stage === 'reviewed';
  const report = useAgendaMeetingSessionDetail({
    eventId, orgId, staleTime: 0, sessionId: checkReport && !sessions.isError ? latest?.id ?? null : null,
  });
  if (sessions.isError || (checkReport && report.isError)) return <>Não foi possível consultar a reunião</>;
  if (sessions.fetchStatus === 'paused' || (checkReport && report.fetchStatus === 'paused')) return <>Sem conexão</>;
  if (!sessions.data) return <>Consultando reunião…</>;
  if (!stage) {
    if (latest) return <>Situação indisponível</>;
    if (otherCapture) return <>Outra reunião em gravação</>;
    return <>{context.canRecord ? 'Pronto para iniciar' : 'Nenhuma reunião registrada'}</>;
  }
  if (checkReport) {
    if (!report.data || report.data.id !== latest?.id || report.data.orgId !== orgId || report.data.eventId !== eventId) {
      return <>Consultando relatório…</>;
    }
    const current = serverStageOf(report.data);
    if (current !== 'report_ready' && current !== 'reviewed') return <>{SERVER_STAGE_LABELS[current]}</>;
    const minutes = report.data.minutesVersions.at(-1);
    if (!minutes) return <>Reunião sem relatório</>;
    return <>{minutes.state === 'reviewed' ? 'Relatório revisado' : 'Relatório disponível'}</>;
  }
  return <>{SERVER_STAGE_LABELS[stage]}</>;
}

export function EventMeetingEntry({ context, onOpen, entryRef }: {
  context: AgendaMeetingContext;
  onOpen: () => void;
  entryRef: RefObject<HTMLButtonElement | null>;
}) {
  const capture = useOptionalMeetingCapture();
  const available = Boolean(context.persistedEvent && context.orgId && context.eventId);
  const phase = capture?.isActive && capture.target?.orgId === context.orgId
    && capture.target?.eventId === context.eventId ? capture.controller?.state.phase : null;
  return (
    <button type="button" ref={entryRef} className="meeting-entry" disabled={!available} onClick={onOpen}>
      <MeetingIntelligenceMark state={phase === 'recording' ? 'recording' : 'idle'} />
      <span className="meeting-entry__copy">
        <strong>Fenasoja Meeting</strong>
        <small role="status">{available
          ? phase ? CAPTURE_PHASE_LABELS[phase] : <EventSessionStatus context={context} otherCapture={Boolean(capture?.isActive)} />
          : 'Salve e vincule o evento à Agenda para gravar.'}</small>
      </span>
      {available && <span className="meeting-entry__action"><span className="sr-only">Abrir Meeting</span><ArrowUpRight size={17} aria-hidden="true" /></span>}
    </button>
  );
}

export function EventMeetingHeading({ title, onBack }: { title: string; onBack: () => void }) {
  const backRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { backRef.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="meeting-heading">
      <button className="meeting-heading__back" type="button" onClick={onBack} ref={backRef}><ArrowLeft size={15} />Voltar ao evento</button>
      <div className="meeting-heading__identity"><MeetingIntelligenceMark /><div><small>Fenasoja Meeting</small><h2>{title}</h2></div></div>
    </div>
  );
}
