import { db } from '@repo/db';
import {
  sprite,
  spriteLike,
  user,
  userLink,
  userProfile,
} from '@repo/db/schema';
import type { TranslateFn } from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import { and, asc, count, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { SPRITE_PUBLISHED } from '@repo/contract/sprite';
import { handleFromName } from '@repo/contract/profile';
import type { UpdateProfileInput } from '@repo/contract/profile';

import { toProfileAvatar } from '#features/profile/avatar';
// The ban rule lives beside the drawings it is mostly about, and this file
// reads it the way `features/sprite` reads `avatar.ts` from here — the two
// features share what they both have to agree on rather than each keeping a
// copy. See `apps/web` for the opposite rule, which does not apply on this side.
import {
  aliasReadable,
  readableUsers,
  type Reader,
} from '#features/sprite/visibility';

/**
 * The page behind `/u/<handle>`, and the form that writes it.
 *
 * The lists under it are not here: a profile's sprites and its likes are the
 * feed narrowed by an author or by a liker, and they are read through
 * `features/sprite/service.ts` so they paginate, sort and shape a row exactly
 * like the gallery does. This file owns the person; that one owns the drawings.
 */

/** The avatar sprite, under a second name — the row is joined beside its owner. */
const avatarSprite = alias(sprite, 'avatar_sprite');

/**
 * And `user` under a second name, for the one count that reads somebody else's
 * account: the likes tab holds other people's drawings, so « is the author
 * banned » is a different row from the profile the page is about.
 */
const likedSpriteAuthor = alias(user, 'liked_sprite_author');

const profileColumns = {
  id: user.id,
  name: user.name,
  handle: userProfile.handle,
  bio: userProfile.bio,
  avatarSpriteId: userProfile.avatarSpriteId,
  avatarSeed: userProfile.avatarSeed,
  avatarPixels: avatarSprite.pixels,
};

type ProfileRow = {
  id: string;
  name: string;
  handle: string;
  bio: string;
  avatarSpriteId: string | null;
  avatarSeed: number;
  avatarPixels: string | null;
};

/**
 * How many sprites this author has out in the world, and how many drawings they
 * have liked.
 *
 * Two correlated subqueries rather than two joins: a join would multiply the
 * profile row by each count's rows and need a `group by` over every column
 * above, which is a lot of SQL to say « two numbers ». Neither is denormalised
 * the way `sprite.like_count` is, and for the reason that one gives — nothing
 * *orders* by these, they are read one profile at a time, and both walk an index
 * (`sprite_author_id_idx`, `sprite_like_user_id_idx`).
 *
 * Both count what the tab under them shows, which is the only rule these two
 * numbers have to keep. For the likes that is « published only » whoever is
 * reading; for the sprites it depends on who is reading, because the first tab
 * does: an author's own drafts are in their gallery, dimmed, and a stranger
 * never sees them.
 */
function visibleSpriteCount(reader: Reader) {
  return sql<number>`(${db
    .select({ total: count() })
    .from(sprite)
    .where(
      and(
        eq(sprite.authorId, user.id),
        // `or` drops an `undefined` branch, so a visitor with no session reads
        // exactly « published only » rather than a condition with a hole in it
        // — the same shape `getSpriteBySlug` uses to open a draft to the one
        // person entitled to it.
        or(
          eq(sprite.status, SPRITE_PUBLISHED),
          reader.id ? eq(user.id, reader.id) : undefined,
        ),
        // Outside the `or`, as everywhere else: a draft is its author's and a
        // banned drawing is nobody's. Only the sprite's own ban is asked about
        // — the author's is settled before this runs, a banned profile having
        // answered `NOT_FOUND` two lines up.
        aliasReadable(sprite.bannedAt, reader),
      ),
    )})`.mapWith(Number);
}

function likedSpriteCount(reader: Reader) {
  return sql<number>`(${db
    .select({ total: count() })
    .from(spriteLike)
    // The join is what makes the count published-only, the way `listLikedSprites`
    // is: a like survives its sprite being taken back out of the feed, and a
    // number over a tab that will not show the row it counts is a number nobody
    // can check.
    .innerJoin(sprite, eq(spriteLike.spriteId, sprite.id))
    // And a second name for `user`, which is the one join this feature gains
    // that nothing else pays for: these sprites belong to *other* people, so
    // the outer `user` — the profile being read — is the wrong row to ask
    // whether the author is banned.
    //
    // Left, like every author join since `sprite.author_id` became nullable,
    // and here that is the difference between a number and a wrong number: this
    // counts what the tab shows, `listLikedSprites` shows inherited drawings,
    // and an inner join would leave the count below the rows under it.
    .leftJoin(likedSpriteAuthor, eq(sprite.authorId, likedSpriteAuthor.id))
    .where(
      and(
        eq(spriteLike.userId, user.id),
        eq(sprite.status, SPRITE_PUBLISHED),
        aliasReadable(sprite.bannedAt, reader),
        aliasReadable(likedSpriteAuthor.bannedAt, reader),
      ),
    )})`.mapWith(Number);
}

async function linksFor(userId: string): Promise<string[]> {
  const rows = await db
    .select({ url: userLink.url })
    .from(userLink)
    .where(eq(userLink.userId, userId))
    // The order is data — see the table's own comment. Ascending, which is the
    // order they were dropped into the form.
    .orderBy(asc(userLink.position));

  return rows.map((row) => row.url);
}

function toProfile(row: ProfileRow) {
  return {
    id: row.id,
    name: row.name,
    handle: row.handle,
    avatar: toProfileAvatar(row),
    /**
     * Which sprite the avatar *is*, when it is one. Null for the drawing the
     * seed makes.
     *
     * It travels beside the pixels because one screen needs the identity rather
     * than the image: a sprite's own page asks « am I the avatar », and answers
     * with « make it my avatar » or with the way to take it off.
     */
    avatarSpriteId: row.avatarSpriteId,
  };
}

/** Who drew this, as small as a byline needs them. */
export type ProfileSummary = ReturnType<typeof toProfile>;

export type ProfileDetail = ProfileSummary & {
  bio: string;
  links: string[];
  spriteCount: number;
  likeCount: number;
  /** Whether the reader is looking at themselves — what puts « Edit » on the page. */
  isMe: boolean;
  /** Whether this account has been closed. See `getProfileByHandle`. */
  banned: boolean;
};

/**
 * One profile by the address it is reached at.
 *
 * Public, like the gallery it hangs off: a handle is what someone puts in a bio
 * elsewhere, and the page behind it has to open for a reader who has never
 * signed in.
 */
export async function getProfileByHandle({
  handle,
  reader,
  t,
}: {
  handle: string;
  reader: Reader;
  t: TranslateFn;
}): Promise<ProfileDetail> {
  const [row] = await db
    .select({
      ...profileColumns,
      bannedAt: user.bannedAt,
      spriteCount: visibleSpriteCount(reader),
      likeCount: likedSpriteCount(reader),
    })
    .from(userProfile)
    .innerJoin(user, eq(userProfile.userId, user.id))
    .leftJoin(
      avatarSprite,
      and(
        eq(userProfile.avatarSpriteId, avatarSprite.id),
        aliasReadable(avatarSprite.bannedAt, reader),
      ),
    )
    // A closed account answers the same `NOT_FOUND` an address nobody claimed
    // does, and answers it to its owner too: what is hidden is hidden from
    // everyone but a moderator, or « banned » would need a third state to say
    // how it differs from « banned, except for you ».
    .where(and(eq(userProfile.handle, handle), readableUsers(reader)))
    .limit(1);

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.profile.notFound'),
    });
  }

  return {
    ...toProfile(row),
    bio: row.bio,
    links: await linksFor(row.id),
    spriteCount: row.spriteCount,
    likeCount: row.likeCount,
    isMe: row.id === reader.id,
    // Only ever true on a page a moderator is reading — the query above has
    // already refused it to everyone else. It is what puts the badge on the
    // header and turns the control from « ban » into « unban ».
    banned: row.bannedAt !== null,
  };
}

