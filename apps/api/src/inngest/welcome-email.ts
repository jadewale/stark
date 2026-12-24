import { eventType, staticSchema } from 'inngest';
import { EVENTS, EventPayloads } from '@stark/shared';
import type { EmailSender } from '../email/email-sender';
import { config } from '../config';
import { emailSender } from '../email';
import { inngest } from './client';
import { welcomeEmailHtml } from './welcome-email.html';

const userSignedUp = eventType(EVENTS.userSignedUp, {
  schema: staticSchema<EventPayloads[typeof EVENTS.userSignedUp]>(),
});

type SignedUp = EventPayloads[typeof EVENTS.userSignedUp];

/** Builds and sends the welcome email. Pure apart from the sender, so it is unit-tested with a fake. */
export async function sendWelcomeEmail(sender: EmailSender, user: SignedUp, appUrl: string) {
  const firstName = user.name.trim().split(/\s+/)[0] || 'there';
  // The idempotency key means Inngest retries never send a second welcome.
  const { id } = await sender.send({
    to: user.email,
    subject: 'Welcome to Stark',
    html: welcomeEmailHtml({ firstName, appUrl }),
    idempotencyKey: `welcome-email/${user.userId}`,
  });
  return { emailId: id };
}

export const welcomeEmail = inngest.createFunction(
  { id: 'welcome-email', triggers: [userSignedUp] },
  async ({ event, step }) =>
    // A throw retries the step.
    step.run('send-welcome-email', () => sendWelcomeEmail(emailSender, event.data, config.webUrl)),
);
