import { describe, expect, it, vi } from 'vitest';
import type { EmailSender } from '../../src/email/email-sender';
import { sendWelcomeEmail } from '../../src/inngest/welcome-email';

const user = { userId: 'u-123', email: 'ada@example.test', name: '  Ada   Lovelace ' };

function fakeSender(result: Promise<{ id: string }> = Promise.resolve({ id: 'email-1' })) {
  const send = vi.fn<EmailSender['send']>().mockReturnValue(result);
  return { sender: { send } satisfies EmailSender, send };
}

describe('sendWelcomeEmail', () => {
  it('sends one welcome email to the new user, greeting them by first name', async () => {
    const { sender, send } = fakeSender();

    await expect(sendWelcomeEmail(sender, user, 'https://app.example.test')).resolves.toEqual({ emailId: 'email-1' });

    expect(send).toHaveBeenCalledTimes(1);
    const msg = send.mock.calls[0][0];
    expect(msg.to).toBe('ada@example.test');
    expect(msg.subject).toBe('Welcome to Stark');
    expect(msg.html).toContain('Ada');
    expect(msg.html).not.toContain('Lovelace');
    expect(msg.html).toContain('https://app.example.test');
  });

  it('uses a per-user idempotency key so retries never double-send', async () => {
    const { sender, send } = fakeSender();
    await sendWelcomeEmail(sender, user, 'https://app.example.test');
    expect(send.mock.calls[0][0].idempotencyKey).toBe('welcome-email/u-123');
  });

  it('falls back to "there" when the name is blank', async () => {
    const { sender, send } = fakeSender();
    await sendWelcomeEmail(sender, { ...user, name: '   ' }, 'https://app.example.test');
    expect(send.mock.calls[0][0].html).toContain('there');
  });

  it('throws when the provider rejects, so Inngest retries the step', async () => {
    const { sender } = fakeSender(Promise.reject(new Error('resend down')));
    await expect(sendWelcomeEmail(sender, user, 'https://app.example.test')).rejects.toThrow('resend down');
  });
});
