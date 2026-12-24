import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config';

// A key just for unsubscribe links, derived from BETTER_AUTH_SECRET so it can't be confused with
// anything Better Auth or the realtime tokens sign.
const key = createHmac('sha256', config.authSecret).update('stark/unsubscribe-token').digest();
const sign = (userId: string) => createHmac('sha256', key).update(userId).digest('base64url');

/** `<userId>.<HMAC>`. No expiry: an unsubscribe link in an old email must keep working. */
export function signUnsubscribeToken(userId: string): string {
  return `${userId}.${sign(userId)}`;
}

/** The token's userId, or null if it is malformed or forged. */
export function verifyUnsubscribeToken(token: unknown): string | null {
  if (typeof token !== 'string') return null;
  const [userId, sig, ...rest] = token.split('.');
  if (!userId || !sig || rest.length) return null;
  const given = Buffer.from(sig);
  const expected = Buffer.from(sign(userId));
  return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null;
}
