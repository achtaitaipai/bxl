/**
 * Fills a fresh database with demo accounts and enough sprites for the home feed
 * to actually scroll.
 *
 * It lives in its own package rather than in @repo/db because the accounts have
 * to go through Better Auth — @repo/db cannot import @repo/auth without a cycle.
 *
 *   pnpm db:seed
 */
import { auth } from '@repo/auth';
import { closeDb, db } from '@repo/db';
import {
  notification,
  sprite,
  spriteLike,
  user,
  userLink,
  userProfile,
} from '@repo/db/schema';
import { env } from '@repo/env/server';
import {
  NOTIFICATION_FORK,
  NOTIFICATION_LIKE,
} from '@repo/contract/notification';
import { SPRITE_LICENSE } from '@repo/contract/sprite';
import { SPRITES } from '#data/sprites';
import { DEMO_PASSWORD, DEMO_USERS } from '#data/users';
import { eq } from 'drizzle-orm';

/** Signs the account up through Better Auth the first time, and returns its id. */
async function ensureUser({ name, email }: { name: string; email: string }) {
  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);

  if (existing) {
    console.log(`  user ${email} already exists`);
    return existing.id;
  }

  const result = await auth.api.signUpEmail({
    body: { name, email, password: DEMO_PASSWORD },
  });

  console.log(`  created ${email}`);
  return result.user.id;
}

/**
 * The id of the sprite a seed entry says it was drawn out of — `null` for the
 * ones drawn from an empty artboard, which is most of them.
 *
 * Two things are refused rather than left to the database. A slug naming
 * nothing would arrive as a foreign key violation halfway through the insert,
 * which says nothing about the typo that caused it; and a parent listed *after*
 * its fork would too — the rows go in as one statement, in array order, and
 * SQLite checks an immediate foreign key as each row lands.
 */
function parentIdOf(index: number, idBySlug: Map<string, string>) {
  const parentSlug = SPRITES[index]?.forkedFrom;
  if (!parentSlug) return null;

  const parentId = idBySlug.get(parentSlug);
  if (!parentId) {
    throw new Error(
      `Seed sprite "${SPRITES[index]?.slug}" forks "${parentSlug}", which is not in the list.`,
    );
  }

  const parentIndex = SPRITES.findIndex((entry) => entry.slug === parentSlug);
  if (parentIndex > index) {
    throw new Error(
      `Seed sprite "${SPRITES[index]?.slug}" forks "${parentSlug}", which is listed after it.`,
    );
  }

  return parentId;
}

/**
 * Fills in the half of a profile the sign-up hook cannot know: what the account
 * says about itself, where it points, and which of its own drawings it wears.
 *
 * After the sprites, because the avatar is a foreign key into them. The handle
 * and the seed are already there — `@repo/auth` mints both — so this is an
 * update rather than an insert, and it would fail loudly on an account that
 * somehow has no profile row.
 *
 * The avatar is the account's first drawing. Deterministic on purpose: the demo
 * database is what screenshots and the e2e suite are read against, and « the
 * first sprite of each demo user » is a sentence a test can hold.
 */
async function dressProfiles(
  authorIds: string[],
  rows: { id: string; authorId: string }[],
): Promise<void> {
  for (const [seat, userId] of authorIds.entries()) {
    const demoUser = DEMO_USERS[seat];
    if (!demoUser) continue;

    const firstSprite = rows.find((row) => row.authorId === userId);

    await db
      .update(userProfile)
      .set({ bio: demoUser.bio, avatarSpriteId: firstSprite?.id ?? null })
      .where(eq(userProfile.userId, userId));

    if (demoUser.links.length > 0) {
      await db
        .insert(userLink)
        .values(
          demoUser.links.map((url, position) => ({ userId, url, position })),
        );
    }
  }

  console.log(`Dressed ${authorIds.length} profiles.`);
}

/**
 * The lines a demo account opens its panel on.
 *
 * Built from the rows above rather than raised by the services that normally
 * raise them: the seed writes its likes and its lineage straight through
 * drizzle, so nothing here has passed the code that would have announced it.
 * What this reproduces is that code's rules, and only those — nobody is told
 * about their own drawing, a fork announces the drawing it became.
 *
 * The three states are all represented on purpose. The oldest third is read,
 * the next third opened but not read, and the newest is neither — so the bell
 * carries a number the moment a demo account signs in, and the panel behind it
 * shows what each state looks like rather than one uniform wall.
 */
