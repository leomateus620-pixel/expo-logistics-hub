import { supabase } from '@/integrations/supabase/client';
import {
  AGENDA_MEETING_MAX_SEGMENT_BYTES,
  type AgendaMeetingControlAction,
  type AgendaMeetingControlEnvelope,
  type AgendaMeetingControlRequest,
  type AgendaMeetingDetailResult,
  type AgendaMeetingCreateRevisionInput,
  type AgendaMeetingDeleteResult,
  type AgendaMeetingJson,
  type AgendaMeetingListResult,
  type AgendaMeetingReviewMinutesInput,
  type AgendaMeetingSegmentReceiptResult,
  type AgendaMeetingStateResult,
  type AgendaMeetingUpdateActionInput,
  type AgendaMeetingUploadInput,
  type AgendaMeetingUploadResult,
  type CaptureSegmentMetadata,
  type CaptureGapMarker,
  type SegmentReceiptStatus,
  type SegmentTranscriptionReceipt,
} from '../types';
import { AGENDA_MEETING_AUDIO_SEGMENT_MIME_TYPE } from '../capture/mime';

const CONTROL_FUNCTION = 'agenda-meeting-control';
const TRANSCRIBE_FUNCTION = 'agenda-meeting-transcribe-segment';
const EXPORT_FUNCTION = 'agenda-meeting-export';
const EXPORT_TIMEOUT_MS = 60_000;
const CONTROL_TIMEOUT_MS = 20_000;
const SEGMENT_UPLOAD_TIMEOUT_MS = 60_000;

export class AgendaMeetingEdgeError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly status: number | null;
  readonly detail: string | null;

  constructor(
    code: string,
    retryable: boolean,
    status: number | null = null,
    detail: string | null = null,
  ) {
    super(detail ? `${code} (${detail})` : code);
    this.name = 'AgendaMeetingEdgeError';
    this.code = code;
    this.retryable = retryable;
    this.status = status;
    this.detail = detail;
  }
}

export interface AgendaMeetingEdgeClientOptions {
  supabaseUrl?: string;
  publishableKey?: string;
  fetcher?: typeof fetch;
  getAccessToken?: () => Promise<string>;
}

interface ErrorPayload {
  error?: string;
  code?: string;
  retryable?: boolean;
  detail?: string | null;
}

interface UploadPayload {
  ok: true;
  status: SegmentReceiptStatus;
  canonicalReceiptId?: string | null;
  retryAfterMs?: number | null;
  receipt?: SegmentTranscriptionReceipt;
  errorCode?: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isControlEnvelope<TResult>(
  value: unknown,
  expectedAction: AgendaMeetingControlAction,
): value is AgendaMeetingControlEnvelope<TResult> {
  return (
    isRecord(value) &&
    value.ok === true &&
    value.action === expectedAction &&
    Object.prototype.hasOwnProperty.call(value, 'data')
  );
}

const RECEIPT_STATUSES = new Set<SegmentReceiptStatus>([
  'accepted',
  'processing',
  'transcribed',
  'retryable_error',
  'terminal_error',
]);

function isSegmentReceiptStatus(value: unknown): value is SegmentReceiptStatus {
  return typeof value === 'string' && RECEIPT_STATUSES.has(value as SegmentReceiptStatus);
}

async function defaultGetAccessToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new AgendaMeetingEdgeError('session_expired', false, 401);
  }
  return data.session.access_token;
}

async function safeJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  fetcher: typeof fetch,
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort('agenda_meeting_request_timeout'), timeoutMs);
  try {
    return await fetcher(input, { ...init, signal: controller.signal });
  } catch {
    if (controller.signal.aborted) {
      throw new AgendaMeetingEdgeError('request_timeout', true, 408);
    }
    throw new AgendaMeetingEdgeError('network_error', true, null);
  } finally {
    clearTimeout(timeout);
  }
}

function shouldReplayControl(error: AgendaMeetingEdgeError): boolean {
  return error.code === 'request_timeout'
    || error.code === 'network_error'
    || (error.status !== null && error.status >= 500);
}

function classifyHttpError(status: number, payload: unknown): AgendaMeetingEdgeError {
  const body = isRecord(payload) ? (payload as ErrorPayload) : {};
  const code = typeof body.code === 'string' ? body.code : typeof body.error === 'string' ? body.error : 'request_failed';
  const retryable =
    typeof body.retryable === 'boolean' ? body.retryable : status === 408 || status === 429 || status >= 500;
  const detail = typeof body.detail === 'string' ? body.detail : null;
  return new AgendaMeetingEdgeError(code, retryable, status, detail);
}

function requireConfiguration(value: string | undefined, code: string): string {
  if (!value) throw new AgendaMeetingEdgeError(code, false);
  return value.replace(/\/+$/, '');
}

