import { EVENTS } from '@stark/shared';
import { sendEvent } from '../inngest/client';

/**
 * Runs once per new account, whichever sign-in method created it. A failed send must not fail sign-up:
 * the account already exists and the welcome email is non-critical.
 */
export async function onUserCreated(u: { id: string; email: string; name: string }, send = sendEvent) {
  await send(EVENTS.userSignedUp, { userId: u.id, email: u.email, name: u.name }).catch((err) =>
    console.error(`user/signed-up not sent for ${u.id}:`, err),
  );
}
