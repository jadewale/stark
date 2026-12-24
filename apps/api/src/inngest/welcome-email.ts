import { eventType, staticSchema } from 'inngest';
import { Resend } from 'resend';
import { EVENTS, EventPayloads } from '@stark/shared';
import { config } from '../config';
import { inngest } from './client';
import { welcomeEmailHtml } from './welcome-email.html';

const resend = new Resend(config.resend.apiKey);

const userSignedUp = eventType(EVENTS.userSignedUp, {
  schema: staticSchema<EventPayloads[typeof EVENTS.userSignedUp]>(),
});

export const welcomeEmail = inngest.createFunction(
  { id: 'welcome-email', triggers: [userSignedUp] },
  async ({ event, step }) => {
    const { userId, email, name } = event.data;
    const firstName = name.trim().split(/\s+/)[0] || 'there';

    return step.run('send-welcome-email', async () => {
      const { data, error } = await resend.emails.send(
        {
          from: config.resend.from,
          to: email,
          subject: 'Welcome to Stark',
          html: welcomeEmailHtml({ firstName, appUrl: config.webUrl }),
        },
        // Retries of this step reuse the key, so Resend sends at most one welcome per user.
        { idempotencyKey: `welcome-email/${userId}` },
      );
      // Throwing makes Inngest retry the step.
      if (error) throw new Error(`welcome email failed: ${error.message}`);
      return { emailId: data.id };
    });
  },
);
