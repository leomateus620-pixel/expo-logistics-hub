import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useOptionalMeetingCapture } from '@/features/agenda-meeting-intelligence/provider/meetingCaptureContext';
import type { AgendaMeetingContext } from './LazyAgendaMeetingWorkspace';
import { CAPTURE_PHASE_LABELS } from './meetingCopy';
import { MeetingIntelligenceMark } from './MeetingIntelligenceMark';

export function useEventMeetingView(open: boolean, context?: AgendaMeetingContext) {
  const scope = open && context?.persistedEvent && context.eventId && context.orgId
    ? context.orgId + '/' + context.eventId : null;
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  useLayoutEffect(() => { setStatus(null); }, [scope]);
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
    active, entryRef, bodyRef, status, setStatus,
    enter: () => {
      previousScroll.current = bodyRef.current?.scrollTop ?? 0;
      setSelected(scope);
    },
    back: () => { returning.current = true; setSelected(null); },
  };
}

export function EventMeetingEntry({ context, onOpen, entryRef, status }: {
  context: AgendaMeetingContext;
  status?: string | null;
  onOpen: () => void;
  entryRef: RefObject<HTMLButtonElement>;
}) {
  const capture = useOptionalMeetingCapture();
  const available = Boolean(context.persistedEvent && context.orgId && context.eventId);
  const phase = available && capture?.isActive && capture.target?.orgId === context.orgId
    && capture.target?.eventId === context.eventId ? capture.controller?.state.phase : null;
  const label = phase ? (phase === 'recording' ? 'Gravação em andamento' : CAPTURE_PHASE_LABELS[phase]) : status;
  return (
    <button type="button" ref={entryRef} className="meeting-entry" disabled={!available} onClick={onOpen}>
      <MeetingIntelligenceMark state={phase === 'recording' ? 'recording' : 'idle'} />
      <span className="meeting-entry__copy">
        <strong>Fenasoja Meeting</strong>
        <small>Gravação, transcrição e relatório</small>
        {available && label && <small>{label}</small>}
        {available
          ? <span className="meeting-entry__action">Abrir Meeting <ArrowUpRight size={14} /></span>
          : <small>Salve e vincule o evento à Agenda para gravar.</small>}
      </span>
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