/**
 * The reader's own profile, or null when they are signed out.
 *
 * It exists for one thing: the header needs a `/u/<handle>` to point « mon
 * profil » at, and the handle is not in the session — see the note on
 * `user_profile` in `@repo/db` for why it deliberately is not.
 */
export async function getMyProfile({
  userId,
}: {
  userId: string;
}): Promise<ProfileSummary | null> {
  const [row] = await db
    .select(profileColumns)
    .from(userProfile)
    .innerJoin(user, eq(userProfile.userId, user.id))
    .leftJoin(
      avatarSprite,
      and(
        eq(userProfile.avatarSpriteId, avatarSprite.id),
        // The reader's own face, and the one place the rule is applied with no
        // reader to lift it: a moderator wearing a drawing they have banned
        // themselves should see what everyone else sees.
        isNull(avatarSprite.bannedAt),
      ),
    )
    .where(eq(userProfile.userId, userId))
    .limit(1);

  // Null rather than a 404: an account with no profile row is a bug on our side,
  // and the header answering it by hiding one menu entry is better than a page
  // that will not render. See `spriteColumns` in the sprite service for how the
  // hole opens.
  return row ? toProfile(row) : null;
}

/**
 * The whole form, written at once.
 *
 * In one transaction because it spans three tables — `user` for the display
 * name, `user_profile` for everything else, and `user_link` rewritten whole —
 * and half of that is a profile nobody asked for.
 *
 * The name goes back into Better Auth's own table. Writing it here rather than
 * through `auth.api.updateUser` keeps the whole form atomic, and the column is a
 * plain string with no auth semantics behind it. One consequence is worth
 * knowing: the session cookie is cached for five minutes, so the name in
 * `session.user` lags the name on the page for that long. Every user-visible
 * read of a name comes from a join rather than from the session, which is what
 * keeps the lag invisible.
 *
 * The handle is re-derived from the name on every save rather than sent by the
 * client — there is one field, and this is the write that keeps the address
 * under it. Which means a rename moves the address, and every link already
 * handed out to the old one stops working. That is the trade the single field
 * was chosen for; see the note at the top of `@repo/contract/profile`.
 */
