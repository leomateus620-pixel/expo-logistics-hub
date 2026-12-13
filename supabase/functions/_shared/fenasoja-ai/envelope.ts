import { Failure, type Session, type Scope, type Result } from './domain.ts';

const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
const base64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('/', '_')
    .replaceAll('+', '-')
    .replace(/=+$/, '');
const decode = (data: string) =>
  Uint8Array.from(atob(data.replaceAll('_', '/').replaceAll('-', '+')), (ch) => ch.charCodeAt(0));
export const digest = async (value: unknown) =>
  base64(new Uint8Array(await crypto.subtle.digest('SHA-256', encode(value))));
export const resultDigest = (r: Result) =>
  digest([r.status, r.text, r.card, r.localReading, r.source, r.actions]);
/** Short-lived opaque state. The browser cannot select a scope or insert a new action. */
export async function bind(secret: string, auth: Session, org: string | null, scope: Scope, now: Date) {
  if (!secret || secret.length < 24) throw new Failure('unavailable');
  const key = await crypto.subtle.importKey(
    'raw',
    await crypto.subtle.digest('SHA-256', encode(['fenasoja-ai:v1', secret])),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
  const subject = await digest([auth.actor, auth.sessionId, org, scope]);
  const aad = (purpose: string) => encode([subject, purpose]);
  return {
    async seal(purpose: 'context' | 'speech', body: unknown) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = encode([now.getTime() + (purpose === 'speech' ? 45000 : 1200000), body]);
      if (data.byteLength > 17800) throw new Failure('invalid');
      const ciphertext = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: aad(purpose) },
        key,
        data,
      );
      return base64(new Uint8Array([...iv, ...new Uint8Array(ciphertext)]));
    },
    async open<T>(purpose: 'context' | 'speech', ticket: string): Promise<T> {
      try {
        const bytes = decode(ticket);
        const plaintext = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: aad(purpose) },
          key,
          bytes.slice(12),
        );
        const [expires, body] = JSON.parse(new TextDecoder().decode(plaintext));
        if (!Number.isFinite(expires) || expires <= now.getTime()) throw Error();
        return body as T;
      } catch {
        throw new Failure('expired');
      }
    },
  };
}
