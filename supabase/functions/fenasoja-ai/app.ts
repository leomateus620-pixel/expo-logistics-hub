import { createHandler } from '../_shared/fenasoja-ai/handler.ts';
import { eleven, interpreter } from '../_shared/fenasoja-ai/providers.ts';
import { registry } from '../_shared/fenasoja-ai/registry.ts';
import { voiceProfile } from '../_shared/fenasoja-ai/voice-profile.ts';
import { authenticate } from './session.ts';

const value = (key: string) => Deno.env.get(key)?.trim() ?? '';
const gatewayKey = value('LOVABLE_API_KEY');
const direct = (value('FENASOJA_AI_SPEECH_PROVIDER') || 'direct') === 'direct';
const apiKey = value('ELEVENLABS_API_KEY');
const { voiceId, revision, soltis, stability } = voiceProfile(value);
const voice = apiKey && direct ? eleven({ apiKey, voiceId, stability }) : undefined;

export const handler = createHandler({
  authenticate,
  voiceRevision: revision,
  modules: registry,
  flags: {
    daily: value('FENASOJA_AI_DAILY') !== 'false',
    soltis: !!voice && soltis,
    enabled: value('FENASOJA_AI_ENABLED') !== 'false',
    voice: value('FENASOJA_AI_VOICE') !== 'false',
    create: value('FENASOJA_AI_CREATE') !== 'false',
    interpret: !!gatewayKey && value('FENASOJA_AI_INTERPRET') !== 'false',
  },
  secret: value('FENASOJA_AI_SIGNING_KEY') || gatewayKey,
  transcription: voice,
  synthesis: voice,
  interpreter: gatewayKey ? interpreter(gatewayKey) : undefined,
});
