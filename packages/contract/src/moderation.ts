/**
 * What an account is allowed to do beyond owning its own drawings.
 *
 * Two roles, and the shape every other vocabulary in this package has: a tuple
 * is the truth, the constants below name its members, and the column in
 * `@repo/db` is built from it. The browser reads it as a *value* — it is what
 * decides whether the ban control is drawn at all — which is the whole reason
 * this lives here rather than in `@repo/api`.
 *
 * There is no input object to go with it. A ban names the thing being banned
 * and nothing else, so the four procedures take `spriteIdInput` and
 * `profileHandleInput`, which already exist beside this file.
 */
export const USER_ROLES = ['member', 'moderator'] as const;

export type UserRole = (typeof USER_ROLES)[number];

/**
 * What every account is born as, including a guest.
 *
 * The default lives in `@repo/auth`'s `additionalFields`, so a row written by
 * any door carries it — but it is spelled here, once, because the browser
 * compares against it too.
 */
export const USER_ROLE_MEMBER = 'member' satisfies UserRole;

/**
 * The one role that is granted rather than had: `pnpm moderator <email>` is the
 * only thing that writes it, and there is deliberately no procedure that does.
 * A privilege handed out over HTTP is a privilege with an attack surface.
 */
export const USER_ROLE_MODERATOR = 'moderator' satisfies UserRole;

/**
 * The `?error=` a banned account is sent back to `/sign-in` with.
 *
 * Produced by `@repo/auth`, read by `apps/web`, and so exactly the kind of
 * value this package exists for. Better Auth catches an `APIError` thrown out
 * of the OAuth callback and redirects to `onAPIError.errorURL` with the error's
 * `code` in the query — every other code that lands there names an internal
 * failure and is worded as « we asked Google and it did not work », so this one
 * has to be told apart from them to be worded at all.
 */
export const BANNED_SIGN_IN_ERROR = 'ACCOUNT_BANNED';
