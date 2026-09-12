import { parseArgs } from 'node:util';
import { closeDb, db } from '@repo/db';
import { sprite } from '@repo/db/schema';
import { searchKey } from '@repo/contract/sprite';
import { logger } from '@repo/logger';
import { eq, sql } from 'drizzle-orm';

/**
 * Recomputes every sprite's search key from its title.
 *
 *   pnpm search-keys             # from a checkout
 *   pnpm search-keys --dry-run   # counts what would change, writes nothing
 *   node dist/search-keys.mjs    # in the image
 *
 * `@repo/api` writes the key with every title, so in the ordinary run of things
 * there is nothing here to do. This is for the rows that code did not write:
 * the ones migration `0015` backfilled in SQL, where `fold` — NFD, combining
 * marks stripped — has no spelling and the key could only be approximated. Run
 * it once after that migration; a second run finds nothing to change. It is
 * also what to run if `fold` itself ever changes, since every stored key would
 * then be in the old alphabet and every query in the new one.
 *
 * A fourth entry beside `moderator.ts`, for the reason that one gives: same
 * image, same bundle, where a checkout and `tsx` do not exist.
 */
const { values } = parseArgs({
  options: { 'dry-run': { type: 'boolean', default: false } },
});
const dryRun = values['dry-run'];

try {
  const counts = await db.transaction(async (tx) => {
    // Read inside the transaction, which holds the write lock from its first
    // statement — see `createSprite` in `@repo/api`. Outside it, a rename
    // landing between this read and the writes below would be handed the key
    // of the title it had just replaced.
    const rows = await tx
      .select({ id: sprite.id, title: sprite.title, key: sprite.searchKey })
      .from(sprite);

    const stale = rows.filter((row) => searchKey(row.title) !== row.key);

    if (!dryRun) {
      for (const row of stale) {
        await tx
          .update(sprite)
          .set({
            searchKey: searchKey(row.title),
            // Named so that `$onUpdate` stays out of it: recomputing an index is
            // not the author editing their sprite, and « edited just now » on
            // every row would say it was.
            updatedAt: sql`${sprite.updatedAt}`,
          })
          .where(eq(sprite.id, row.id));
      }
    }

    return { total: rows.length, stale: stale.length };
  });

  logger.info(
    { ...counts, dryRun },
    dryRun ? 'search keys that would be recomputed' : 'search keys recomputed',
  );
} catch (error) {
  logger.fatal({ err: error }, 'could not recompute the search keys');
  process.exitCode = 1;
} finally {
  // The app's own connection is opened by importing @repo/db, and holds the
  // event loop open even when nothing here used it.
  await closeDb();
}