export async function updateProfile({
  userId,
  input,
  t,
}: {
  userId: string;
  input: UpdateProfileInput;
  t: TranslateFn;
}): Promise<void> {
  const handle = handleFromName(input.name);

  // `profileNameInput` has already refused a name that folds to nothing, on both
  // sides of the wire. This is the type narrowing that follows from it, and a
  // second line of defence for a caller that somehow skipped the schema.
  if (!handle) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: t('error.profile.nameUnaddressable'),
    });
  }

  await db.transaction(async (tx) => {
    const [conflict] = await tx
      .select({ userId: userProfile.userId })
      .from(userProfile)
      .where(
        and(eq(userProfile.handle, handle), ne(userProfile.userId, userId)),
      )
      .limit(1);

    // A SELECT rather than a branch on `user_profile_handle_unique`, for the
    // reason `claimSlug` gives in the sprite service: catching the violation
    // would mean matching the driver's `UNIQUE constraint failed` string, and
    // the reader would be told about an index. The index stays as the backstop
    // for two writers racing, where it fails as an INTERNAL_SERVER_ERROR.
    //
    // The collision is on the folded name, so this fires on « Alice Chuckle »
    // when somebody already answers to « alice chuckle ». Which is the rule:
    // one address, one account.
    if (conflict) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: t('error.profile.nameTaken'),
      });
    }

    await tx.update(user).set({ name: input.name }).where(eq(user.id, userId));

    // No avatar among these: it is written by `setProfileAvatar` below, from
    // the page of the drawing being worn.
    await tx
      .update(userProfile)
      .set({ handle, bio: input.bio })
      .where(eq(userProfile.userId, userId));

    // Rewritten whole rather than diffed: `position` is half the primary key, so
    // a reorder is a rewrite anyway, and the form always submits the list it
    // holds. See the table's comment in `@repo/db`.
    await tx.delete(userLink).where(eq(userLink.userId, userId));

    if (input.links.length > 0) {
      await tx
        .insert(userLink)
        .values(
          input.links.map((url, position) => ({ userId, url, position })),
        );
    }
  });
}

