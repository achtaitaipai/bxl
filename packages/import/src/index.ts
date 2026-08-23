/**
 * Carries the sprites of the previous version into this database.
 *
 *   pnpm db:import ~/Downloads/database.sqlite
 *   pnpm db:import ~/Downloads/database.sqlite --dry-run
 *
 * **The drawings arrive with no author.** The old gallery was drawn under a
 * single shared account, so carrying that account over would have been inventing
 * an author rather than recording one: `sprite.author_id` is nullable for these
 * rows and nothing else — see the column's own note in `@repo/db`, and
 * `toSpriteItem` in `@repo/api` for what a byline with nobody behind it renders
 * as. Everything that follows from that is already decided upstream: an
 * inherited drawing is readable, forkable and likeable like any other, and the
 * notifications those gestures normally raise are simply not raised.
 *
 * A one-off, run by somebody at a terminal with the old file in front of them —
 * which is why it takes a path rather than reading one out of the environment,
 * and why it is a `pnpm --filter` script rather than a turbo task: there is no
 * graph to place it in, and nothing depends on it having run.
 *
 * Unlike `@repo/seed` it does **not** refuse to run under `NODE_ENV=production`.
 * The seed's guard is about what it inserts — accounts nobody owns into a feed
 * real readers are scrolling — and this inserts the opposite: the drawings those
 * readers came for. Production is where it is meant to run, once.
 */
import { parseArgs } from 'node:util';
import { closeDb, db } from '@repo/db';
import { sprite } from '@repo/db/schema';
import {
  SPRITE_LICENSE,
  SPRITE_PUBLISHED,
  spritePixels,
} from '@repo/contract/sprite';
import { logger } from '@repo/logger';
import { eq } from 'drizzle-orm';
import { openLegacyDatabase, readLegacySprites } from '#legacy';
import {
  assertCategoriesKnown,
  categoryFor,
  claimSlug,
  normalizeTitle,
} from '#mapping';

/**
 * How many rows go in per INSERT.
 *
 * SQLite binds one parameter per column per row and caps them at 32766, which
 * thirteen columns would only reach past two thousand rows — so this is not
 * about the limit. It is about the error: a single statement that fails reports
 * one violated constraint and says nothing about which of six hundred rows
 * carried it, and a hundred at a time narrows that to something a person can
 * read.
 */
const CHUNK_SIZE = 100;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { 'dry-run': { type: 'boolean', default: false } },
});

const [path] = positionals;
const dryRun = values['dry-run'];

try {
  if (!path) {
    throw new Error(
      'Usage: pnpm db:import <path-to-old-database.sqlite> [--dry-run]',
    );
  }

  assertCategoriesKnown();

  const legacyClient = openLegacyDatabase(path);
  const legacy = await readLegacySprites(legacyClient).finally(() => {
    legacyClient.close();
  });

  logger.info({ path, found: legacy.length }, 'read the old gallery');

  /**
   * Every address this table already hands out, drafts included.
   *
   * `sprite_slug_unique` is global rather than scoped to published rows — a slug
   * is an identity, and a draft holds one from the moment it exists — so the
   * scan has to be too, or an import would claim an address one of somebody's
   * drafts is already reachable at.
   */
  const takenSlugs = new Set(
    (await db.select({ slug: sprite.slug }).from(sprite)).map(
      (row) => row.slug,
    ),
  );

  /**
   * Every drawing already published here, which is what `sprite_pixels_unique`
   * holds — and, scoped the same way it is, only the published ones: two drafts
   * may hold one drawing, and the index raises the collision at the moment one
   * of them goes out.
   *
   * Read for the sake of a second run rather than a first: nothing in this
   * repository shares a drawing with the old gallery, but running the import
   * twice would otherwise fail on row one instead of reporting six hundred
   * drawings already carried.
   */
  const takenPixels = new Set(
    (
      await db
        .select({ pixels: sprite.pixels })
        .from(sprite)
        .where(eq(sprite.status, SPRITE_PUBLISHED))
    ).map((row) => row.pixels),
  );

  const skipped = {
    unvalidated: 0,
    unknownCategory: 0,
    malformedPixels: 0,
    alreadyHere: 0,
  };

  const rows: (typeof sprite.$inferInsert)[] = [];

  for (const entry of legacy) {
    // A drawing the old gallery never let out has nowhere to land here. It
    // cannot come in as a draft: a draft is published by its author, and these
    // rows have none — so it would be a row nobody can ever see and nobody can
    // ever act on. Skipped and counted, which leaves the decision with whoever
    // reads the log rather than with this loop.
    if (!entry.validated) {
      skipped.unvalidated += 1;
      continue;
    }

    const category = categoryFor(entry.category);
    if (!category) {
      skipped.unknownCategory += 1;
      logger.warn(
        { id: entry.id, category: entry.category },
        'no category here answers to that name',
      );
      continue;
    }

    // The one thing the two versions were supposed to agree on, checked rather
    // than assumed — and checked with the very schema the form validates
    // against, so « what the old file holds » and « what this app calls a
    // drawing » cannot drift apart quietly.
    const pixels = spritePixels.safeParse(entry.pixels);
    if (!pixels.success) {
      skipped.malformedPixels += 1;
      logger.warn(
        { id: entry.id, length: entry.pixels.length },
        'that is not a drawing this version can hold',
      );
      continue;
    }

    // Against the set rather than against the table, so that a drawing the old
    // gallery holds twice collides with itself too — `sprite_pixels_unique`
    // would raise it either way, but halfway through the transaction and
    // without naming the row.
    if (takenPixels.has(pixels.data)) {
      skipped.alreadyHere += 1;
      continue;
    }
    takenPixels.add(pixels.data);

    const title = normalizeTitle(entry.title);

    rows.push({
      title,
      slug: claimSlug(takenSlugs, title),
      pixels: pixels.data,
      category,
      // Published, which is the only state these can be in — see the
      // `validated` skip above.
      status: SPRITE_PUBLISHED,
      // Stamped like any other published sprite. Not a claim about what the old
      // gallery's terms were: it is the licence *this* gallery publishes under,
      // and carrying the drawings in is publishing them here.
      license: SPRITE_LICENSE,
      // The whole point of the exercise.
      authorId: null,
      // The old version had no forks, so there is no lineage to carry.
      forkedFromId: null,
      // The dates the drawings were actually made on, not the date of the
      // import: « recent » is the feed's default order and this is the column it
      // walks, so six hundred rows stamped today would bury everything drawn
      // here since. They arrive where they belong in the scroll.
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    });
  }

  logger.info(
    { toWrite: rows.length, ...skipped },
    dryRun ? 'what a real run would write' : 'ready to write',
  );

  if (dryRun) {
    logger.info('--dry-run: nothing was written');
  } else if (rows.length > 0) {
    // One transaction for all of it: an import that stops halfway leaves a
    // gallery holding a third of a gallery, and the only way to tell which
    // third would be to diff it against the old file by hand.
    await db.transaction(async (tx) => {
      for (let at = 0; at < rows.length; at += CHUNK_SIZE) {
        await tx.insert(sprite).values(rows.slice(at, at + CHUNK_SIZE));
      }
    });

    logger.info({ written: rows.length }, 'the old gallery is in');
  } else {
    logger.info('nothing left to carry over');
  }
} catch (error) {
  logger.fatal({ err: error }, 'the import did not happen');
  process.exitCode = 1;
} finally {
  // Opened by importing @repo/db, and it holds the event loop open even on the
  // path where nothing here used it.
  await closeDb();
}
