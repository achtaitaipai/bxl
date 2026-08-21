import type { TranslateFn } from '@repo/i18n';

const TOO_MANY_REQUESTS = 429;

/**
 * The one Better Auth failure a visitor can read something useful into.
 *
 * There used to be a table of codes here — a wrong password, an email already
 * taken — because a form could tell somebody which of their two fields to fix.
 * There are no fields any more: what remains is « we asked Google and it did not
 * work », and no code Better Auth returns for that is a sentence to show a
 * reader. `unable_to_get_user_info` names a thing to grep the log for, not a
 * thing to do. So the callers word the failure themselves and the codes stay
 * where they belong, in the log — the same call this file already made about
 * everything it did not list.
 *
 * Rate limiting is the exception, and the reason this function still exists: it
 * is the one failure whose answer is « wait, then try again », and the wait is a
 * number only the response knows.
 */
export function authErrorMessage(
  t: TranslateFn,
  error: { status: number; code?: string; message?: string },
  retryAfter: string | null,
): string {
  // Rate limiting carries no code of its own, so the status stays the signal.
  if (error.status === TOO_MANY_REQUESTS) {
    const seconds = Number(retryAfter);

    return Number.isFinite(seconds) && seconds > 0
      ? t('auth.rateLimit.retryIn', { seconds })
      : t('auth.rateLimit.retry');
  }

  // Empty rather than Better Auth's English: the caller owns the fallback
  // wording, so it stays translatable and screen-specific.
  return '';
}
