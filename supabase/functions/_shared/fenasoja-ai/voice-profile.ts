const beatriz = 'IWjNPa0ORoXjItd6yur0';
const valid = (id: string) => /^[a-zA-Z0-9]{16,50}$/.test(id);

// A custom voice is opt-in. Bind the pt-BR listening approval to this exact
// voice, so replacing the ID cannot silently transfer the previous approval.
export function voiceProfile(value: (k: string) => string) {
  const fallback = value('FENASOJA_AI_VOICE_ID');
  const profile = value('FENASOJA_AI_VOICE_PROFILE');
  const custom = value('FENASOJA_AI_CUSTOM_VOICE_ID');
  const ready =
    (profile === 'institutional' || profile === 'soltis') &&
    valid(custom) &&
    value('FENASOJA_AI_VOICE_CONSENT') === 'approved' &&
    value('FENASOJA_AI_VOICE_PT_BR_VERIFIED_ID') === custom;
  const voiceId = ready ? custom : valid(fallback) ? fallback : beatriz;
  return {
    voiceId,
    stability: ready ? (0.5 as const) : (0.52 as const),
    soltis: ready && profile === 'soltis',
    revision: (ready ? profile : 'default') + '-' + voiceId,
  };
}
