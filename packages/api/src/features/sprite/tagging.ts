import { db } from '@repo/db';
import { sprite, titleTag } from '@repo/db/schema';
import { env } from '@repo/env/server';
import { SPRITE_PUBLISHED, searchKey } from '@repo/contract/sprite';
import { and, eq, isNull, min, ne, or } from 'drizzle-orm';

import { startPasses } from '#lib/passes';
import { TAGS_VERSION, tagTitles } from '#lib/title-tagger';

/** Enough to share one prompt, few enough that an answer stays short. */
const BATCH_SIZE = 25;

/**
 * Finds other words for every published title that has none yet, or has some from
 * an older version of the question. Answers how many titles that was.
 */
export async function tagPendingTitles(signal?: AbortSignal) {
  let total = 0;

  while (!signal?.aborted) {
    const batch = await db
      // Any of the titles behind a key will do: they differ by a capital.
      .select({ key: sprite.searchKey, title: min(sprite.title) })
      .from(sprite)
      .leftJoin(titleTag, eq(titleTag.titleKey, sprite.searchKey))
      .where(
        and(
          eq(sprite.status, SPRITE_PUBLISHED),
          isNull(sprite.bannedAt),
          // A title of emoji folds away to nothing, and they would all share it.
          ne(sprite.searchKey, ''),
          or(isNull(titleTag.titleKey), ne(titleTag.version, TAGS_VERSION)),
        ),
      )
      .groupBy(sprite.searchKey)
      .limit(BATCH_SIZE);

    if (batch.length === 0) break;

    await tag(batch.map(({ key, title }) => ({ key, title: title ?? key })));
    total += batch.length;
  }

  return total;
}

/**
 * Asks about a batch and stores what came back. One title can spoil the answer
 * for all of them, so a batch that fails is halved until that title is alone —
 * and left without tags, or it would head the queue for ever.
 */
async function tag(batch: { key: string; title: string }[]): Promise<void> {
  const answers = await tagTitles(batch.map(({ title }) => title));

  if (!answers && batch.length > 1) {
    const middle = Math.ceil(batch.length / 2);
    await tag(batch.slice(0, middle));
    await tag(batch.slice(middle));
    return;
  }

  await db.transaction(async (tx) => {
    for (const [index, { key }] of batch.entries()) {
      const keys = new Set((answers?.[index] ?? []).map(searchKey));
      // What the title says already, the search finds already.
      keys.delete(key);
      keys.delete('');

      const values = { tags: [...keys].join(' '), version: TAGS_VERSION };
      await tx
        .insert(titleTag)
        .values({ titleKey: key, ...values })
        .onConflictDoUpdate({ target: titleTag.titleKey, set: values });
    }
  });
}

/** Tags new titles while the server is up. Returns what stops it. */
export function startTitleTagging(): () => void {
  if (!env.ANTHROPIC_API_KEY) return () => undefined;

  return startPasses('titles tagged', tagPendingTitles);
}
