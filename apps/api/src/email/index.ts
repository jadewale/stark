import { config } from '../config';
import type { EmailSender } from './email-sender';
import { ResendEmailSender } from './resend-email-sender';

export { BATCH_LIMIT, type EmailMessage, type EmailSender } from './email-sender';

/** The app-wide sender. Better Auth hooks and Inngest functions live outside Nest's container, so this is a plain module instance. */
export const emailSender: EmailSender = new ResendEmailSender(config.resend.apiKey, config.resend.from);
