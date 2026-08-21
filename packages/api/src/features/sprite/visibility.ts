import { sprite, user } from '@repo/db/schema';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import type { Session } from '@repo/auth';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';
import { and, isNull } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

/**
 * Who is asking, as every read in this package needs to know it.
 *
 * One object rather than the `viewerId?: string` these services used to pass
 * around, because the second half is not optional the way the first is: whether
 * a banned row is shown has to be answered by *every* query, and a boolean
 * travelling beside an id is a boolean somebody forgets to forward. Bundled,
 * the type refuses the call instead.
 *
 * `id` is still optional — the feed and a sprite's page read signed out — and
 * `isModerator` is not. A reader with no session is `{ isModerator: false }`,
 * said explicitly.
 */
export type Reader = {
  /** The account asking, or `undefined` for a visitor with no session. */
  id?: string;
  /**
   * Whether they may read what has been banned.
   *
   * Read off the session rather than from the table, and the choice is worth
   * knowing: `session.cookieCache` is five minutes, so someone who has just
   * stopped being a moderator keeps *seeing* banned rows for up to five minutes.
   * That is a stale tile and nothing more. Every moderation **write** goes
   * through `moderatorProcedure`, which reads the row — see `lib/trpc.ts`.
   */
  isModerator: boolean;
};

/** The reader a request carries, whoever they turn out to be. */
export function readerFrom(session: Session | null): Reader {
  return {
    id: session?.user.id,
    // `role` arrives on the session from `user.additionalFields`; it is
    // nullable in the column and absent on a row written before this feature,
    // which reads as « not a moderator » without a branch.
    isModerator: session?.user.role === USER_ROLE_MODERATOR,
  };
}

/**
 * The rule this whole feature turns on, in one place:
 *
 * > a sprite is readable if it has not been banned, and neither has its author.
 *
 * Both halves, because banning an account is banning everything it drew — and
 * doing that by stamping every one of its sprites would be a write whose size
 * is the account's, and a second state to keep in step with the first.
 *
 * A moderator reads past it, which is what « it only appears for them » means:
 * the row is still there, still theirs to unban, and marked so on screen.
 *
 * Returns `undefined` for a moderator rather than a tautology, because that is
 * what `and()` drops — the query they run is the query without the clause.
 *
 * **This reads `user.banned_at`, so every query using it must have `user`
 * joined.** Every read of a sprite in this package already joins it for the
 * byline; the one exception is noted where it happens.
 */
export function readableSprites(reader: Reader): SQL | undefined {
  if (reader.isModerator) return undefined;

  return and(isNull(sprite.bannedAt), isNull(user.bannedAt));
}

/**
 * The same rule over a second name for the table — a fork, a parent, an avatar.
 *
 * `sprite` is joined to itself four times in this feature, and an aliased row
 * cannot be filtered by the clause above: `sprite.bannedAt` names the outer
 * one, so the column is handed in rather than the table — an alias is a
 * different type of the same shape, and only the column survives the crossing.
 *
 * The author's own ban is deliberately not part of this: these rows are either
 * correlated with a sprite whose author has already been checked, or read as a
 * drawing rather than as a sprite.
 *
 * On a `left join` this is not a filter but a condition, and the difference is
 * the whole point for an avatar: a banned drawing must not remove its owner
 * from a list, it must leave them without a face. The join finds nothing,
 * `toProfileAvatar` falls back to `avatarSeed`, and the account degrades to a
 * generated face rather than to a hole — the very degradation
 * `user_profile.avatar_sprite_id` already describes for a deleted sprite.
 */
export function aliasReadable(
  bannedAt: AnySQLiteColumn,
  reader: Reader,
): SQL | undefined {
  return reader.isModerator ? undefined : isNull(bannedAt);
}

/**
 * Whether an account is open, from the point of view of whoever is asking.
 *
 * The profile page's own gate. A banned account answers `NOT_FOUND` like an
 * address nobody claimed, for the reason the sprite service gives about drafts:
 * telling a visitor that the account exists but is not theirs to see is telling
 * them that it exists.
 *
 * Their own ban does not open it back up to them, which is the same call
 * `ownSprite` makes about a banned drawing: what is hidden is hidden from
 * everyone but a moderator, or « banned » would need a third state to say how
 * it differs from « banned, except for you ».
 */
export function readableUsers(reader: Reader): SQL | undefined {
  return reader.isModerator ? undefined : isNull(user.bannedAt);
}
