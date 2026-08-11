import type { TranslateFn, TranslationKey } from '@repo/i18n';

const TOO_MANY_REQUESTS = 429;

/**
 * The Better Auth failures a visitor can actually cause, mapped to wording of
 * ours. Everything else — a provider outage, a malformed request — is left to
 * the caller's own fallback rather than shown as Better Auth's English.
 */
const MESSAGE_KEYS = {
  INVALID_EMAIL_OR_PASSWORD: 'auth.error.invalidCredentials',
  USER_ALREADY_EXISTS: 'auth.error.emailTaken',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'auth.error.emailTaken',
} as const satisfies Record<string, TranslationKey>;

/**
 * Better Auth answers a failure with its own English sentence, a stable `code`
 * in the body, and — when rate limiting — an `X-Retry-After` in seconds. The
 * code is what to key on; the header is advisory and missing when the server
 * does not expose it through CORS.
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

  const key = error.code
    ? MESSAGE_KEYS[error.code as keyof typeof MESSAGE_KEYS]
    : undefined;

  // Empty rather than the English: the caller owns the fallback wording, so it
  // stays translatable and screen-specific.
  return key ? t(key) : '';
}
