import type { AppRouter } from '@repo/api';
import type { TranslateFn } from '@repo/i18n';
import { TRPCClientError } from '@trpc/client';

/**
 * The codes whose message the server wrote on purpose.
 *
 * `@repo/i18n` is loaded on both sides, so these arrive already in French, and
 * `INTERNAL_SERVER_ERROR` has had its message replaced by the `errorFormatter`
 * before it left. Anything else carries wording nobody translated — zod
 * serialises a `BAD_REQUEST` as its issue list, an `UNAUTHORIZED` is thrown
 * with no message at all — and gets the generic sentence instead of pasting
 * English, or JSON, into a French page.
 *
 * The last two never come from a resolver: `apps/server` refuses those above
 * the tRPC adapter and writes the envelope itself, translated the same way.
 */
const AUTHORED_CODES: ReadonlySet<string> = new Set([
  'NOT_FOUND',
  'FORBIDDEN',
  'CONFLICT',
  'INTERNAL_SERVER_ERROR',
  'TOO_MANY_REQUESTS',
  'PAYLOAD_TOO_LARGE',
]);

/**
 * `instanceof` narrows to the unparameterised class, whose `data` is `any`.
 * Naming the router here is what gives the shape below its types — the same
 * `AppRouter` the client is built with, imported as a type only.
 */
function asClientError(error: unknown): TRPCClientError<AppRouter> | undefined {
  return error instanceof TRPCClientError
    ? (error as TRPCClientError<AppRouter>)
    : undefined;
}

/**
 * The tRPC code a failure carries, when it carries one.
 *
 * Absent for anything that never reached a resolver, which is what makes it
 * usable as "the server really said so" — a screen branching on `NOT_FOUND`
 * should not take a connection drop for an answer.
 */
export function apiErrorCode(error: unknown): string | undefined {
  return asClientError(error)?.data?.code;
}

/**
 * What to show the visitor for a failed tRPC call.
 *
 * Never `error.message` directly: the messages worth showing are a subset, and
 * the rest are written for whoever reads the logs.
 */
export function apiErrorMessage(t: TranslateFn, error: unknown): string {
  const clientError = asClientError(error);
  if (!clientError) return t('error.internal');

  // No code means the call never reached a resolver — no connection, or an
  // answer from something that is not our server — and the message on it is
  // the fetch layer's own English.
  const code = clientError.data?.code;
  if (!code) return t('common.networkError');

  return AUTHORED_CODES.has(code) ? clientError.message : t('error.internal');
}
