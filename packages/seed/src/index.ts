/**
 * Fills a fresh database with demo accounts and enough jokes for the home feed
 * to actually scroll.
 *
 * It lives in its own package rather than in @repo/db because the accounts have
 * to go through Better Auth — @repo/db cannot import @repo/auth without a cycle.
 *
 *   pnpm db:seed
 */
import { auth } from '@repo/auth';
import { closeDb, db } from '@repo/db';
import { joke, jokeLike, user } from '@repo/db/schema';
import { env } from '@repo/env/server';
import { JOKES } from '#data/jokes';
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

async function seed() {
  console.log('Seeding demo accounts…');
  const authorIds: string[] = [];
  for (const demoUser of DEMO_USERS) {
    authorIds.push(await ensureUser(demoUser));
  }

  const [alreadyThere] = await db.select({ id: joke.id }).from(joke).limit(1);
  if (alreadyThere) {
    console.log('Jokes already present — nothing to insert.');
    return;
  }

  // Spread over the past few days so the feed has a believable order; the array
  // order is preserved because the newest timestamp goes to index 0.
  const now = Date.now();
  const ONE_HOUR = 60 * 60 * 1000;

  // Which demo accounts like the joke at a given index. A deterministic spread,
  // because the feed is ranked by the like count and a wall of zeros would make
  // it look broken. Each account has its own stride, so the counts vary.
  const likersFor = (index: number) =>
    authorIds.filter((_, seat) => (index + seat) % (seat + 2) === 0);

  // Minted here rather than read back from a RETURNING clause, whose order
  // SQLite does not promise to follow: the likes below have to be matched to
  // the joke they were computed for, and an id chosen up front is the only way
  // to say which that is.
  const rows = JOKES.map((entry, index) => {
    const authorId = authorIds[index % authorIds.length];
    if (!authorId) {
      throw new Error('No demo user to attribute the jokes to.');
    }

    const createdAt = new Date(now - index * ONE_HOUR);
    return {
      ...entry,
      id: crypto.randomUUID(),
      authorId,
      createdAt,
      updatedAt: createdAt,
      // The counter is a cache of `joke_like`; both come from the spread
      // above, so they agree without a recount pass.
      likeCount: likersFor(index).length,
    };
  });

  await db.insert(joke).values(rows);

  const likes = rows.flatMap((row, index) =>
    likersFor(index).map((userId) => ({ jokeId: row.id, userId })),
  );

  await db.insert(jokeLike).values(likes);

  console.log(`Inserted ${JOKES.length} jokes and ${likes.length} likes.`);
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
