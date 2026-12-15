import {
  requestSchema,
  responseSchema,
  tokenResponse,
  type Answer,
  type RequestData,
  type Command,
} from '../../../supabase/functions/_shared/fenasoja-ai/contract';
export type {
  Answer,
  Action,
  Card,
  DailySection,
  Command,
  Destination,
  Draft,
  Item,
} from '../../../supabase/functions/_shared/fenasoja-ai/contract';
export { dateLabel, percent, confirms } from '../../../supabase/functions/_shared/fenasoja-ai/contract';

export type Screen = RequestData['screen'];
export type AssistantFetch = (request: RequestData, signal: AbortSignal) => Promise<Response>;
export class RequestFault extends Error {
  constructor(readonly reason: 'scope' | 'network' | 'quota' | 'disabled' | 'unavailable' | 'contract') {
    super(reason);
  }
}
async function bounded<T>(job: (signal: AbortSignal) => Promise<T>, parent: AbortSignal, ms: number) {
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  const timer = setTimeout(stop, ms);
  parent.addEventListener('abort', stop, { once: true });
  try {
    if (parent.aborted) throw new DOMException('Interrompido', 'AbortError');
    return await job(ctrl.signal);
  } finally {
    clearTimeout(timer);
    parent.removeEventListener('abort', stop);
  }
}
export function transport(post: AssistantFetch, orgId: string | null, screen: () => Screen) {
  const request = async (
    command: Command,
    context: string | undefined,
    signal: AbortSignal,
    turnId: string,
  ) => {
    const body = requestSchema.safeParse({ version: 1, orgId, command, turnId, context, screen: screen() });
    if (!body.success) throw new RequestFault('contract');
    const response = await post(body.data, signal);
    if (signal.aborted) {
      void response.body?.cancel();
      throw new DOMException('Interrompido', 'AbortError');
    }
    if (!response.ok) {
      if ([401, 403, 409, 410].includes(response.status)) throw new RequestFault('scope');
      if (response.status === 429) throw new RequestFault('quota');
      if (response.status === 503) {
        const reason = await response.json().catch(() => null);
        throw new RequestFault(reason?.error === 'disabled' ? 'disabled' : 'unavailable');
      }
      throw new RequestFault(response.status === 400 ? 'contract' : 'network');
    }
    return response;
  };
  return {
    async send(
      command: Command,
      context: string | undefined,
      signal: AbortSignal,
      turnId: string,
    ): Promise<Answer> {
      // Consumption is never retried. A slow preparation must not eat into
      // the time available for the already-authorized card to arrive.
      let deadline = 22500;
      if (command.kind === 'daily' && command.step === 'prepare') deadline = 8500;
      if (command.kind === 'daily' && command.step === 'consume') deadline = 12500;
      return bounded(
        async (s) => {
          const response = await request(command, context, s, turnId);
          const reply = responseSchema.safeParse(await response.json());
          if (!reply.success || reply.data.turnId !== turnId) throw new RequestFault('contract');
          return reply.data;
        },
        signal,
        deadline,
      );
    },
    async mark(step: 'abandon' | 'presented' | 'audio' | 'interrupted', context: string) {
      return bounded(
        async (signal) => {
          const response = await request({ kind: 'daily', step }, context, signal, crypto.randomUUID());
          return response.status === 204;
        },
        new AbortController().signal,
        10000,
      );
    },
    async check(context: string, signal: AbortSignal) {
      return bounded(
        async (s) => {
          const response = await request({ kind: 'check' }, context, s, crypto.randomUUID());
          if (response.status !== 204) throw new RequestFault('scope');
        },
        signal,
        11000,
      );
    },
    async listen(context: string | undefined, signal: AbortSignal) {
      return bounded(
        async (s) => {
          const turnId = crypto.randomUUID();
          const response = await request({ kind: 'listen' }, context, s, turnId);
          const token = tokenResponse.safeParse(await response.json());
          if (!token.success || token.data.turnId !== turnId) throw new RequestFault('contract');
          return token.data;
        },
        signal,
        10000,
      );
    },
    async speak(answer: Answer, signal: AbortSignal) {
      if (!answer.ticket) throw new RequestFault('unavailable');
      const response = await request(
        { kind: 'speak', ticket: answer.ticket },
        answer.context,
        signal,
        answer.turnId,
      );
      if (!response.body || !/^audio\/pcm;\s*rate=24000$/i.test(response.headers.get('content-type') ?? ''))
        throw new RequestFault('contract');
      return response.body;
    },
  };
}
export type Transport = ReturnType<typeof transport>;
export const networkMessage = 'Não consegui conferir isso agora. Quer tentar de novo?';
