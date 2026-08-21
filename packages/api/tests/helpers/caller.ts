import type { Session } from '@repo/auth';
import type { user } from '@repo/db/schema';
import { createTRPCContext } from '#lib/trpc';
import { appRouter } from '#root';

/**
 * A caller for the whole router, with the context `apps/server` would have
 * built.
 *
 * `createCaller` skips the HTTP boundary, and with it the `errorFormatter` —
 * which is why every assertion in this suite is on a TRPCError `code` rather
 * than on the wording a browser would be shown.
 */
export function caller(session: Session | null = null) {
  return appRouter.createCaller(
    createTRPCContext({ headers: new Headers(), session }),
  );
}

/**
 * The session shape `createTRPCContext` takes.
 *
 * `typeof auth.$Infer.Session` is inferred off the running Better Auth config —
 * plugins included, which is how the anonymous plugin's `isAnonymous` shows up
 * below — so every field can be spelled out rather than cast away. Only
 * `user.id` is ever read downstream — the rest is what makes the object the
 * type it claims to be.
 */
export function sessionFor(row: typeof user.$inferSelect): Session {
  const now = new Date();

  return {
    session: {
      id: `test-session-${row.id}`,
      token: `test-token-${row.id}`,
      userId: row.id,
      expiresAt: new Date(now.getTime() + 3_600_000),
      createdAt: now,
      updatedAt: now,
      ipAddress: null,
      userAgent: null,
    },
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      emailVerified: row.emailVerified,
      image: row.image,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      isAnonymous: row.isAnonymous,
      // From `user.additionalFields` in `@repo/auth`, so it is part of the
      // session Better Auth infers and has to be spelled here like the rest.
      // It is what `moderationFilter` reads to decide whether a banned row is
      // shown to this caller.
      //
      // Its neighbour `bannedAt` is deliberately absent: the field is declared
      // `returned: false`, so it is not in the session type at all — which is
      // the type saying out loud that a ban is only ever read from the table.
      role: row.role,
    },
  };
}
