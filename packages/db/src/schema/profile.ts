import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { user } from '#schema/auth';
import { sprite } from '#schema/sprite';

/**
 * The public face of an account, in its own table rather than on `user`.
 *
 * `schema/auth.ts` is written by `better-auth generate` and overwritten by every
 * run of it, so a column added there survives exactly until the next `pnpm
 * auth:generate`. Better Auth's answer to that is `user.additionalFields`, and
 * it is the right answer for a scalar — but not for these two: the avatar is a
 * foreign key into `sprite`, which is not part of the auth schema and which the
 * generator has no way to import, and the links are a second table besides.
 *
 * So the account keeps the fields Better Auth owns — id, name, email — and
 * everything a reader sees on `/u/<handle>` lives here, one row per account,
 * created by the sign-up hook in `@repo/auth`.
 *
 * The price is that the handle is not in `session.user` and every read that
 * wants it joins. Which is the better place for it anyway: the session cookie is
 * cached for five minutes, so a handle carried in it would keep answering with
 * the old one for five minutes after a rename — under a URL that had already
 * stopped working.
 */

// The same unit and the same expression as `schema/sprite.ts`, for the same
// reason it gives there: an epoch in milliseconds, so two rows written in one
// second stay distinguishable and no machine has to pick a zone to read it in.
const PROFILE_TIMESTAMP = { mode: 'timestamp_ms' } as const;
const NOW_MS = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

export const userProfile = sqliteTable(
  'user_profile',
  {
    // The account it belongs to, and the primary key: one profile per account,
    // said by the key rather than by a service remembering to check. Cascading,
    // because a profile of a deleted account is a page about nobody — and
    // because the anonymous plugin deletes the guest row the moment its content
    // moves to a real account.
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    // The identity, and the one segment of `/u/<handle>`. Lowercase `[a-z0-9-]`
    // by the time it arrives — `handleInput` in `@repo/contract/profile` folds
    // it — which is what makes the unique index below case-insensitive without
    // SQLite needing a collation: two spellings of one name are already one
    // string when they get here.
    //
    // No CHECK on the alphabet. SQLite would want a `glob` pattern no reader
    // would thank us for, and the zod schema is where that rule is legible —
    // the same call `schema/sprite.ts` makes about `pixels`.
    handle: text('handle').notNull(),
    // Empty rather than null: a profile without a bio has nothing to say, which
    // is a string, not an absence. It saves every reader a null check and the
    // form a second way of spelling "cleared".
    bio: text('bio').notNull().default(''),
    /**
     * The sprite the owner picked to be recognised by, or null for the drawing
     * `avatarSeed` produces.
     *
     * `set null` rather than `cascade`, and the distinction matters: deleting a
     * sprite must cost its author their avatar, not their account. What they get
     * back is the generated one, which is the same fallback a profile starts
     * with — so a deleted avatar degrades to a face rather than to a hole.
     */
    avatarSpriteId: text('avatar_sprite_id').references(() => sprite.id, {
      onDelete: 'set null',
    }),
    // What the default avatar is drawn from, minted once at sign-up. See
    // `AVATAR_SEED_MAX` in `@repo/contract/profile` for why it is stored rather
    // than derived from the handle.
    avatarSeed: integer('avatar_seed').notNull(),
    createdAt: integer('created_at', PROFILE_TIMESTAMP)
      .default(NOW_MS)
      .notNull(),
    updatedAt: integer('updated_at', PROFILE_TIMESTAMP)
      .default(NOW_MS)
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    // What makes « unique » true rather than merely intended. The service picks
    // a free handle before writing, exactly as `claimSlug` does for a sprite, so
    // this fires only on a race between two writers.
    uniqueIndex('user_profile_handle_unique').on(table.handle),
    // Walked in one direction only: `/u/<handle>` arrives with the handle and
    // needs the account. Nothing looks a handle up by account — the join goes
    // through the primary key.
    index('user_profile_avatar_sprite_id_idx').on(table.avatarSpriteId),
  ],
);

/**
 * The links under a profile, one row each.
 *
 * A table rather than a JSON column because the order is data: the owner drags
 * them into the order they want read, and `position` is that order. It is also
 * half the primary key, which is what makes a link addressable at all — there is
 * no id, and two rows of one profile are told apart by where they sit.
 *
 * Rewritten whole on every save, never patched: the form submits the list it
 * has, so the service deletes and re-inserts inside one transaction. That is why
 * nothing outside may hold a reference to a row here.
 */
export const userLink = sqliteTable(
  'user_link',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Zero-based, dense, and assigned by the service from the array's own index
    // — a gap would still read in the right order, but it would mean the
    // rewrite above missed a row.
    position: integer('position').notNull(),
    // The address verbatim, `http`/`https` only. `linkInput` in
    // `@repo/contract/profile` is what enforces the scheme, and it enforces it
    // because the page puts this string straight into an `href`.
    url: text('url').notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.position] })],
);

export type UserProfile = typeof userProfile.$inferSelect;
export type UserLink = typeof userLink.$inferSelect;
