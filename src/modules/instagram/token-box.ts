// Secrets around the Instagram connection: tokens are stored encrypted (AES-256-GCM), the login "state" is signed and
// tied to the studio user who started it, and Meta's deauthorize / data-deletion calls are checked by their signature.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** INSTAGRAM_TOKEN_KEY: 32 random bytes as base64 or hex. Outside production a key derived from the app secret is used. */
export function tokenKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const raw = env.INSTAGRAM_TOKEN_KEY?.trim();
  if (raw) {
    const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
    if (key.length !== 32) throw new Error('INSTAGRAM_TOKEN_KEY must be 32 bytes (base64 or 64 hex characters).');
    return key;
  }
  if (env.NODE_ENV === 'production') throw new Error('Set INSTAGRAM_TOKEN_KEY to store Instagram logins.');
  return createHash('sha256').update(`socialstudio-instagram-token:${env.INSTAGRAM_APP_SECRET ?? 'dev'}`).digest();
}

export function sealToken(token: string, key = tokenKey()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), body.toString('base64')].join(':');
}

export function openToken(sealed: string, key = tokenKey()): string {
  const [version, iv, tag, body] = sealed.split(':');
  if (version !== 'v1' || !iv || !tag || !body) throw new Error('Unknown token format.');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
}

const base64url = (data: Buffer | string) => Buffer.from(data).toString('base64url');
const sign = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest();
const sameBytes = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

const stateLifetimeMs = 15 * 60_000;

/** The `state` sent to Instagram's login: which studio user started it, and until when it is good. */
export function loginState(userId: string, secret: string, now = Date.now()): string {
  const payload = base64url(JSON.stringify({ u: userId, e: now + stateLifetimeMs, n: randomBytes(9).toString('base64url') }));
  return `${payload}.${sign(payload, secret).toString('base64url')}`;
}

/** True only for a state this server signed, still in time, started by this same studio user. */
export function checkLoginState(state: unknown, userId: string, secret: string, now = Date.now()): boolean {
  if (typeof state !== 'string' || state.length > 600) return false;
  const [payload, signature] = state.split('.');
  if (!payload || !signature || !sameBytes(Buffer.from(signature, 'base64url'), sign(payload, secret))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.u === userId && typeof data.e === 'number' && data.e > now;
  } catch { return false; }
}

/** Meta's `signed_request` (deauthorize and data-deletion callbacks): the Instagram user id, or null when forged. */
export function readSignedRequest(signedRequest: unknown, secret: string): { userId: string } | null {
  if (typeof signedRequest !== 'string' || signedRequest.length > 4000) return null;
  const [signature, payload] = signedRequest.split('.');
  if (!signature || !payload || !sameBytes(Buffer.from(signature, 'base64url'), sign(payload, secret))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.algorithm && String(data.algorithm).toUpperCase() !== 'HMAC-SHA256') return null;
    return data.user_id ? { userId: String(data.user_id) } : null;
  } catch { return null; }
}