export class AgendaMeetingEdgeClient {
  private readonly supabaseUrl: string;
  private readonly publishableKey: string;
  private readonly fetcher: typeof fetch;
  private readonly getAccessToken: () => Promise<string>;

  constructor(options: AgendaMeetingEdgeClientOptions = {}) {
    this.supabaseUrl = requireConfiguration(
      options.supabaseUrl ?? import.meta.env.VITE_SUPABASE_URL,
      'supabase_url_missing',
    );
    this.publishableKey = requireConfiguration(
      options.publishableKey ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      'supabase_key_missing',
    );
    this.fetcher = options.fetcher ?? fetch;
    this.getAccessToken = options.getAccessToken ?? defaultGetAccessToken;
  }

  async control<TPayload extends AgendaMeetingJson, TResult>(
    request: AgendaMeetingControlRequest<TPayload>,
  ): Promise<TResult> {
    const token = await this.getAccessToken();
    const init: RequestInit = {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: this.publishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetchWithTimeout(
          this.fetcher,
          `${this.supabaseUrl}/functions/v1/${CONTROL_FUNCTION}`,
          init,
          CONTROL_TIMEOUT_MS,
        );
        const payload = await safeJson(response);
        if (!response.ok) throw classifyHttpError(response.status, payload);
        if (!isControlEnvelope<TResult>(payload, request.action)) {
          throw new AgendaMeetingEdgeError('invalid_control_response', false, response.status);
        }
        return payload.data;
      } catch (error) {
        if (
          attempt === 0
          && error instanceof AgendaMeetingEdgeError
          && shouldReplayControl(error)
        ) {
          continue;
        }
        throw error;
      }
    }
    throw new AgendaMeetingEdgeError('request_failed', true);
  }

  /**
   * Sends one complete WAV part. The server stores it privately and answers with a
   * durable receipt; transcription happens asynchronously in the backend worker.
   */
  async uploadSegment(input: AgendaMeetingUploadInput): Promise<AgendaMeetingUploadResult> {
    const { metadata } = input.segment;
    if (input.segment.audio.size !== metadata.bytes) {
      throw new AgendaMeetingEdgeError('segment_size_mismatch', false);
    }
    if (metadata.bytes <= 44 || metadata.bytes > AGENDA_MEETING_MAX_SEGMENT_BYTES) {
      throw new AgendaMeetingEdgeError('segment_size_out_of_bounds', false);
    }
    if (metadata.mimeType !== AGENDA_MEETING_AUDIO_SEGMENT_MIME_TYPE) {
      throw new AgendaMeetingEdgeError('segment_mime_unsupported', false);
    }
    const form = new FormData();
    form.append('metadata', JSON.stringify({
      sessionId: metadata.sessionId,
      segmentId: metadata.id,
      mutationId: input.mutationId,
      sequence: metadata.sequence,
      captureStartMs: metadata.captureStartMs,
      captureEndMs: metadata.captureEndMs,
      sha256: metadata.sha256,
      stats: metadata.stats ?? {},
    }));
    form.append(
      'audio',
      new Blob([input.segment.audio], { type: AGENDA_MEETING_AUDIO_SEGMENT_MIME_TYPE }),
      `parte-${String(metadata.sequence).padStart(5, '0')}.wav`,
    );

    const token = await this.getAccessToken();
    const response = await fetchWithTimeout(
      this.fetcher,
      `${this.supabaseUrl}/functions/v1/${TRANSCRIBE_FUNCTION}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, apikey: this.publishableKey },
        body: form,
      },
      SEGMENT_UPLOAD_TIMEOUT_MS,
    );

    const payload = await safeJson(response);
    if (!response.ok) throw classifyHttpError(response.status, payload);
    if (!isRecord(payload) || payload.ok !== true || !isSegmentReceiptStatus(payload.status)) {
      throw new AgendaMeetingEdgeError('invalid_transcription_response', false, response.status);
    }
    const typedPayload = payload as unknown as UploadPayload;
    const receipt = typedPayload.receipt ?? {
      segmentId: metadata.id,
      sequence: metadata.sequence,
      status: typedPayload.status,
      canonicalReceiptId: typedPayload.canonicalReceiptId ?? null,
      retryAfterMs: typedPayload.retryAfterMs ?? null,
      errorCode: typedPayload.errorCode ?? null,
    };
    if (receipt.segmentId !== metadata.id || receipt.sequence !== metadata.sequence) {
      throw new AgendaMeetingEdgeError('transcription_receipt_mismatch', false, response.status);
    }
    return { receipt };
  }

  /** Downloads an exact version under the current user session. */
  async exportArtifact(input: {
    eventId: string;
    orgId: string;
    sessionId: string;
    kind: 'report_pdf' | 'transcript_pdf' | 'transcript_txt';
    versionId: string;
  }): Promise<{ file: Blob; fileName: string }> {
    const token = await this.getAccessToken();
    const response = await fetchWithTimeout(
      this.fetcher,
      `${this.supabaseUrl}/functions/v1/${EXPORT_FUNCTION}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: this.publishableKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      },
      EXPORT_TIMEOUT_MS,
    );
    if (!response.ok) throw classifyHttpError(response.status, await safeJson(response));
    const isText = input.kind === 'transcript_txt';
    const mediaType = response.headers.get('Content-Type')?.split(';')[0].trim();
    if (mediaType !== (isText ? 'text/plain' : 'application/pdf')) {
      throw new AgendaMeetingEdgeError('invalid_export_response', false, response.status);
    }
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const fileName = /filename="([a-zA-Z0-9_.-]+)"/.exec(disposition)?.[1]
      ?? (isText ? 'transcricao.txt' : 'reuniao.pdf');
    return { file: await response.blob(), fileName };
  }

  list(input: {
    mutationId: string;
    eventId: string;
    orgId: string;
  }): Promise<AgendaMeetingListResult> {
    return this.control({ ...input, action: 'list', payload: {} });
  }

  detail(input: {
    mutationId: string;
    eventId: string;
    orgId: string;
    sessionId: string;
  }): Promise<AgendaMeetingDetailResult> {
    return this.control({ ...input, action: 'detail', payload: {} });
  }

  getSegmentReceipt(input: {
    mutationId: string;
    eventId: string;
    orgId: string;
    sessionId: string;
    segmentId: string;
    sequence: number;
  }): Promise<AgendaMeetingSegmentReceiptResult> {
    const { segmentId, sequence, ...request } = input;
    return this.control({
      ...request,
      action: 'get_segment_receipt',
      payload: { segmentId, sequence },
    });
  }

  markLost(input: {
    mutationId: string;
    eventId: string;
    orgId: string;
    sessionId: string;
    metadata: CaptureSegmentMetadata | CaptureGapMarker;
  }): Promise<{ session: { id: string; version: number } }> {
    const { metadata, ...request } = input;
    return this.control({
      ...request,
      action: 'mark_lost',
      payload: {
        sequence: metadata.sequence,
        segmentId: metadata.id,
        captureStartMs: metadata.captureStartMs,
        captureEndMs: metadata.captureEndMs,
        ...('sha256' in metadata ? { sha256: metadata.sha256 } : {}),
        ...('mimeType' in metadata ? { mimeType: metadata.mimeType } : {}),
        ...('reason' in metadata ? { reason: metadata.reason } : {}),
      },
    });
  }

  createRevision(input: {
    mutationId: string;
    eventId: string;
    orgId: string;
    sessionId: string;
    expectedVersion: number;
    revision: AgendaMeetingCreateRevisionInput;
  }): Promise<AgendaMeetingDetailResult> {
    const { revision, ...request } = input;
    return this.control<AgendaMeetingJson, AgendaMeetingDetailResult>({
      ...request,
      action: 'create_revision',
      payload: { ...revision },
    });
  }

  reviewMinutes(input: {
    mutationId: string;
    eventId: string;
    orgId: string;
    sessionId: string;
    expectedVersion: number;
    review: AgendaMeetingReviewMinutesInput;
  }): Promise<AgendaMeetingDetailResult> {
    const { review, ...request } = input;
    return this.control<AgendaMeetingJson, AgendaMeetingDetailResult>({
      ...request,
      action: 'review_minutes',
      payload: { ...review },
    });
  }

  updateAction(input: {
    mutationId: string;
    eventId: string;
    orgId: string;
    sessionId: string;
    expectedVersion: number;
    update: AgendaMeetingUpdateActionInput;
  }): Promise<AgendaMeetingDetailResult> {
    const { update, ...request } = input;
    return this.control<AgendaMeetingJson, AgendaMeetingDetailResult>({
      ...request,
      action: 'update_action',
      payload: { ...update },
    });
  }

  deleteMeeting(input: {
    mutationId: string;
    eventId: string;
    orgId: string;
    sessionId: string;
    expectedVersion: number;
  }): Promise<AgendaMeetingDeleteResult> {
    return this.control<AgendaMeetingJson, AgendaMeetingDeleteResult>({
      ...input,
      action: 'delete',
      payload: {},
    });
  }

  retryAnalysis(input: {
    mutationId: string;
    eventId: string;
    orgId: string;
    sessionId: string;
    expectedVersion: number;
  }): Promise<AgendaMeetingStateResult> {
    return this.control<AgendaMeetingJson, AgendaMeetingStateResult>({
      ...input,
      action: 'retry_analysis',
      payload: {},
    });
  }
}
