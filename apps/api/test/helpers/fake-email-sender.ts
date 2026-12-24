import type { EmailMessage, EmailSender } from '../../src/email/email-sender';

type Message = Omit<EmailMessage, 'idempotencyKey'>;

/**
 * Records what would have been delivered. Like Resend, a repeated idempotency key delivers nothing new,
 * so a test can replay a send and count real deliveries.
 */
export class FakeEmailSender implements EmailSender {
  delivered: Message[] = [];
  keys: string[] = [];
  /** Throws from the next send or sendBatch call, then clears. */
  failNext?: Error;
  private seen = new Set<string>();
  private nextId = 1;

  async send({ idempotencyKey, ...message }: EmailMessage) {
    this.maybeFail();
    if (idempotencyKey) this.keys.push(idempotencyKey);
    if (!idempotencyKey || !this.seen.has(idempotencyKey)) this.delivered.push(message);
    if (idempotencyKey) this.seen.add(idempotencyKey);
    return { id: `email-${this.nextId++}` };
  }

  async sendBatch(messages: Message[], { idempotencyKey }: { idempotencyKey: string }) {
    this.maybeFail();
    this.keys.push(idempotencyKey);
    if (!this.seen.has(idempotencyKey)) this.delivered.push(...messages);
    this.seen.add(idempotencyKey);
    return { ids: messages.map(() => `email-${this.nextId++}`) };
  }

  private maybeFail() {
    const error = this.failNext;
    this.failNext = undefined;
    if (error) throw error;
  }
}
