import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  AudioLines,
  Check,
  CheckCircle2,
  ChevronDown,
  Pause,
  Download,
  FileText,
  History,
  ListChecks,
  Loader2,
  Mic,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AgendaMeetingEdgeClient } from '@/features/agenda-meeting-intelligence/api/AgendaMeetingEdgeClient';
import { createMeetingMutationId } from '@/features/agenda-meeting-intelligence/capture/identity';
import {
  agendaMeetingQueryKeys,
  useAgendaMeetingMemberOptions,
  useAgendaMeetingSessionDetail,
  useAgendaMeetingSessions,
} from '@/features/agenda-meeting-intelligence/hooks/useAgendaMeetingSessions';
import { useOptionalMeetingCapture } from '@/features/agenda-meeting-intelligence/provider/meetingCaptureContext';
import type {
  AgendaMeetingActionItem,
  AgendaMeetingControlAction,
  AgendaMeetingJson,
  AgendaMeetingMemberOption,
  AgendaMeetingSessionDetail,
  AgendaMeetingSessionSummary,
  AgendaMeetingTranscriptSegment,
  AgendaMeetingUpdateActionInput,
  AgendaMeetingWorkspaceProps,
} from '@/features/agenda-meeting-intelligence/types';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { cn } from '@/lib/utils';

import { MeetingCapturePanel } from './MeetingCapturePanel';
import { MeetingDisclosureSummary } from './MeetingDisclosureSummary';
import { MeetingReportView, modelLabel } from './MeetingReportView';
import {
  errorCodeOf,
  isMeetingProcessing,
  formatClock,
  formatDateTime,
  formatDuration,
  MEETING_CONSENT_VERSION,
  meetingErrorMessage,
  SERVER_STAGE_LABELS,
  shortPreview,
  serverStageOf,
  type ServerStage,
} from './meetingCopy';

type DetailTab = 'report' | 'transcript' | 'history';
type ConfirmIntent =
  | { kind: 'delete-session' }
  | { kind: 'delete-report'; minutesVersionId: string; version: number }
  | { kind: 'partial-report'; transcriptVersionId: string }
  | { kind: 'accept-gaps'; sessionId: string }
  | { kind: 'submit-revision'; transcriptId: string }
  | null;

const REPORT_PENDING_TEXT = 'O relatório aparecerá aqui assim que a transcrição completa for consolidada e analisada.';
const REPORT_EMPTY_TEXT: Partial<Record<ServerStage, string>> = {
  no_speech: 'Nenhuma fala identificada: não há relatório para esta reunião.',
  needs_gap_decision: 'O relatório fica pendente até haver uma parte com fala transcrita.',
  transcribing: REPORT_PENDING_TEXT,
  generating_report: REPORT_PENDING_TEXT,
  partial_transcript: 'A transcrição está incompleta. Gere um relatório parcial somente se fizer sentido para a reunião.',
};

function SessionHistory({ sessions, selectedId, onSelect, loading }: {
  sessions: AgendaMeetingSessionSummary[];
  selectedId: string | null;
  onSelect: (sessionId: string) => void;
  loading: boolean;
}) {
  if (loading) {
    return <div className="agenda-meeting__empty" aria-busy="true"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Carregando reuniões…</div>;
  }
  if (!sessions.length) {
    return <div className="agenda-meeting__empty">Nenhuma reunião registrada para este evento.</div>;
  }
  return (
    <div className="agenda-meeting__sessions" aria-label="Reuniões deste evento">
      {sessions.map((session, index) => {
        const stage = serverStageOf(session);
        return (
          <button className="agenda-meeting__session" aria-pressed={selectedId === session.id} data-selected={selectedId === session.id} key={session.id} onClick={() => onSelect(session.id)} type="button">
            <span>
              <span className="agenda-meeting__session-title">Reunião {sessions.length - index}</span>
              <span className="agenda-meeting__session-meta">
                {formatDateTime(session.startedAt ?? session.createdAt)} · {formatDuration(session.activeDurationMs)}
                {session.pipeline === 'legacy_pre_audio' ? ' · registro anterior' : ''}
              </span>
            </span>
            <span className="agenda-meeting__status" data-state={stage === 'recording' ? 'recording' : undefined}>{stage === 'report_ready' ? 'Aguardando revisão' : SERVER_STAGE_LABELS[stage]}</span>
          </button>
        );
      })}
    </div>
  );
}

