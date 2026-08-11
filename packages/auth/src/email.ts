import { logger } from '@repo/logger';

type Email = {
  to: string;
  subject: string;
  body: string;
};

// Mock transport: emails are logged, never sent. Replace the body of this
// function with a real provider (Resend, Postmark, SES...) when the project
// needs delivery — every caller goes through here.
//
// The mock has nothing to await, but the signature is the contract: callers
// already await it and a real provider will need them to, so `async` stays.
// eslint-disable-next-line @typescript-eslint/require-await
export async function sendEmail({ to, subject, body }: Email): Promise<void> {
  logger.info({ to, subject }, 'email sent');
  // The body holds the verification link, so it stays out of the default level
  // — a production log is the wrong place to leave a working one.
  logger.debug({ body }, 'email body');
}
