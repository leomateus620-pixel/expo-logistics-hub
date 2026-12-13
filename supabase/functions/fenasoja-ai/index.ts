import { createHandler } from '../_shared/fenasoja-ai/handler.ts';
import { eleven, interpreter } from '../_shared/fenasoja-ai/providers.ts';
import { registry } from '../_shared/fenasoja-ai/registry.ts';
import { authenticate } from './session.ts';

const value = (key: string) => Deno.env.get(key)?.trim() ?? '';
const gatewayKey = value('LOVABLE_API_KEY');
const direct = value('FENASOJA_AI_SPEECH_PROVIDER') === 'direct';
const apiKey = value('ELEVENLABS_API_KEY');
const voiceId = value('FENASOJA_AI_VOICE_ID') || 'IWjNPa0ORoXjItd6yur0'; // Beatriz, PT-BR, Infinity
const voice = apiKey && (direct || gatewayKey) ? eleven({ apiKey, gatewayKey, voiceId, direct }) : undefined;

Deno.serve(
  createHandler({
    authenticate,
    modules: registry,
    flags: {
      enabled: value('FENASOJA_AI_ENABLED') !== 'false',
      voice: value('FENASOJA_AI_VOICE') !== 'false',
      create: value('FENASOJA_AI_CREATE') !== 'false',
      interpret: !!gatewayKey && value('FENASOJA_AI_INTERPRET') !== 'false',
    },
    secret: value('FENASOJA_AI_SIGNING_KEY') || gatewayKey,
    transcription: voice,
    synthesis: voice,
    interpreter: gatewayKey ? interpreter(gatewayKey) : undefined,
  }),
);