function ActionCard({ action, members, canReview, busy, onUpdate }: {
  action: AgendaMeetingActionItem;
  members: AgendaMeetingMemberOption[];
  canReview: boolean;
  busy: boolean;
  onUpdate: (update: AgendaMeetingUpdateActionInput) => void;
}) {
  const [dueDate, setDueDate] = useState(action.dueDate ?? '');
  useEffect(() => setDueDate(action.dueDate ?? ''), [action.dueDate]);
  const statusLabel: Record<AgendaMeetingActionItem['status'], string> = {
    proposed: 'Proposta', confirmed: 'Confirmada', in_progress: 'Em andamento', completed: 'Concluída', dismissed: 'Descartada',
  };
  return (
    <article className="agenda-meeting__content-card agenda-meeting__action-card">
      <div className="agenda-meeting__section-heading">
        <h4>{action.title}</h4>
        <span className="agenda-meeting__status">{statusLabel[action.status]}</span>
      </div>
      <dl className="agenda-meeting__action-meta">
        <div><dt>Responsável mencionado</dt><dd>{action.responsibleText || 'Não definido'}</dd></div>
        <div><dt>Prazo</dt><dd>{action.dueDateConfirmed && action.dueDate ? action.dueDate : action.dueDateText || 'Não definido'}</dd></div>
      </dl>
      {canReview && action.status !== 'dismissed' && (
        <div className="agenda-meeting__action-review">
          <label className="agenda-meeting__device-field">
            <span>Responsável confirmado por uma pessoa</span>
            <select
              disabled={busy}
              onChange={(event) => onUpdate({ actionId: action.id, confirmedUserId: event.target.value || null, status: event.target.value ? 'confirmed' : 'proposed' })}
              value={action.confirmedMemberId ?? ''}
            >
              <option value="">Aguardando definição</option>
              {members.map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}
            </select>
          </label>
          <label className="agenda-meeting__device-field">
            <span>Prazo confirmado</span>
            <span className="agenda-meeting__date-editor">
              <input disabled={busy} onChange={(event) => setDueDate(event.target.value)} type="date" value={dueDate} />
              <button className="agenda-meeting__button agenda-meeting__button--compact" disabled={busy || !dueDate || (action.dueDateConfirmed && action.dueDate === dueDate)} onClick={() => onUpdate({ actionId: action.id, dueDate })} type="button">
                Confirmar prazo
              </button>
            </span>
          </label>
          <button className="agenda-meeting__button agenda-meeting__button--compact" disabled={busy} onClick={() => onUpdate({ actionId: action.id, status: action.status === 'completed' ? 'confirmed' : 'completed' })} type="button">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : action.status === 'completed' ? <RotateCcw className="h-4 w-4" /> : <Check className="h-4 w-4" />}
            {action.status === 'completed' ? 'Reabrir ação' : 'Marcar concluída'}
          </button>
        </div>
      )}
    </article>
  );
}

function TranscriptRow({ segment, canEdit, editedText, onTextChange, highlighted }: {
  segment: AgendaMeetingTranscriptSegment;
  canEdit: boolean;
  editedText: string;
  onTextChange: (value: string) => void;
  highlighted: boolean;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!highlighted) return;
    rowRef.current?.focus({ preventScroll: true });
    rowRef.current?.scrollIntoView?.({ block: 'center' });
  }, [highlighted]);
  const kind = segment.kind === 'gap' ? 'gap' : segment.text.trim() ? segment.kind : 'silence';
  return (
    <div className="agenda-meeting__transcript-row" ref={rowRef} tabIndex={-1} data-highlight={highlighted} data-kind={kind} id={`meeting-segment-${segment.id}`}>
      <span className="agenda-meeting__transcript-time">{formatClock(segment.captureStartMs)}</span>
      {kind === 'gap' ? (
        <p className="agenda-meeting__transcript-text">Lacuna de {formatClock(segment.captureStartMs)} a {formatClock(segment.captureEndMs)}: trecho sem transcrição. Nenhuma fala foi reconstruída.</p>
      ) : kind === 'silence' ? (
        <p className="agenda-meeting__transcript-text">Nenhuma fala identificada neste trecho ({formatClock(segment.captureStartMs)}–{formatClock(segment.captureEndMs)}).</p>
      ) : canEdit ? (
        <textarea aria-label={`Trecho em ${formatClock(segment.captureStartMs)}`} className="agenda-meeting__transcript-editor" onChange={(event) => onTextChange(event.target.value)} rows={Math.max(2, Math.ceil(editedText.length / 64))} value={editedText} />
      ) : (
        <p className="agenda-meeting__transcript-text">{segment.text}</p>
      )}
    </div>
  );
}

function canAcceptTranscriptionGaps(detail: AgendaMeetingSessionDetail, stage: ServerStage) {
  const stats = detail.coverageStats;
  return detail.captureState === 'ended' && detail.closedSequence != null
    && (detail.unresolvedSequences?.length ?? 0) > 0
    && (stage === 'failed' || stage === 'transcribing')
    && stats !== undefined && stats.pendingSegments === 0
    && stats.transcribedSegments > stats.silentSegments
    && detail.retryableStage !== 'transcription' && detail.retryableStage !== 'assembly';
}

