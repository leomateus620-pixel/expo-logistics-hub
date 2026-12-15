import { createHandler } from '../_shared/fenasoja-ai/handler.ts';
import { interpreter } from '../_shared/fenasoja-ai/providers.ts';
import { registry } from '../_shared/fenasoja-ai/registry.ts';
import { authenticate } from './session.ts';

const value = (key: string) => Deno.env.get(key)?.trim() ?? '';
const gatewayKey = value('LOVABLE_API_KEY');

export const handler = createHandler({
  authenticate,
  modules: registry,
  flags: {
    daily: value('FENASOJA_AI_DAILY') !== 'false',
    enabled: value('FENASOJA_AI_ENABLED') !== 'false',
    create: value('FENASOJA_AI_CREATE') !== 'false',
    interpret: !!gatewayKey && value('FENASOJA_AI_INTERPRET') !== 'false',
  },
  secret: value('FENASOJA_AI_SIGNING_KEY') || gatewayKey,
  interpreter: gatewayKey ? interpreter(gatewayKey) : undefined,
});
