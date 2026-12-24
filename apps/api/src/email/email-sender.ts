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
}