function StageBanner({ detail, stage, canReview, busyKey, onRun, onConfirm }: {
  detail: AgendaMeetingSessionDetail;
  stage: ServerStage;
  canReview: boolean;
  busyKey: string | null;
  onRun: (action: AgendaMeetingControlAction, payload: AgendaMeetingJson, key: string) => void;
  onConfirm: (intent: ConfirmIntent) => void;
}) {
  const stats = detail.coverageStats;
  const tone = stage === 'failed' || stage === 'no_speech' ? 'error'
    : stage === 'partial_transcript' || stage === 'interrupted' || stage === 'needs_gap_decision' ? 'warn' : undefined;
  let text: string;
  switch (stage) {
    case 'transcribing':
      text = stats?.expectedSegments
        ? `Finalizando transcrição: ${stats.transcribedSegments} de ${stats.expectedSegments} parte(s) de áudio transcritas.`
        : `Transcrevendo o áudio recebido (${stats?.transcribedSegments ?? 0} parte(s) prontas).`;
      break;
    case 'generating_report':
      text = 'Transcrição consolidada. Gerando o relatório.';
      break;
    case 'no_speech':
      text = 'Nenhuma fala identificada. A gravação foi transcrita, mas não há conteúdo para relatório.';
      break;
    case 'needs_gap_decision':
      text = 'O áudio desta reunião está incompleto. Há trechos sem transcrição e nenhuma fala disponível para o relatório.';
      break;
    case 'partial_transcript':
      text = 'A transcrição tem lacunas (áudio que não chegou ou não pôde ser transcrito). O relatório completo não é gerado automaticamente.';
      break;
    case 'failed':
      text = meetingErrorMessage(detail.errorCode);
      break;
    case 'interrupted':
      text = 'A gravação foi interrompida (navegador fechado, recarregado ou aparelho suspenso). O áudio já enviado está preservado.';
      break;
    default:
      text = SERVER_STAGE_LABELS[stage];
  }
  const showRetryTranscription = canReview && (detail.retryableStage === 'transcription' || detail.retryableStage === 'assembly');
  const showAcceptGaps = canReview && canAcceptTranscriptionGaps(detail, stage);
  const showRetryReport = canReview && detail.retryableStage === 'analysis' && stage !== 'no_speech' && stage !== 'needs_gap_decision';
  return (
    <div className="agenda-meeting__stage" data-tone={tone} role="status">
      {isMeetingProcessing(stage) ? <span className="meeting-processing-orb" aria-hidden="true" />
        : stage === 'recording' ? <Mic size={16} aria-hidden="true" />
        : stage === 'paused' ? <Pause size={16} aria-hidden="true" />
        : tone ? <AlertTriangle size={16} aria-hidden="true" />
        : <FileText size={16} aria-hidden="true" />}
      <span className="flex-1">{text}</span>
      {showRetryTranscription && (
        <button className="agenda-meeting__button agenda-meeting__button--compact" disabled={busyKey !== null} onClick={() => onRun('retry_transcription', {}, 'retry-transcription')} type="button">
          <RefreshCw className={cn('h-4 w-4', busyKey === 'retry-transcription' && 'animate-spin')} />Tentar transcrição novamente
        </button>
      )}
      {showAcceptGaps && (
        <button className="agenda-meeting__button agenda-meeting__button--compact" disabled={busyKey !== null} onClick={() => onConfirm({ kind: 'accept-gaps', sessionId: detail.id })} type="button">
          Seguir com lacunas
        </button>
      )}
      {showRetryReport && (
        <button className="agenda-meeting__button agenda-meeting__button--compact" disabled={busyKey !== null} onClick={() => onRun('regenerate_report', { allowPartial: detail.partialAnalysisConfirmed === true }, 'regenerate')} type="button">
          <RefreshCw className={cn('h-4 w-4', busyKey === 'regenerate' && 'animate-spin')} />Tentar gerar relatório novamente
        </button>
      )}
    </div>
  );
}

