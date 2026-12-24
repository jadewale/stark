import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config';

const TTL_MS = 5 * 60 * 1000;

// A key just for socket tokens, derived from BETTER_AUTH_SECRET so they can't be confused with anything Better Auth signs.
const key = createHmac('sha256', config.authSecret).update('stark/realtime-token').digest();
const sign = (body: string) => createHmac('sha256', key).update(body).digest('base64url');

/** Short-lived, stateless tokens that let a signed-in user open a socket: `<base64url payload>.<HMAC>`. */
@Injectable()
export class RealtimeTokenService {
  issue(userId: string, now = Date.now()) {
    const exp = now + TTL_MS;
    const body = Buffer.from(JSON.stringify({ sub: userId, exp })).toString('base64url');
    return { token: `${body}.${sign(body)}`, expiresAt: new Date(exp).toISOString() };
  }

  /** The token's userId, or null if it is malformed, forged or expired. */
  verify(token: unknown, now = Date.now()): string | null {
    if (typeof token !== 'string') return null;
    const [body, sig, ...rest] = token.split('.');
    if (!body || !sig || rest.length) return null;
    const given = Buffer.from(sig);
    const expected = Buffer.from(sign(body));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    try {
      const { sub, exp } = JSON.parse(Buffer.from(body, 'base64url').toString());
      return typeof sub === 'string' && typeof exp === 'number' && exp > now ? sub : null;
    } catch {
      return null;
    }
  }
}
