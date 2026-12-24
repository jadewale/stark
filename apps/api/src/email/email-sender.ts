// The app's only view of email. Swap the provider by adding another implementation.

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  /** Sends with the same key are delivered at most once, so retries are safe. */
  idempotencyKey?: string;
};

export interface EmailSender {
  /** Sends one email and returns the provider's id. Throws if the provider rejects it. */
  send(message: EmailMessage): Promise<{ id: string }>;
  /**
   * Sends up to BATCH_LIMIT emails in one provider call and returns their ids in order. The key covers
   * the whole call: resending the same batch with the same key delivers nothing twice.
   */
  sendBatch(messages: Omit<EmailMessage, 'idempotencyKey'>[], opts: { idempotencyKey: string }): Promise<{ ids: string[] }>;
}

/** The most emails one sendBatch call takes (Resend's batch limit). */
export const BATCH_LIMIT = 100;