function SessionDetail({ detail, minutes, localCapture, canReview, canDelete, busyKey, members, onRun, onDownload, onConfirm, editing, setEditing, editedSegments, setEditedSegments }: {
  detail: AgendaMeetingSessionDetail;
  minutes: AgendaMeetingSessionDetail['minutesVersions'][number] | null;
  localCapture: boolean;
  canReview: boolean;
  canDelete: boolean;
  busyKey: string | null;
  members: AgendaMeetingMemberOption[];
  onRun: (action: AgendaMeetingControlAction, payload: AgendaMeetingJson, key: string) => void;
  onDownload: (kind: 'report_pdf' | 'transcript_pdf' | 'transcript_txt', versionId: string) => void;
  onConfirm: (intent: ConfirmIntent) => void;
  editing: boolean;
  setEditing: (value: boolean) => void;
  editedSegments: Record<string, string>;
  setEditedSegments: (updater: (current: Record<string, string>) => Record<string, string>) => void;
}) {
  const [tab, setTab] = useState<DetailTab>('report');
  const [highlight, setHighlight] = useState<string | null>(null);
  const stage = serverStageOf(detail);
  const showServerStage = stage !== 'report_ready' && stage !== 'reviewed'
    && !(localCapture && (stage === 'created' || stage === 'recording' || stage === 'paused'));
  const latestTranscript = detail.transcriptVersions[detail.transcriptVersions.length - 1] ?? null;
  const [selectedTranscriptId, setSelectedTranscriptId] = useState<string | null>(null);
  const [transcriptExpanded, setTranscriptExpanded] = useState(false);
  const transcript = detail.transcriptVersions.find((item) => item.id === selectedTranscriptId) ?? latestTranscript;
  const minutesTranscript = minutes ? detail.transcriptVersions.find((item) => item.id === minutes.sourceTranscriptVersionId) ?? null : null;
  const evidenceSegments = useMemo(() => {
    const segments = new Map<string, AgendaMeetingTranscriptSegment>();
    for (const segment of minutesTranscript?.segments ?? []) {
      segments.set(segment.id, segment);
      if (segment.sourceSegmentId) segments.set(segment.sourceSegmentId, segment);
    }
    return segments;
  }, [minutesTranscript]);
  const evidenceStarts = useMemo(() => new Map(
    [...evidenceSegments].map(([id, segment]) => [id, segment.captureStartMs]),
  ), [evidenceSegments]);
  const pendingActions = minutes?.id === detail.minutesVersions[detail.minutesVersions.length - 1]?.id
    ? detail.actionItems.filter((item) => item.status !== 'dismissed') : [];
  const isLegacy = detail.pipeline === 'legacy_pre_audio';
  const transcriptHasSpeech = Boolean(latestTranscript?.segments.some((segment) => segment.kind !== 'gap' && segment.text.trim()));

  const openEvidence = (segmentId: string) => {
    const segment = evidenceSegments.get(segmentId);
    if (!segment || !minutesTranscript) return;
    setEditing(false);
    setEditedSegments(() => ({}));
    setSelectedTranscriptId(minutesTranscript.id);
    setTranscriptExpanded(true);
    setTab('transcript');
    setHighlight(segment.id);
  };
  const requestReport = (transcriptVersionId: string) => {
    const version = detail.transcriptVersions.find((item) => item.id === transcriptVersionId);
    if (version?.coverage === 'with_gaps' && !detail.partialAnalysisConfirmed) onConfirm({ kind: 'partial-report', transcriptVersionId });
    else onRun('regenerate_report', { transcriptVersionId }, 'regenerate');
  };

  return (
    <section className="agenda-meeting__detail" aria-label="Resultado da reunião">
      {showServerStage && <StageBanner busyKey={busyKey} canReview={canReview} detail={detail} onConfirm={onConfirm} onRun={onRun} stage={stage} />}
      {isLegacy && (
        <div className="agenda-meeting__notice">Registro anterior ao upgrade: o texto foi reconhecido pelo navegador durante a reunião e nenhum áudio foi guardado.</div>
      )}

      <Tabs onValueChange={(value) => setTab(value as DetailTab)} value={tab}>
        <TabsList aria-label="Conteúdo da reunião" className="agenda-meeting__tabs">
          <TabsTrigger className="agenda-meeting__tab" value="report">
            <FileText size={16} aria-hidden="true" />Relatório
          </TabsTrigger>
          <TabsTrigger className="agenda-meeting__tab" value="transcript">
            <AudioLines size={16} aria-hidden="true" />Transcrição
          </TabsTrigger>
          <TabsTrigger className="agenda-meeting__tab" value="history">
            <History size={16} aria-hidden="true" />Histórico
          </TabsTrigger>
        </TabsList>

        <TabsContent className="agenda-meeting__tab-panel" value="report">
          {minutes ? (
            <>
              <MeetingReportView
                key={minutes.id}
                eventTitle={detail.eventSnapshot.title || 'Reunião'}
                evidenceStarts={evidenceStarts}
                meetingDate={detail.startedAt ?? detail.createdAt}
                minutes={minutes}
                onOpenEvidence={openEvidence}
                outdated={Boolean(latestTranscript && minutes.sourceTranscriptVersionId !== latestTranscript.id)}
                transcriptVersionNumber={minutesTranscript?.version ?? null}
              >
                <div className="agenda-meeting__downloads">
                  {canReview && minutes.state === 'ai_draft' && (
                    <button className="agenda-meeting__button" disabled={busyKey !== null} onClick={() => onRun('review_minutes', { minutesVersionId: minutes.id, decision: 'approve' }, 'review')} type="button">
                      <ShieldCheck className="h-4 w-4" />Confirmar revisão humana
                    </button>
                  )}
                  {canReview && latestTranscript && transcriptHasSpeech && !detail.reportQueued && (
                    <button className="agenda-meeting__button" disabled={busyKey !== null} onClick={() => requestReport(latestTranscript.id)} type="button">
                      <Sparkles className="h-4 w-4" />Gerar nova versão do relatório
                    </button>
                  )}
                </div>
              </MeetingReportView>
              {pendingActions.length > 0 && canReview && (
                <details className="meeting-disclosure">
                  <MeetingDisclosureSummary icon={ListChecks} label="Revisar encaminhamentos" count={pendingActions.length} />
                  <p className="agenda-meeting__session-meta">A IA apenas propõe. Responsáveis e prazos só valem depois de confirmados por uma pessoa; nenhuma tarefa é criada automaticamente.</p>
                  {pendingActions.map((action) => (
                    <ActionCard action={action} busy={busyKey === `action:${action.id}`} canReview={canReview} key={action.id} members={members}
                      onUpdate={(update) => onRun('update_action', { ...update }, `action:${update.actionId}`)} />
                  ))}
                </details>
              )}
              {canDelete && (
                <button className="agenda-meeting__button agenda-meeting__button--danger" disabled={busyKey !== null} onClick={() => onConfirm({ kind: 'delete-report', minutesVersionId: minutes.id, version: minutes.version })} type="button">
                  <Trash2 className="h-4 w-4" />Excluir relatório
                </button>
              )}
            </>
          ) : (
            <div className="agenda-meeting__empty">
              {REPORT_EMPTY_TEXT[stage] ?? 'Ainda não há relatório para esta reunião.'}
              {canReview && latestTranscript && transcriptHasSpeech && !detail.reportQueued && stage !== 'generating_report' && (
                <div className="agenda-meeting__controls agenda-meeting__controls--inline">
                  <button className="agenda-meeting__button agenda-meeting__button--primary" disabled={busyKey !== null} onClick={() => requestReport(latestTranscript.id)} type="button">
                    <Sparkles className="h-4 w-4" />{latestTranscript.coverage === 'with_gaps' ? 'Gerar relatório parcial' : 'Gerar relatório'}
                  </button>
                </div>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent className="agenda-meeting__tab-panel" value="transcript">
          {transcript ? (
            <>
              <div className="agenda-meeting__section-heading">
                <span className="agenda-meeting__session-meta">
                  Versão {transcript.version} · {transcript.kind === 'normalized_manual' ? 'correção humana' : isLegacy ? 'texto do navegador' : 'Gemini 3.5 Transcribe'} · {transcript.coverage === 'with_gaps' ? 'com lacunas' : 'completa'}
                </span>
                {detail.transcriptVersions.length > 1 && (
                  <select aria-label="Versão da transcrição" onChange={(event) => { setEditing(false); setEditedSegments(() => ({})); setHighlight(null); setSelectedTranscriptId(event.target.value); }} value={transcript.id}>
                    {[...detail.transcriptVersions].reverse().map((item) => <option key={item.id} value={item.id}>Versão {item.version}</option>)}
                  </select>
                )}
              </div>
              {!transcriptExpanded && (
                <p className="agenda-meeting__preview">{shortPreview(transcript.segments.find((segment) => segment.text.trim())?.text || 'Nenhuma fala identificada nos trechos disponíveis.')}</p>
              )}
              <button className="agenda-meeting__button" type="button" aria-expanded={transcriptExpanded} aria-controls={'transcript-' + transcript.id} onClick={() => setTranscriptExpanded(!transcriptExpanded)}>
                <AudioLines size={16} aria-hidden="true" />{transcriptExpanded ? 'Recolher transcrição' : 'Ver transcrição completa'}
                <ChevronDown size={16} aria-hidden="true" className={transcriptExpanded ? 'rotate-180' : undefined} />
              </button>
              <div id={'transcript-' + transcript.id} hidden={!transcriptExpanded}>{transcriptExpanded && <>
              <div className="agenda-meeting__downloads">
                <button className="agenda-meeting__button" disabled={busyKey !== null} onClick={() => onDownload('transcript_txt', transcript.id)} type="button">
                  {busyKey === `download:transcript_txt:${transcript.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}Baixar TXT
                </button>
                <button className="agenda-meeting__button" disabled={busyKey !== null} onClick={() => onDownload('transcript_pdf', transcript.id)} type="button">
                  {busyKey === `download:transcript_pdf:${transcript.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Baixar PDF
                </button>
                {canReview && (
                  <button className="agenda-meeting__button" onClick={() => { setEditedSegments(() => ({})); setEditing(!editing); }} type="button">{editing ? 'Descartar correção' : 'Corrigir transcrição'}</button>
                )}
              </div>
              <div className="agenda-meeting__transcript">
                {transcript.segments.map((segment) => (
                  <TranscriptRow
                    canEdit={editing && segment.kind !== 'gap' && Boolean(segment.text.trim())}
                    editedText={editedSegments[segment.id] ?? segment.text}
                    highlighted={highlight === segment.id}
                    key={segment.id}
                    onTextChange={(value) => setEditedSegments((current) => ({ ...current, [segment.id]: value }))}
                    segment={segment}
                  />
                ))}
              </div>
              {editing && (
                <div className="agenda-meeting__controls agenda-meeting__controls--inline">
                  <button className="agenda-meeting__button agenda-meeting__button--primary" disabled={busyKey !== null} onClick={() => onConfirm({ kind: 'submit-revision', transcriptId: transcript.id })} type="button">
                    <CheckCircle2 className="h-4 w-4" />Salvar como nova versão
                  </button>
                </div>
              )}
              </>}</div>
            </>
          ) : (
            <div className="agenda-meeting__empty">A transcrição completa aparece aqui depois que todas as partes de áudio forem transcritas e consolidadas.</div>
          )}
        </TabsContent>

        <TabsContent className="agenda-meeting__tab-panel" value="history">
          <ul className="agenda-meeting__timeline">
            <li><span>Início</span><span>{formatDateTime(detail.startedAt ?? detail.createdAt)}</span></li>
            <li><span>Fim</span><span>{detail.endedAt ? formatDateTime(detail.endedAt) : 'Em andamento'}</span></li>
            <li><span>Duração gravada</span><span>{formatDuration(detail.activeDurationMs)} (pausas não contam)</span></li>
            <li><span>Origem</span><span>{isLegacy ? 'Texto reconhecido pelo navegador (registro anterior, sem áudio)' : 'Áudio do microfone · transcrição Gemini 3.5 Transcribe · relatório GPT-6.1 Sol'}</span></li>
            {detail.coverageStats && !isLegacy && (
              <li>
                <span>Cobertura</span>
                <span>
                  {detail.coverageStats.transcribedSegments} parte(s) transcritas
                  {detail.coverageStats.silentSegments ? ` · ${detail.coverageStats.silentSegments} sem fala` : ''}
                  {detail.coverageStats.lostSegments ? ` · ${detail.coverageStats.lostSegments} lacuna(s)` : ''}
                  {detail.coverageStats.failedSegments ? ` · ${detail.coverageStats.failedSegments} com falha` : ''}
                </span>
              </li>
            )}
            {!isLegacy && (
              <li><span>Áudio</span><span>Guardado em área privada só para transcrição; apagado automaticamente {detail.audioRetentionHours ?? 72} h após a consolidação (ou ao excluir/cancelar).</span></li>
            )}
            {detail.transcriptVersions.map((version) => (
              <li key={version.id}><span>{formatDateTime(version.createdAt)}</span><span>Transcrição v{version.version} · {version.kind === 'normalized_manual' ? 'correção humana' : 'original'} · {version.coverage === 'with_gaps' ? 'com lacunas' : 'completa'}</span></li>
            ))}
            {detail.minutesVersions.map((version) => (
              <li key={version.id}>
                <span>{formatDateTime(version.createdAt)}</span>
                <span>Relatório v{version.version} · {modelLabel(version.model)} · {version.state === 'reviewed' ? 'revisado' : version.state === 'superseded' ? 'substituído' : 'rascunho'}{version.isPartial ? ' · parcial' : ''}</span>
              </li>
            ))}
          </ul>
          {canDelete && !['recording', 'paused'].includes(stage) && (
            <button className="agenda-meeting__button agenda-meeting__button--danger agenda-meeting__delete-session" disabled={busyKey !== null} onClick={() => onConfirm({ kind: 'delete-session' })} type="button">
              <Trash2 className="h-4 w-4" />Excluir sessão e todos os conteúdos
            </button>
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
}

function PersistedMeetingWorkspace({ eventId, orgId, eventTitle, canRecord, canReview, canDelete, onCollapse }: Omit<AgendaMeetingWorkspaceProps, 'onBack'> & { eventId: string; orgId: string; onCollapse: () => void }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { myRole } = useCurrentOrg();
  const capture = useOptionalMeetingCapture();
  const edgeClient = useMemo(() => new AgendaMeetingEdgeClient(), []);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [participantsInformed, setParticipantsInformed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmIntent>(null);
  const [editing, setEditing] = useState(false);
  const [editedSegments, setEditedSegments] = useState<Record<string, string>>({});

  const boundHere = capture?.target?.eventId === eventId && capture.target.orgId === orgId;
  const controller = boundHere ? capture?.controller ?? null : null;
  const ownsMeeting = Boolean(boundHere && capture?.isActive);
  const otherMeetingActive = Boolean(capture?.isActive && !boundHere);
  const liveSessionId = ownsMeeting ? controller?.state.sessionId ?? null : null;

  const sessionsQuery = useAgendaMeetingSessions({ eventId, orgId, client: edgeClient, refetchInterval: ownsMeeting ? 15_000 : false });
  const membersQuery = useAgendaMeetingMemberOptions(orgId, canReview);
  const currentSessionId = liveSessionId ?? selectedSessionId;
  const detailQuery = useAgendaMeetingSessionDetail({
    eventId,
    orgId,
    sessionId: currentSessionId,
    client: edgeClient,
    refetchInterval: (detail) => {
      if (!detail) return false;
      const stage = serverStageOf(detail);
      return stage === 'transcribing' || stage === 'generating_report' ? 4_000 : ownsMeeting ? 10_000 : false;
    },
  });
  const result = !sessionsQuery.isError && !detailQuery.isError ? detailQuery.data : null;
  const detail = result && result.id === currentSessionId && result.eventId === eventId && result.orgId === orgId ? result : null;
  const [selectedMinutesId, setSelectedMinutesId] = useState<string | null>(null);
  const versions = detail?.minutesVersions ?? [];
  const minutes = versions.find((version) => version.id === selectedMinutesId)
    ?? [...versions].reverse().find((version) => version.state !== 'superseded') ?? versions[versions.length - 1] ?? null;
  const previousOwned = useRef(ownsMeeting);
  const downloadScope = useRef<AbortController | null>(null);
  useEffect(() => {
    const scope = new AbortController();
    downloadScope.current = scope;
    return () => scope.abort();
  }, [orgId, eventId, user?.id]);

  useEffect(() => {
    if (!selectedSessionId && sessionsQuery.data?.[0]) setSelectedSessionId(sessionsQuery.data[0].id);
  }, [selectedSessionId, sessionsQuery.data]);

  useEffect(() => {
    if (liveSessionId) setSelectedSessionId(liveSessionId);
  }, [liveSessionId]);

  // When the client hands the finalized meeting to the server, refresh the history.
  useEffect(() => {
    if (previousOwned.current && !ownsMeeting) void queryClient.invalidateQueries({ queryKey: agendaMeetingQueryKeys.all });
    previousOwned.current = ownsMeeting;
  }, [ownsMeeting, queryClient]);

  useEffect(() => {
    setEditing(false);
    setEditedSegments({});
    setConfirm(null);
    setSelectedMinutesId(null);
  }, [currentSessionId]);

  const runControl = useCallback(async (action: AgendaMeetingControlAction, payload: AgendaMeetingJson, key: string) => {
    if (!detail) return;
    setBusyKey(key);
    try {
      await edgeClient.control({ action, mutationId: createMeetingMutationId(), eventId, orgId, sessionId: detail.id, payload });
      await queryClient.invalidateQueries({ queryKey: agendaMeetingQueryKeys.all });
      if (action === 'create_revision') setEditing(false);
      if (action === 'delete') setSelectedSessionId(null);
      const messages: Partial<Record<AgendaMeetingControlAction, string>> = {
        delete: 'Sessão e conteúdos excluídos. Ficou apenas o registro administrativo da exclusão.',
        delete_report: 'Relatório excluído. A transcrição foi mantida e nenhum novo relatório será gerado sem pedido.',
        regenerate_report: 'Nova versão do relatório solicitada ao GPT-6.1 Sol.',
        retry_transcription: 'Transcrição reenviada para processamento.',
        accept_transcription_gaps: 'A transcrição será consolidada com as lacunas identificadas.',
        review_minutes: 'Revisão humana registrada.',
        create_revision: 'Correção salva como nova versão da transcrição.',
      };
      toast.success(messages[action] ?? 'Alteração registrada.');
    } catch (error) {
      toast.error(meetingErrorMessage(errorCodeOf(error)));
    } finally {
      setBusyKey(null);
    }
  }, [detail, edgeClient, eventId, orgId, queryClient]);

  const download = useCallback(async (kind: 'report_pdf' | 'transcript_pdf' | 'transcript_txt', versionId: string) => {
    const signal = downloadScope.current?.signal;
    if (!detail || !signal || signal.aborted) return;
    setBusyKey(`download:${kind}:${versionId}`);
    try {
      const result = await edgeClient.exportArtifact({ eventId, orgId, sessionId: detail.id, kind, versionId });
      if (signal.aborted) return;
      const link = document.createElement('a');
      const objectUrl = URL.createObjectURL(result.file);
      link.href = objectUrl;
      link.download = result.fileName;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
      void queryClient.invalidateQueries({ queryKey: agendaMeetingQueryKeys.detail(user?.id ?? null, orgId, eventId, detail.id) });
    } catch (error) {
      if (!signal.aborted) toast.error(meetingErrorMessage(errorCodeOf(error) || 'meeting_export_failed'));
    } finally {
      setBusyKey(null);
    }
  }, [detail, edgeClient, eventId, orgId, queryClient, user?.id]);

  const startCapture = async () => {
    if (!capture || !canRecord || !participantsInformed) return;
    setStarting(true);
    try {
      await capture.startFor({ eventId, orgId, eventTitle }, { consentVersion: MEETING_CONSENT_VERSION, participantsInformed: true });
      toast.success('Gravação iniciada. Você pode fechar este painel e continuar usando a Agenda.');
    } catch (error) {
      const code = errorCodeOf(error);
      if (code !== 'meeting_capture_cancelled') toast.error(meetingErrorMessage(code));
    } finally {
      setStarting(false);
    }
  };

  const submitRevision = (transcriptId: string) => {
    const currentTranscript = detail?.transcriptVersions.find((version) => version.id === transcriptId);
    if (!currentTranscript) return;
    const segments = currentTranscript.segments
      .filter((segment) => segment.kind !== 'gap' && segment.text.trim())
      .map((segment) => ({ sourceSegmentId: segment.sourceSegmentId ?? segment.id, text: (editedSegments[segment.id] ?? segment.text).trim() }));
    if (segments.some((segment) => !segment.text)) {
      toast.error('Trechos com fala não podem ficar vazios na correção.');
      return;
    }
    void runControl('create_revision', { segments }, 'revision');
  };

  const canDeleteDetail = canDelete && (myRole === 'admin' || myRole === 'gestor' || detail?.createdBy === user?.id);
  const canConfirmGaps = canReview && confirm?.kind === 'accept-gaps'
    && detail?.id === confirm.sessionId && canAcceptTranscriptionGaps(detail, serverStageOf(detail));

  return (
    <div className="agenda-meeting__body">
      {minutes && (
        <div className="meeting-report-bar">
          <svg className="meeting-report-bar__sound" viewBox="0 0 400 94" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <g fill="none" stroke="currentColor" strokeWidth="1.3">
              <path d="M0 48C50 48 58 74 97 61S145 4 186 24s42 57 87 40 65-32 127-21" />
              <path d="M0 49C48 49 61 70 99 59s49-47 87-30 47 49 88 34 64-29 126-19" />
              <path d="M0 50C49 50 64 66 101 57s49-35 85-23 47 40 88 28 65-26 126-17" />
              <path d="M0 51c52 0 68 13 103 4s49-23 82-15 52 32 92 20 64-21 123-14" />
              <path d="M0 52c53 0 70 8 105 2s49-13 80-8 55 22 93 12 64-16 122-10" />
            </g>
          </svg>
          <div className="meeting-report-bar__version">
            {versions.length > 1 ? (
              <select aria-label="Versão do relatório" value={minutes.id} onChange={(event) => setSelectedMinutesId(event.target.value)}>
                {[...versions].reverse().map((version) => <option key={version.id} value={version.id}>Versão {version.version} · {formatDateTime(version.createdAt)}</option>)}
              </select>
            ) : <strong>Relatório · versão {minutes.version}</strong>}
            <small>{minutes.isPartial || minutes.coverage === 'with_gaps' ? 'Parcial · ' : ''}{minutes.state === 'reviewed' ? 'Revisão humana confirmada' : minutes.state === 'superseded' ? 'Versão substituída' : 'Rascunho · revisão pendente'}</small>
          </div>
          <button className="agenda-meeting__button agenda-meeting__button--primary" disabled={busyKey !== null} onClick={() => void download('report_pdf', minutes.id)} type="button">
            {busyKey === `download:report_pdf:${minutes.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Baixar relatório em PDF
          </button>
        </div>
      )}
      {ownsMeeting && controller && !capture?.panelOpen && (
        <MeetingCapturePanel controller={controller} eventTitle={eventTitle} onCollapse={onCollapse} />
      )}
      {currentSessionId && detailQuery.isLoading && <div className="agenda-meeting__loading"><Loader2 className="h-4 w-4 animate-spin" />Carregando reunião…</div>}
      {detailQuery.isError && <div className="agenda-meeting__error">Esta reunião não pôde ser lida com suas permissões atuais.</div>}
      {detail && (
        <SessionDetail key={detail.id}
          localCapture={ownsMeeting && detail.id === liveSessionId}
          minutes={minutes}
          busyKey={busyKey}
          canDelete={Boolean(canDeleteDetail)}
          canReview={canReview}
          detail={detail}
          editedSegments={editedSegments}
          editing={editing}
          members={membersQuery.data ?? []}
          onConfirm={setConfirm}
          onDownload={(kind, versionId) => void download(kind, versionId)}
          onRun={(action, payload, key) => void runControl(action, payload, key)}
          setEditedSegments={setEditedSegments}
          setEditing={setEditing}
        />
      )}

      {!ownsMeeting && (otherMeetingActive ? (
        <div className="agenda-meeting__notice" data-tone="gold">
          <strong>Há uma reunião em gravação</strong>: {capture?.target?.eventTitle}. Finalize-a antes de iniciar outra.
          <div className="agenda-meeting__controls agenda-meeting__controls--inline">
            <button className="agenda-meeting__button agenda-meeting__button--compact" onClick={capture?.openPanel} type="button"><Mic className="h-4 w-4" />Abrir reunião ativa</button>
          </div>
        </div>
      ) : (
        <details className="meeting-disclosure" key={minutes ? 'with-report' : 'without-report'} open={minutes ? undefined : true}>
          <MeetingDisclosureSummary icon={AudioLines} label="Gravar reunião" />
          <div className="agenda-meeting__consent">
            <div className="agenda-meeting__notice">
              O áudio do microfone é enviado em partes para uma área privada, transcrito pelo Gemini 3.5 Transcribe e apagado automaticamente até 72 horas depois (ou na hora, se a reunião for excluída). O relatório é gerado pelo GPT-6.1 Sol.
            </div>
            <label className="agenda-meeting__consent-check">
              <input checked={participantsInformed} onChange={(event) => setParticipantsInformed(event.target.checked)} type="checkbox" />
              <span>Confirmo que todos os participantes foram informados de que a reunião será gravada e transcrita.</span>
            </label>
            {!canRecord && <div className="agenda-meeting__notice" data-tone="gold">Seu perfil pode consultar reuniões, mas não pode iniciar gravações.</div>}
            <button className="agenda-meeting__button agenda-meeting__button--primary" disabled={!capture || !canRecord || !participantsInformed || starting} onClick={() => void startCapture()} type="button">
              {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}Iniciar gravação
            </button>
          </div>
        </details>
      ))}

      <div className="agenda-meeting__history-heading">
        <div>
          <p className="agenda-meeting__eyebrow">Histórico do evento</p>
          <h3 className="agenda-meeting__title">Reuniões e relatórios</h3>
        </div>
        <button aria-label="Atualizar histórico" className="agenda-meeting__icon-button" disabled={sessionsQuery.isFetching} onClick={() => void sessionsQuery.refetch()} type="button">
          <RefreshCw className={cn('h-4 w-4', sessionsQuery.isFetching && 'animate-spin')} />
        </button>
      </div>
      {sessionsQuery.isError && <div className="agenda-meeting__error">Não foi possível consultar o histórico com sua sessão atual.</div>}
      {!sessionsQuery.isError && <SessionHistory loading={sessionsQuery.isLoading} onSelect={setSelectedSessionId} selectedId={currentSessionId} sessions={sessionsQuery.data ?? []} />}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => { if (!open) setConfirm(null); }}>
        <AlertDialogContent className="agenda-meeting__confirmation" overlayClassName="agenda-meeting__confirmation-overlay">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === 'delete-session' ? 'Excluir a sessão e todos os conteúdos?'
                : confirm?.kind === 'delete-report' ? `Excluir o relatório versão ${confirm.version}?`
                  : confirm?.kind === 'partial-report' ? 'Gerar relatório parcial?'
                    : confirm?.kind === 'accept-gaps' ? 'Seguir com lacunas?'
                      : 'Salvar correção como nova versão?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === 'delete-session'
                ? 'Serão apagados o áudio temporário, a transcrição, todos os relatórios, encaminhamentos e arquivos exportados desta reunião. Fica somente o registro administrativo de que houve uma exclusão.'
                : confirm?.kind === 'delete-report'
                  ? 'Apaga somente este relatório e seus PDFs. A transcrição continua disponível e nenhum relatório novo será gerado sem você pedir.'
                  : confirm?.kind === 'partial-report'
                    ? 'A transcrição não cobre toda a reunião. O relatório será marcado como PARCIAL na tela e no PDF, e nada será deduzido sobre os trechos ausentes.'
                    : confirm?.kind === 'accept-gaps'
                      ? 'Os trechos indisponíveis ficarão sinalizados na transcrição. Você poderá gerar um relatório parcial depois.'
                      : 'A transcrição original não é alterada. A correção vira uma nova versão, e os relatórios antigos continuam ligados à versão que usaram.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className={confirm?.kind === 'delete-session' || confirm?.kind === 'delete-report' ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : undefined}
              disabled={confirm?.kind === 'accept-gaps' && !canConfirmGaps}
              onClick={() => {
                const intent = confirm;
                setConfirm(null);
                if (!intent) return;
                if (intent.kind === 'delete-session') void runControl('delete', {}, 'delete');
                if (intent.kind === 'delete-report') void runControl('delete_report', { minutesVersionId: intent.minutesVersionId }, 'delete-report');
                if (intent.kind === 'partial-report') void runControl('regenerate_report', { transcriptVersionId: intent.transcriptVersionId, allowPartial: true }, 'regenerate');
                if (intent.kind === 'accept-gaps' && canConfirmGaps) {
                  void runControl('accept_transcription_gaps', {}, 'accept-gaps');
                }
                if (intent.kind === 'submit-revision') submitRevision(intent.transcriptId);
              }}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function AgendaMeetingWorkspace({ onBack, onActiveCaptureChange, ...props }: AgendaMeetingWorkspaceProps) {
  const { eventId, orgId, persistedEvent, className } = props;
  const capture = useOptionalMeetingCapture();
  const registerVisiblePanel = capture?.registerVisiblePanel;
  const otherOrg = Boolean(capture?.target && capture.target.orgId !== orgId);
  const recordingHere = Boolean(capture?.isActive && !otherOrg && eventId && capture.target?.eventId === eventId);
  useEffect(() => { onActiveCaptureChange?.(recordingHere, null); }, [onActiveCaptureChange, recordingHere]);
  useEffect(() => {
    if (persistedEvent && eventId && orgId && !otherOrg) return registerVisiblePanel?.(eventId);
  }, [eventId, orgId, persistedEvent, registerVisiblePanel, otherOrg]);

  if (!persistedEvent || !eventId || !orgId) return null;
  return (
    <section className={cn('agenda-meeting agenda-meeting--screen', className)}>
      <PersistedMeetingWorkspace key={orgId + '/' + eventId} {...props} eventId={eventId} orgId={orgId} onCollapse={onBack} />
    </section>
  );
}
