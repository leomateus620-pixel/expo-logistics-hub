import { z } from 'zod';
import { createLovableProvider, readBoundedJson } from '../workers/provider.ts';
import { Failure } from './domain.ts';
import { fold } from './language.ts';

export interface Transcription {
  listen: (signal: AbortSignal) => Promise<string>;
}
export interface Synthesis {
  speak: (approvedText: string, signal: AbortSignal) => Promise<ReadableStream<Uint8Array>>;
}
export interface Interpreter {
  suggest: (phrase: string) => Promise<'agenda' | 'help' | 'history' | 'unknown'>;
}
type VoiceOptions = {
  apiKey: string;
  gatewayKey?: string;
  voiceId: string;
  direct?: boolean;
  fetcher?: typeof fetch;
};
export function eleven(options: VoiceOptions): Transcription & Synthesis {
  const base = options.direct
    ? 'https://api.elevenlabs.io/v1/'
    : 'https://connector-gateway.lovable.dev/elevenlabs/v1/';
  async function post(path: string, data: unknown, signal: AbortSignal) {
    if (!options.apiKey || (!options.direct && !options.gatewayKey)) throw new Failure('unavailable');
    const credentials: Record<string, string> = options.direct
      ? { 'xi-api-key': options.apiKey }
      : { Authorization: 'Bearer ' + options.gatewayKey, 'X-Connection-Api-Key': options.apiKey };
    const r = await (options.fetcher ?? fetch)(base + path, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...credentials },
      body: data ? JSON.stringify(data) : undefined,
      signal,
    });
    if (!r.ok) {
      await r.body?.cancel();
      throw new Failure(r.status === 429 || r.status === 402 ? 'quota' : 'unavailable');
    }
    return r;
  }
  return {
    async listen(signal) {
      const r = await post('single-use-token/realtime_scribe?max_session_duration_seconds=180', null, signal);
      return z.object({ token: z.string().min(8).max(5000) }).parse(await readBoundedJson(r, 6000)).token;
    },
    async speak(text, signal) {
      if (text.length > 460 || !text.trim() || !/^[a-zA-Z0-9]{16,50}$/.test(options.voiceId))
        throw new Failure('invalid');
      const r = await post(
        'text-to-speech/' + options.voiceId + '/stream?output_format=pcm_24000',
        {
          text,
          model_id: 'eleven_flash_v2_5',
          language_code: 'pt',
          voice_settings: { stability: 0.52, similarity_boost: 0.75 },
        },
        signal,
      );
      if (
        !r.body ||
        !/^(audio\/(pcm|x-pcm|mpeg)|application\/octet-stream)\b/i.test(r.headers.get('content-type') ?? '')
      ) {
        await r.body?.cancel();
        throw new Failure('unavailable');
      }
      let bytes = 0;
      return r.body.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            bytes += chunk.byteLength;
            if (bytes > 24000 * 2 * 45) {
              controller.error(new Error('speech limit'));
              return;
            }
            controller.enqueue(chunk);
          },
        }),
      );
    },
  };
}
const suggestion = z
  .object({ intent: z.enum(['agenda', 'help', 'history', 'unknown']), period: z.enum(['today', 'unknown']) })
  .strict();
const vocabulary = new Set(
  (
    'a as ao aos o os de do da e em no na se me meu minha mim pra por que eu tu hoje agora ' +
    'posso tem tenho quero gostaria sera pode me ajuda ajudar consultar consulta ver mostra olhar ' +
    'tarefas afazeres programacao plano planos compromisso compromissos dia eventos marcado esta ' +
    'historica historico historia origem feira fenasoja informacoes opcoes menus funcoes assistente consegue fazer'
  ).split(' '),
);
// Fallback for underspecified, public vocabulary only. The model cannot propose a write,
// a route, an identifier or a raw function name. Its entire response is untrusted.
export function interpreter(apiKey: string, fetcher?: typeof fetch): Interpreter {
  const provider = createLovableProvider({ apiKey, fetcher });
  return {
    async suggest(phrase) {
      const words = fold(phrase)
        .replace(/[.?!,]/g, '')
        .split(' ');
      if (!words.length || words.length > 24 || words.some((w) => !vocabulary.has(w))) return 'unknown';
      try {
        const result = await provider.complete(
          [
            {
              role: 'system',
              content:
                'Classifica em português um pedido de leitura. agenda apenas para compromissos pessoais de hoje, history para origem da feira, help para ajuda. Em dúvida usa unknown.',
            },
            { role: 'user', content: words.join(' ') },
          ],
          [
            {
              name: 'classificar',
              description: 'Escolha uma intenção e período.',
              readOnly: true,
              inputJsonSchema: {
                type: 'object',
                additionalProperties: false,
                required: ['intent', 'period'],
                properties: {
                  intent: { type: 'string', enum: suggestion.shape.intent.options },
                  period: { type: 'string', enum: suggestion.shape.period.options },
                },
              },
            },
          ],
          AbortSignal.timeout(2600),
        );
        if (result.calls.length !== 1 || result.calls[0].function.name !== 'classificar') return 'unknown';
        const pick = suggestion.parse(JSON.parse(result.calls[0].function.arguments));
        return pick.intent === 'agenda' && pick.period !== 'today' ? 'unknown' : pick.intent;
      } catch {
        return 'unknown';
      }
    },
  };
}
