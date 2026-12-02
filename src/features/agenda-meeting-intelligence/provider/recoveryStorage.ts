import { supabase } from '@/integrations/supabase/client';

export const BINDING_KEY = 'fenasoja:agenda-meeting:binding:v1';
const RECOVERY_PREFIX = 'fenasoja:agenda-meeting:recovery:v1:';

/** Present the capture engine with only this account's records from the active organization. */
export function meetingRecoveryStorage(userId: string, orgId: string): Storage | undefined {
  try {
    const source = window.localStorage;
    const namespace = `fenasoja:meeting-owner:${userId}:${orgId}:`;
    const keys = () => Object.keys(source).filter(key => key.startsWith(namespace));
    return {
      get length() { return keys().length; },
      key: (i) => keys()[i]?.slice(namespace.length) ?? null,
      getItem: (key) => source.getItem(namespace + key),
      setItem: (key, value) => source.setItem(namespace + key, value),
      removeItem: (key) => source.removeItem(namespace + key),
      clear: () => keys().forEach(key => source.removeItem(key)),
    };
  } catch {
    return undefined;
  }
}

/** A pre-upgrade binding has no account ID. Ask RLS for its recorded owner before adoption. */
export async function recoverLegacyMeeting(userId: string, orgId: string, destination: Storage) {
  const source = window.localStorage;
  const prefix = RECOVERY_PREFIX + orgId + ':';
  for (const key of Object.keys(source).filter(name => name.startsWith(prefix))) {
    const raw = source.getItem(key);
    if (!raw) continue;
    let record;
    try { record = JSON.parse(raw); } catch { continue; }
    if (!record || record.orgId !== orgId || key !== prefix + record.eventId || typeof record.sessionId !== 'string') continue;
    const { data } = await supabase.from('agenda_meeting_sessions').select('id')
      .eq('id', record.sessionId).eq('event_id', record.eventId).eq('org_id', orgId)
      .eq('started_by', userId).is('deleted_at', null).maybeSingle();
    if (!data || source.getItem(key) !== raw || destination.getItem(key)) continue;
    destination.setItem(key, raw);
    source.removeItem(key);
    // The old title is never needed to recover the audio.
    const oldBinding = source.getItem(BINDING_KEY);
    if (oldBinding) {
      let binding;
      try { binding = JSON.parse(oldBinding); } catch { continue; }
      if (binding?.orgId === orgId && binding?.eventId === record.eventId) source.removeItem(BINDING_KEY);
    }
  }
}
