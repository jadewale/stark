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
}
