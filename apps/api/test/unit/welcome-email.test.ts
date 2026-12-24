import { describe, expect, it } from 'vitest';
import { sendWelcomeEmail } from '../../src/inngest/welcome-email';
import { FakeEmailSender } from '../helpers/fake-email-sender';

const user = { userId: 'u-123', email: 'ada@example.test', name: '  Ada   Lovelace ' };

describe('sendWelcomeEmail', () => {
  it('sends one welcome email to the new user, greeting them by first name', async () => {
    const sender = new FakeEmailSender();

    await expect(sendWelcomeEmail(sender, user, 'https://app.example.test')).resolves.toEqual({ emailId: 'email-1' });

    expect(sender.delivered).toHaveLength(1);
    const msg = sender.delivered[0];
    expect(msg.to).toBe('ada@example.test');
    expect(msg.subject).toBe('Welcome to Stark');
    expect(msg.html).toContain('Ada');
    expect(msg.html).not.toContain('Lovelace');
    expect(msg.html).toContain('https://app.example.test');
  });

  it('uses a per-user idempotency key so retries never double-send', async () => {
    const sender = new FakeEmailSender();
    await sendWelcomeEmail(sender, user, 'https://app.example.test');
    await sendWelcomeEmail(sender, user, 'https://app.example.test');
    expect(sender.keys).toEqual(['welcome-email/u-123', 'welcome-email/u-123']);
    expect(sender.delivered).toHaveLength(1);
  });

  it('falls back to "there" when the name is blank', async () => {
    const sender = new FakeEmailSender();
    await sendWelcomeEmail(sender, { ...user, name: '   ' }, 'https://app.example.test');
    expect(sender.delivered[0].html).toContain('there');
  });

  it('throws when the provider rejects, so Inngest retries the step', async () => {
    const sender = new FakeEmailSender();
    sender.failNext = new Error('resend down');
    await expect(sendWelcomeEmail(sender, user, 'https://app.example.test')).rejects.toThrow('resend down');
  });
});