/**
 * Wearing one of one's own drawings.
 *
 * Called from the sprite's own page rather than from a picker on the profile —
 * see `setAvatarInput` in `@repo/contract/profile` for why. One consequence
 * shapes this function: the caller names a sprite it is looking at, so this is
 * also the only place that has to ask whether the sprite is theirs.
 *
 * Published drawings only. An avatar is the one drawing a reader is shown of
 * someone before they have opened anything — on every byline, beside every
 * comment — and a face that leads to an address nobody but its owner can open
 * is a dead end offered to everyone. Wearing a drawing is publishing it by
 * another door, so it goes through the front one first.
 *
 * Two ways to say no, and they are not the same answer: a drawing that is not
 * the reader's gets the `NOT_FOUND` an id naming nothing gets, and a draft that
 * *is* theirs is told what it is missing — they own it, so nothing leaks.
 *
 * It only ever sets. There is no gesture that clears the column — a face is
 * changed by choosing another one, and the only thing that puts an account back
 * on its seed is deleting the drawing it wears, which the foreign key handles.
 *
 * No transaction: one row, one column.
 */
export async function setProfileAvatar({
  userId,
  spriteId,
  t,
}: {
  userId: string;
  spriteId: string;
  t: TranslateFn;
}): Promise<void> {
  const [owned] = await db
    .select({ status: sprite.status })
    .from(sprite)
    // Ownership and the ban, as every write against a sprite is scoped in
    // `features/sprite` — see `ownSprite` there for why the two travel
    // together. A drawing its author cannot see is not one they can put on
    // their own face.
    .where(
      and(
        eq(sprite.id, spriteId),
        eq(sprite.authorId, userId),
        isNull(sprite.bannedAt),
      ),
    )
    .limit(1);

  // One's own drawings only. Same `NOT_FOUND` as an id naming nothing, for the
  // reason `getSpriteBySlug` spells out: answering « it exists but is not
  // yours » is answering that it exists.
  if (!owned) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.sprite.notFound'),
    });
  }

  // The page hides the offer on a draft, so this is the second line rather than
  // the one the reader normally meets. It stays a real check: the status only
  // ever moves one way, but it moves — a draft published in another tab is the
  // same id answering differently a second later.
  if (owned.status !== SPRITE_PUBLISHED) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: t('error.profile.avatarNotPublished'),
    });
  }

  await db
    .update(userProfile)
    .set({ avatarSpriteId: spriteId })
    .where(eq(userProfile.userId, userId));
}

/** The account behind a handle, for the lists a profile page hangs off. */
export async function getProfileUserId({
  handle,
  reader,
  t,
}: {
  handle: string;
  reader: Reader;
  t: TranslateFn;
}): Promise<string> {
  const [row] = await db
    .select({ userId: userProfile.userId })
    .from(userProfile)
    // For the ban alone. Without it the header of a closed account 404s and its
    // two tabs go on listing — the lists resolve the handle through here, and a
    // handle that still resolves is a page that still answers.
    .innerJoin(user, eq(userProfile.userId, user.id))
    .where(and(eq(userProfile.handle, handle), readableUsers(reader)))
    .limit(1);

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.profile.notFound'),
    });
  }

  return row.userId;
}
