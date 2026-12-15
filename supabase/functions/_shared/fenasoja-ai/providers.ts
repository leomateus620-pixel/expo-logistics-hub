import { z } from 'zod';
import { createLovableProvider } from '../workers/provider.ts';
import { fold } from './language.ts';

export interface Interpreter {
  suggest: (phrase: string) => Promise<'agenda' | 'help' | 'history' | 'unknown'>;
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
