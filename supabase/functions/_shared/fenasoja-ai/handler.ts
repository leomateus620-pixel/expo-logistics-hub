import { readBoundedJson } from '../workers/provider.ts';
import { requestSchema, responseSchema, tokenResponse, type RequestData } from './contract.ts';
import {
  answer,
  denied,
  expired,
  failed,
  Failure,
  scopeSchema,
  type Flags,
  type Meter,
  type RecordState,
  type Result,
  type Runtime,
  type Scope,
  type Session,
} from './domain.ts';
import { route, type Modules } from './router.ts';
import { bind, resultDigest } from './envelope.ts';
import { markDaily } from './daily.ts';
import { civil } from './language.ts';
import type { Interpreter, Synthesis, Transcription } from './providers.ts';

export type Services = {
  authenticate: (bearer: string, signal: AbortSignal) => Promise<Session>;
  flags: Flags;
  secret: string;
  voiceRevision?: string;
  modules: Modules;
  transcription?: Transcription;
  synthesis?: Synthesis;
  interpreter?: Interpreter;
  now?: () => Date;
};
export function databaseFailure(code: string, message = '') {
  if (code === '42501' || code === 'PT403' || code === 'PGRST301' || /DENIED|FORBIDDEN/.test(message))
    return new Failure('denied');
  if (code === 'PT401' || code === 'PGRST303') return new Failure('auth');
  if (code === '22023' || code === '22007')
    return new Failure('invalid', message.match(/^AI_[A-Z_]+/)?.[0] ?? '');
  if (code === 'P0002' || code === 'PT404' || code === 'PGRST202') return new Failure('unavailable');
  return new Failure('network');
}
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-runtime, x-supabase-client-platform-version, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store, private',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
  });
const loadScope = async (auth: Session, org: string | null) =>
  scopeSchema.parse(await auth.rpc('fenasoja_ai_scope', { _org: org }));
