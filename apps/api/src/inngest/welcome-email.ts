import { eventType, staticSchema } from 'inngest';
import { EVENTS, EventPayloads } from '@stark/shared';
import { config } from '../config';
import { emailSender } from '../email';
import { inngest } from './client';
import { welcomeEmailHtml } from './welcome-email.html';

const userSignedUp = eventType(EVENTS.userSignedUp, {
  schema: staticSchema<EventPayloads[typeof EVENTS.userSignedUp]>(),
});

export const welcomeEmail = inngest.createFunction(
  { id: 'welcome-email', triggers: [userSignedUp] },
  async ({ event, step }) => {
    const { userId, email, name } = event.data;
    const firstName = name.trim().split(/\s+/)[0] || 'there';

    // A throw retries the step. The idempotency key means retries never send a second welcome.
    return step.run('send-welcome-email', async () => {
      const { id } = await emailSender.send({
        to: email,
        subject: 'Welcome to Stark',
        html: welcomeEmailHtml({ firstName, appUrl: config.webUrl }),
        idempotencyKey: `welcome-email/${userId}`,
      });
      return { emailId: id };
    });
  },
);
