// Signs a user in for e2e tests: a session row plus the cookie Better Auth would have set.
import { createHmac, randomBytes } from 'node:crypto';
import { config } from '../../src/config';
import { schema } from '../../src/db';
import type { Executor } from './db';

/** Inserts a session for the user and returns the signed cookie header (better-call's signCookieValue format). */
export async function signIn(ex: Executor, userId: string): Promise<string> {
  const token = randomBytes(24).toString('hex');
  await ex.insert(schema.session).values({ token, userId, expiresAt: new Date(Date.now() + 60 * 60 * 1000) });
  const signature = createHmac('sha256', config.authSecret).update(token).digest('base64');
  return `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
}
