import { Resend } from 'resend';
import type { EmailMessage, EmailSender } from './email-sender';

// The only file that imports Resend.
export class ResendEmailSender implements EmailSender {
  private readonly resend: Resend;

  constructor(apiKey: string, private readonly from: string) {
    this.resend = new Resend(apiKey);
  }

  async send({ to, subject, html, idempotencyKey }: EmailMessage) {
    const { data, error } = await this.resend.emails.send(
      { from: this.from, to, subject, html },
      idempotencyKey ? { idempotencyKey } : undefined,
    );
    if (error) throw new Error(`send failed: ${error.message}`);
    return { id: data.id };
  }

  async sendBatch(messages: Omit<EmailMessage, 'idempotencyKey'>[], { idempotencyKey }: { idempotencyKey: string }) {
    const { data, error } = await this.resend.batch.send(
      messages.map(({ to, subject, html }) => ({ from: this.from, to, subject, html })),
      { idempotencyKey },
    );
    if (error) throw new Error(`batch send failed: ${error.message}`);
    return { ids: data.data.map((d) => d.id) };
  }
}