function statusError(reason: Failure['reason']) {
  const status = {
    denied: 403,
    expired: 409,
    invalid: 400,
    auth: 401,
    quota: 429,
    unavailable: 503,
    network: 502,
  }[reason];
  return json({ error: reason }, status);
}
const identity = (s: Scope) => JSON.stringify(s);
async function stillValid(runtime: Runtime) {
  if (identity(await loadScope(runtime.auth, runtime.org)) !== identity(runtime.scope))
    throw new Failure('expired');
}
async function validateView(runtime: Runtime, modules: Modules) {
  const record = runtime.previous;
  if (!record.state.receipt && !record.state.wizard && !record.checksum) return;
  const fresh = await route({ ...runtime, input: { ...runtime.input, command: { kind: 'check' } } }, modules);
  if (
    ['denied', 'expired', 'error'].includes(fresh.status) ||
    (record.checksum && (await resultDigest(fresh)) !== record.checksum)
  )
    throw new Failure('expired');
}
export function createHandler(services: Services) {
  return async function handle(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    if (!services.flags.enabled) return json({ error: 'disabled' }, 503);
    const bearer = req.headers.get('Authorization');
    if (!bearer || !/^Bearer [a-zA-Z0-9._-]{16,8192}$/.test(bearer)) return statusError('auth');
    if (!/^application\/json\b/i.test(req.headers.get('content-type') ?? '')) return statusError('invalid');
    let input: RequestData;
    try {
      input = requestSchema.parse(await readBoundedJson(req, 54000));
    } catch {
      return statusError('invalid');
    }
    const { command, turnId, orgId } = input;
    const signal = AbortSignal.any([
      req.signal,
      AbortSignal.timeout(command.kind === 'speak' ? 46000 : 19500),
    ]);
    const now = services.now?.() ?? new Date();
    let runtime: Runtime | undefined;
    let audit: ((op: string, outcome: string, id?: string) => Promise<boolean>) | undefined;
    const report = (r: Result, extras: Record<string, unknown> = {}) =>
      json(
        responseSchema.parse({
          version: 1,
          asOf: now.toISOString(),
          turnId,
          status: r.status,
          text: r.text,
          spokenText: r.spokenText,
          source: r.source,
          localReading: r.localReading,
          card: r.card,
          destination: r.destination,
          actions: r.actions,
          voice: services.flags.voice && command.kind !== 'hello',
          ...extras,
        }),
      );
    try {
      const auth = await services.authenticate(bearer, signal);
      const scope = await loadScope(auth, orgId);
      const org = scope ? orgId : null;
      audit = async (operation, outcome, resource) =>
        (await auth.rpc('fenasoja_ai_audit', {
          _org: org,
          _turn: turnId,
          _operation: operation,
          _outcome: outcome,
          _resource: resource ?? null,
        })) === true;
      const meter = (op: Meter) => audit!(op, 'begin');
      const envelope = await bind(services.secret, auth, orgId, scope, now);
      const previous = input.context
        ? await envelope.open<RecordState>('context', input.context)
        : { state: {}, actions: [], turnId };
      const { date: today, time } = civil(now);
      runtime = {
        auth,
        org,
        scope,
        input,
        now,
        today,
        time,
        previous,
        flags: services.flags,
        meter,
        suggest: services.interpreter?.suggest,
      };
      if (command.kind === 'daily') {
        const { step } = command;
        if (step === 'presented' || step === 'audio' || step === 'interrupted' || step === 'abandon') {
          await markDaily(runtime, step);
          return new Response(null, { status: 204, headers: cors });
        }
      }
      if (command.kind === 'listen' || command.kind === 'speak') {
        if (!services.flags.voice) throw new Failure('unavailable');
        if (command.kind === 'listen') {
          if (!services.transcription) throw new Failure('unavailable');
          if (input.context) await validateView(runtime, services.modules);
          if (!(await meter('voice'))) throw new Failure('quota');
          const token = await services.transcription.listen(signal);
          await stillValid(runtime);
          return json(tokenResponse.parse({ token, expiresIn: 180, turnId }));
        }
        if (!services.synthesis) throw new Failure('unavailable');
        const speech = await envelope.open<{
          turnId: string;
          phrase: string;
          context?: string;
          revision?: string;
        }>('speech', command.ticket);
        if (
          speech.revision !== services.voiceRevision ||
          speech.turnId !== turnId ||
          !speech.phrase ||
          speech.context !== input.context
        )
          throw new Failure('expired');
        if (!(await meter('speech'))) throw new Failure('quota');
        await validateView(runtime, services.modules);
        await stillValid(runtime);
        const stream = await services.synthesis.speak(speech.phrase, signal);
        return new Response(stream, {
          headers: { ...cors, 'Content-Type': 'audio/pcm;rate=24000', 'X-Accel-Buffering': 'no' },
        });
      }
      if (command.kind === 'check') {
        if (!input.context) throw new Failure('expired');
        await validateView(runtime, services.modules);
        await stillValid(runtime);
        return new Response(null, { status: 204, headers: cors });
      }
      if (!(await meter('turn'))) throw new Failure('quota');
      const result = await route(runtime, services.modules);
      await stillValid(runtime);
      if (!(await audit(result.domain, result.status, result.resource))) throw new Failure('quota');
      const { state } = result;
      const checksum =
        (state?.view && state.view.kind !== 'help') ||
        state?.wizard?.review ||
        (state?.daily && !state.daily.prepared)
          ? await resultDigest(result)
          : undefined;
      const context =
        state || result.actions.length
          ? await envelope.seal('context', { state: state ?? {}, actions: result.actions, turnId, checksum })
          : undefined;
      const phrase =
        result.card?.type === 'daily'
          ? result.approvedIntro
          : command.kind !== 'daily' && result.external
            ? result.spokenText
            : undefined;
      const ticket =
        phrase && services.synthesis && services.flags.voice && phrase.length <= 460
          ? await envelope.seal('speech', { turnId, phrase, context, revision: services.voiceRevision })
          : undefined;
      return report(result, { context, ticket });
    } catch (e) {
      const reason = e instanceof Failure ? e.reason : 'network';
      const silent = ['speak', 'listen', 'check'].includes(command.kind);
      try {
        await audit?.('turn', reason === 'denied' || reason === 'expired' ? reason : 'error');
      } catch {
        /* Do not expose database diagnostics. */
      }
      if (!silent && reason === 'expired') return report(expired());
      if (!silent && reason === 'denied' && runtime) return report(denied({ ...runtime, scope: null }));
      if (!silent && reason === 'unavailable')
        return report(answer('help', 'Essa consulta está indisponível agora.', { status: 'unavailable' }));
      if (!silent && reason === 'network') return report(failed());
      return statusError(reason);
    }
  };
}
