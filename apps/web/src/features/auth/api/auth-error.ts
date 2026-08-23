import type { TranslateFn } from '@repo/i18n';

const TOO_MANY_REQUESTS = 429;

/** What Better Auth hands back when it got an answer it did not like. */
type AuthFailure = { status: number; code?: string; message?: string };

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
  error: AuthFailure,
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

/**
 * A Better Auth call, run so that neither way it fails escapes as English
 * nobody wrote.
 *
 * There are two, and only the first goes through `authErrorMessage` above:
 * Better Auth *returns* a failure it got an answer for, which is why that one
 * has a status and a 429 has a delay. The other is the fetch throwing — no
 * answer at all, a dropped connection or a preflight that did not pass — and
 * what it throws is a `TypeError` carrying the browser's own wording. « Failed
 * to fetch » in Chrome, « NetworkError when attempting to fetch resource » in
 * Firefox: two strings, one language, translated nowhere, and both of them were
 * reaching the reader through a `mutationFn` that only ever guarded the
 * returned half.
 *
 * `apiErrorMessage` makes the same call for the tRPC client — a failure with no
 * code never reached a resolver, and gets `common.networkError` rather than the
 * fetch layer's message. This is that rule, on the other client.
 *
 * Rejecting rather than returning, because react-query needs a rejection to
 * enter its error state, and because Better Auth returns its failures instead
 * of throwing them. The message may still be the empty string — that is
 * `authErrorMessage`'s contract, the caller owning the fallback wording so it
 * stays screen-specific.
 */
export async function attemptAuth(
  t: TranslateFn,
  call: (fetchOptions: {
    onError: (context: { response: Response }) => void;
  }) => Promise<{ error?: AuthFailure | null }>,
): Promise<void> {
  // The retry delay of a rate limit only reaches us through the response hook,
  // hence the capture.
  let retryAfter: string | null = null;

  let answer;
  try {
    answer = await call({
      onError: ({ response }) => {
        retryAfter = response.headers.get('X-Retry-After');
      },
    });
  } catch {
    throw new Error(t('common.networkError'));
  }

  if (answer.error)
    throw new Error(authErrorMessage(t, answer.error, retryAfter));
}
