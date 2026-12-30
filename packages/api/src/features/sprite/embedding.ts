import { db } from '@repo/db';
import { sprite, spriteEmbedding } from '@repo/db/schema';
import { env } from '@repo/env/server';
import { logger } from '@repo/logger';
import { SPRITE_PUBLISHED } from '@repo/contract/sprite';
import { and, desc, eq, gte, inArray, isNull, ne, or } from 'drizzle-orm';

import { readSprites, searchModel, toFloats } from '#lib/search-client';

/** What one trip to the service carries. Each one loads the image model again. */
const BATCH_SIZE = 32;

/** A drawing is found by its title at once, and by its looks within the hour. */
const PASS_INTERVAL_MS = 60 * 60_000;
/** After a failure, most often the service still starting beside this process. */
const RETRY_INTERVAL_MS = 5 * 60_000;

/**
 * Reads every published sprite the search does not know yet, or knows under
 * another title or through another model — a batch at a time, newest first.
 *
 * On a fresh deployment that is the whole gallery, and there is no separate
 * import for it: the first pass finds every sprite waiting and works through
 * them.
 */
export async function embedPendingSprites(signal?: AbortSignal) {
  const model = await searchModel();
  let total = 0;

  while (!signal?.aborted) {
    const batch = await db
      .select({ id: sprite.id, title: sprite.title, pixels: sprite.pixels })
      .from(sprite)
      .leftJoin(spriteEmbedding, eq(spriteEmbedding.spriteId, sprite.id))
      .where(
        and(
          eq(sprite.status, SPRITE_PUBLISHED),
          or(
            isNull(spriteEmbedding.spriteId),
            ne(spriteEmbedding.title, sprite.title),
            ne(spriteEmbedding.model, model),
          ),
        ),
      )
      .orderBy(desc(sprite.createdAt), desc(sprite.id))
      .limit(BATCH_SIZE);

    if (batch.length === 0) break;

    const answer = await readSprites(
      batch.map(({ pixels, title }) => ({ pixels, title })),
    );
    if (answer.model !== model) {
      // Replaced under this pass. The next one starts from the new model, where
      // going on would write rows this loop would select again for ever.
      throw new Error('The search service changed model during a pass.');
    }

    await db.transaction(async (tx) => {
      // The batch took a while to read, and a sprite may have been deleted
      // meanwhile: its vector has nothing left to hang from.
      const alive = await tx
        .select({ id: sprite.id })
        .from(sprite)
        .where(
          inArray(
            sprite.id,
            batch.map(({ id }) => id),
          ),
        );
      const ids = new Set(alive.map(({ id }) => id));
      const embeddedAt = new Date();

      for (const [index, { id, title }] of batch.entries()) {
        const read = answer.vectors[index];
        if (!read || !ids.has(id)) continue;

        // The title it was read under, not the one it may have by now: a rename
        // in between leaves the row stale, and so back in the queue.
        const values = {
          vector: read.drawing.vector,
          bias: read.drawing.bias,
          titleVector: read.title.vector,
          titleBias: read.title.bias,
          title,
          model,
          embeddedAt,
        };
        await tx
          .insert(spriteEmbedding)
          .values({ spriteId: id, ...values })
          .onConflictDoUpdate({
            target: spriteEmbedding.spriteId,
            set: values,
          });
      }
    });

    total += batch.length;
  }

  return total;
}

/**
 * Runs the passes for as long as the server is up, one at a time. Returns what
 * stops them.
 */
export function startSpriteEmbedding(): () => void {
  if (!env.SEARCH_SERVICE_URL) return () => undefined;

  const stopped = new AbortController();
  let timer: NodeJS.Timeout | undefined;

  const pass = async () => {
    let next = PASS_INTERVAL_MS;
    try {
      const total = await embedPendingSprites(stopped.signal);
      if (total > 0) logger.info({ total }, 'sprites read for the search');
    } catch (error) {
      // Nothing is lost: what was not written is still waiting.
      logger.warn({ err: error }, 'could not read sprites for the search');
      next = RETRY_INTERVAL_MS;
    }

    if (stopped.signal.aborted) return;
    timer = setTimeout(() => void pass(), next);
    timer.unref();
  };

  void pass();

  return () => {
    stopped.abort();
    clearTimeout(timer);
  };
}

/**
 * What a title weighs beside its drawing, tried on the real gallery. Lower, and
 * what the model fails to recognise in 64 squares is not made up for: « japan »
 * loses its samurai. At par, a title naming any country is closer to « france »
 * than the right three colours are, and the Swiss flag comes first.
 */
const TITLE_WEIGHT = 0.75;

type StoredVector = { vector: Float32Array; bias: number; model: string };

const vectors = new Map<string, StoredVector>();
let newest = new Date(0);

/**
 * Every sprite as one vector, its drawing and its title added up: a query scored
 * against the sum scores the same as against each of them, for half the work.
 *
 * Kept in memory because a search compares its query to all of them, and three
 * kilobytes a drawing is little next to reading them all from the disk at every
 * letter typed. Each call picks up what was written since the last one. A deleted
 * sprite leaves its vector behind until the next restart, and nothing reads it:
 * the search starts from the sprites, not from here.
 */
export async function loadVectors(): Promise<
  ReadonlyMap<string, StoredVector>
> {
  const fresh = await db
    .select()
    .from(spriteEmbedding)
    // Not strictly after: a batch shares one instant, and could be read by half.
    .where(gte(spriteEmbedding.embeddedAt, newest));

  for (const row of fresh) {
    const { spriteId, model, embeddedAt, titleVector, titleBias } = row;
    // From before the two were apart. Its turn to be read again will come.
    if (!titleVector || titleBias === null) continue;

    const title = toFloats(titleVector);
    vectors.set(spriteId, {
      vector: toFloats(row.vector).map(
        (value, index) => value + (title[index] ?? 0) * TITLE_WEIGHT,
      ),
      bias: row.bias + titleBias * TITLE_WEIGHT,
      model,
    });
    if (embeddedAt > newest) newest = embeddedAt;
  }

  return vectors;
}