function notify(
  rows: { id: string; authorId: string; forkedFromId: string | null }[],
  likersFor: (index: number) => string[],
) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const events: (typeof notification.$inferInsert)[] = [];

  for (const [index, row] of rows.entries()) {
    for (const userId of likersFor(index)) {
      // Nobody is told about their own drawing, which is the one rule
      // `notifyLike` enforces that this loop has to enforce again.
      if (userId === row.authorId) continue;

      events.push({
        recipientId: row.authorId,
        actorId: userId,
        type: NOTIFICATION_LIKE,
        spriteId: row.id,
      });
    }

    const parent = row.forkedFromId ? byId.get(row.forkedFromId) : undefined;
    if (!parent || parent.authorId === row.authorId) continue;

    events.push({
      recipientId: parent.authorId,
      actorId: row.authorId,
      type: NOTIFICATION_FORK,
      // The drawing that was forked, and the one it became — the second is
      // where the line leads.
      spriteId: parent.id,
      forkId: row.id,
    });
  }

  const third = Math.floor(events.length / 3);
  const now = Date.now();
  const ONE_HOUR = 60 * 60 * 1000;

  return events.map((event, index) => {
    // Oldest first, so the newest lines are the unopened ones — which is what a
    // panel looks like after a while away.
    const createdAt = new Date(now - (events.length - index) * ONE_HOUR);

    return {
      ...event,
      createdAt,
      openedAt: index < third * 2 ? createdAt : null,
      readAt: index < third ? createdAt : null,
    };
  });
}

async function seed() {
  console.log('Seeding demo accounts…');
  const authorIds: string[] = [];
  for (const demoUser of DEMO_USERS) {
    authorIds.push(await ensureUser(demoUser));
  }

  const [alreadyThere] = await db
    .select({ id: sprite.id })
    .from(sprite)
    .limit(1);
  if (alreadyThere) {
    console.log('Sprites already present — nothing to insert.');
    return;
  }

  // The column is unique, so a copy-pasted slug would surface halfway through
  // the insert as a constraint violation rather than as the typo it is.
  const slugs = new Set(SPRITES.map((entry) => entry.slug));
  if (slugs.size !== SPRITES.length) {
    throw new Error('Two seed sprites share a slug.');
  }

  // Spread over the past few days so the feed has a believable order; the array
  // order is preserved because the newest timestamp goes to index 0.
  const now = Date.now();
  const ONE_HOUR = 60 * 60 * 1000;

  // Which demo accounts like the sprite at a given index. A deterministic spread,
  // because the feed is ranked by the like count and a wall of zeros would make
  // it look broken. Each account has its own stride, so the counts vary.
  const likersFor = (index: number) =>
    authorIds.filter((_, seat) => (index + seat) % (seat + 2) === 0);

  // Minted here rather than read back from a RETURNING clause, whose order
  // SQLite does not promise to follow: the likes below have to be matched to
  // the sprite they were computed for, and an id chosen up front is the only way
  // to say which that is.
  const drawn = SPRITES.map((entry, index) => {
    const authorId = authorIds[index % authorIds.length];
    if (!authorId) {
      throw new Error('No demo user to attribute the sprites to.');
    }

    const createdAt = new Date(now - index * ONE_HOUR);

    return {
      // Field by field rather than spread: `forkedFrom` is not one of these —
      // it names a slug, and what the column takes is the id of the row that
      // slug belongs to, resolved below once every row has one.
      title: entry.title,
      slug: entry.slug,
      pixels: entry.pixels,
      category: entry.category,
      id: crypto.randomUUID(),
      authorId,
      createdAt,
      updatedAt: createdAt,
      // These rows go in through drizzle rather than through `createSprite`,
      // so the stamp that procedure applies has to be applied here too — a
      // seeded gallery is a published one, and a published sprite carries the
      // terms it went out under.
      license: SPRITE_LICENSE,
      // The counter is a cache of `sprite_like`; both come from the spread
      // above, so they agree without a recount pass.
      likeCount: likersFor(index).length,
    };
  });

  // The lineage, in a second pass: a fork names its parent by slug, and the ids
  // are minted above.
  const idBySlug = new Map(drawn.map((row) => [row.slug, row.id]));
  const rows = drawn.map((row, index) => ({
    ...row,
    forkedFromId: parentIdOf(index, idBySlug),
  }));

  await db.insert(sprite).values(rows);

  const likes = rows.flatMap((row, index) =>
    likersFor(index).map((userId) => ({ spriteId: row.id, userId })),
  );

  await db.insert(spriteLike).values(likes);

  const notifications = notify(rows, likersFor);
  if (notifications.length > 0) {
    await db.insert(notification).values(notifications);
  }

  await dressProfiles(authorIds, rows);

  console.log(
    `Inserted ${SPRITES.length} sprites, ${likes.length} likes and ` +
      `${notifications.length} notifications.`,
  );
  console.log(`Sign in with demo@example.com / ${DEMO_PASSWORD}`);
}

// Nothing else stands between `pnpm db:seed` and whatever DATABASE_URL happens
// to point at, and what it would insert is not merely noise: DEMO_PASSWORD is
// written down in this repository, so every account this creates is a published
// login. Cheap to check, and the one mistake it catches is unrecoverable.
if (env.NODE_ENV === 'production') {
  throw new Error(
    'NODE_ENV is production. The demo accounts share a password this ' +
      'repository publishes — refusing to seed.',
  );
}

try {
  await seed();
} finally {
  await closeDb();
}
