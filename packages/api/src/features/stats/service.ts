import { db } from '@repo/db';
import {
  dailyReferrer,
  dailyVisit,
  sprite,
  spriteLike,
  user,
} from '@repo/db/schema';
import {
  SPRITE_CATEGORIES,
  SPRITE_PUBLISHED,
  type SpriteCategory,
} from '@repo/contract/sprite';
import {
  statsDay,
  type RecordReferralInput,
  type RecordVisitInput,
  type StatsRangeInput,
} from '@repo/contract/stats';
import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  isNull,
  or,
  sql,
  type Column,
} from 'drizzle-orm';

import { readableSprites } from '#features/sprite/visibility';

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long the « most liked » list is. */
const TOP_SPRITES_LIMIT = 10;

/** How many sites the referrers card names before it sums up the rest. */
const TOP_REFERRERS_LIMIT = 15;

/** One day of the site, as the stats page draws it. */
export type DailyStats = {
  day: string;
  visits: number;
  /** Of `visits`, the browsers that had been counted on an earlier day. */
  returningVisits: number;
  accounts: number;
  sprites: number;
  /** The people behind `sprites`, each counted once however much they drew. */
  authors: number;
  likes: number;
};

/** The range as the stats page draws it: a bar per day, and a total per card. */
export type RangeStats = {
  entries: DailyStats[];
  /**
   * The people who published over the whole range, each counted once. The one
   * total the days cannot add up to: somebody who published on two of them is
   * in both.
   */
  authors: number;
};

export type StatsTotals = {
  accounts: number;
  sprites: number;
  likes: number;
};

export type CategoryStats = {
  category: SpriteCategory;
  sprites: number;
};

export type TopSprite = {
  id: string;
  slug: string;
  title: string;
  pixels: string;
  /** The likes it got within the range — not its all-time count. */
  likes: number;
};

export type ReferrerStats = {
  /** The sites that sent the most arrivals over the range, busiest first. */
  hosts: { host: string; arrivals: number }[];
  /** The arrivals every site past the list sent, together. */
  others: number;
  total: number;
};

/**
 * An account somebody opened, which a guest is not. `is_anonymous` is nullable
 * in the table Better Auth generates, and a null is an account that never went
 * through the anonymous plugin at all.
 */
const isAccount = or(isNull(user.isAnonymous), eq(user.isAnonymous, false));

/**
 * A sprite that reached the gallery. A banned one still counts — it was
 * published — and a draft does not.
 */
const isPublished = eq(sprite.status, SPRITE_PUBLISHED);

/**
 * Counts one more browser for today, and one more returning one if it says so.
 *
 * An upsert, so the first visitor of the day opens the row and every other one
 * adds to it — in one statement, which is what keeps two visitors arriving
 * together from both reading 4 and both writing 5.
 */
export async function recordVisit({
  returning,
}: RecordVisitInput): Promise<void> {
  const back = returning ? 1 : 0;

  await db
    .insert(dailyVisit)
    .values({ day: statsDay(), count: 1, returningCount: back })
    .onConflictDoUpdate({
      target: dailyVisit.day,
      set: {
        count: sql`${dailyVisit.count} + 1`,
        returningCount: sql`${dailyVisit.returningCount} + ${back}`,
      },
    });
}

/**
 * Counts one more arrival from `host` today — an upsert, for the reason
 * `recordVisit` gives.
 */
export async function recordReferral({
  host,
}: RecordReferralInput): Promise<void> {
  await db
    .insert(dailyReferrer)
    .values({ day: statsDay(), host, count: 1 })
    .onConflictDoUpdate({
      target: [dailyReferrer.day, dailyReferrer.host],
      set: { count: sql`${dailyReferrer.count} + 1` },
    });
}

/** Midnight UTC `days - 1` days ago: where a range that ends today begins. */
function rangeStart(days: number): Date {
  const now = new Date();
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );

  return new Date(today - (days - 1) * DAY_MS);
}

/**
 * The UTC day an epoch-millisecond column falls on, spelled the way `statsDay`
 * spells it — so a row and a slot of the range meet on the same string.
 */
const dayOf = (column: Column) =>
  sql<string>`date(${column} / 1000, 'unixepoch')`;

/**
 * The last `days` days, today included, oldest first, each with what happened
 * on it — and a zero for a day nothing did, so the chart has a bar per day
 * rather than a gap the reader has to notice. Beside them, the range's authors
 * counted as a whole, which the days do not add up to.
 *
 * Read off the rows that exist now, which is the one thing to know before
 * trusting a number here: a deleted sprite, an unlike or a closed account takes
 * its day's count down with it. A sprite counts on the day it was *published*,
 * because publishing a draft stamps `created_at` again.
 *
 * No index serves these scans, and none is added for them: this is read by a
 * moderator now and then, not by every visitor.
 */
export async function dailyStats({
  days,
}: StatsRangeInput): Promise<RangeStats> {
  const since = rangeStart(days);
  const range = Array.from({ length: days }, (_, i) =>
    statsDay(new Date(since.getTime() + i * DAY_MS)),
  );

  const spriteDay = dayOf(sprite.createdAt);
  const likeDay = dayOf(spriteLike.createdAt);
  const accountDay = dayOf(user.createdAt);

  const [sprites, likes, accounts, visits, [authors]] = await Promise.all([
    db
      .select({
        day: spriteDay,
        count: count(),
        // A sprite with no author behind it adds a drawing and nobody — which
        // is what `count(distinct)` does with a null.
        authors: countDistinct(sprite.authorId),
      })
      .from(sprite)
      .where(and(isPublished, gte(sprite.createdAt, since)))
      .groupBy(spriteDay),
    db
      .select({ day: likeDay, count: count() })
      .from(spriteLike)
      .where(gte(spriteLike.createdAt, since))
      .groupBy(likeDay),
    db
      .select({ day: accountDay, count: count() })
      .from(user)
      .where(and(isAccount, gte(user.createdAt, since)))
      .groupBy(accountDay),
    db
      .select({
        day: dailyVisit.day,
        count: dailyVisit.count,
        returningCount: dailyVisit.returningCount,
      })
      .from(dailyVisit)
      .where(gte(dailyVisit.day, statsDay(since))),
    db
      .select({ count: countDistinct(sprite.authorId) })
      .from(sprite)
      .where(and(isPublished, gte(sprite.createdAt, since))),
  ]);

  const spritesOn = new Map(sprites.map((row) => [row.day, row]));
  const likesOn = new Map(likes.map((row) => [row.day, row.count]));
  const accountsOn = new Map(accounts.map((row) => [row.day, row.count]));
  const visitsOn = new Map(visits.map((row) => [row.day, row]));

  return {
    entries: range.map((day) => ({
      day,
      visits: visitsOn.get(day)?.count ?? 0,
      returningVisits: visitsOn.get(day)?.returningCount ?? 0,
      accounts: accountsOn.get(day) ?? 0,
      sprites: spritesOn.get(day)?.count ?? 0,
      authors: spritesOn.get(day)?.authors ?? 0,
      likes: likesOn.get(day) ?? 0,
    })),
    authors: authors?.count ?? 0,
  };
}

/**
 * Everything since the first row, under the same rules as the days: accounts
 * without the guests, sprites without the drafts, every like there is.
 */
export async function statsTotals(): Promise<StatsTotals> {
  const [[accounts], [sprites], [likes]] = await Promise.all([
    db.select({ count: count() }).from(user).where(isAccount),
    db.select({ count: count() }).from(sprite).where(isPublished),
    db.select({ count: count() }).from(spriteLike),
  ]);

  return {
    accounts: accounts?.count ?? 0,
    sprites: sprites?.count ?? 0,
    likes: likes?.count ?? 0,
  };
}

/**
 * The sprites published over the range, per category — every category, the
 * empty ones included, busiest first. A category nobody drew in is an answer
 * too, and one a list of only the non-empty ones would keep quiet about.
 */
export async function categoryStats({
  days,
}: StatsRangeInput): Promise<CategoryStats[]> {
  const rows = await db
    .select({ category: sprite.category, sprites: count() })
    .from(sprite)
    .where(and(isPublished, gte(sprite.createdAt, rangeStart(days))))
    .groupBy(sprite.category);

  const on = new Map(rows.map((row) => [row.category, row.sprites]));

  // `sort` is stable, so a tie keeps the order the site lists categories in.
  return SPRITE_CATEGORIES.map((category) => ({
    category,
    sprites: on.get(category) ?? 0,
  })).sort((a, b) => b.sprites - a.sprites);
}

/**
 * The sprites that got the most likes over the range — the likes *given* then,
 * whatever the sprite's age, so an old drawing rediscovered this week ranks
 * among this week's.
 *
 * The public's list rather than the moderator's: a banned sprite, or one whose
 * author is closed, is left out even though the reader could open it. What this
 * answers is « what is doing well on the site », and neither is on it.
 */
export async function topSprites({
  days,
}: StatsRangeInput): Promise<TopSprite[]> {
  const likes = count();

  return (
    db
      .select({
        id: sprite.id,
        slug: sprite.slug,
        title: sprite.title,
        pixels: sprite.pixels,
        likes,
      })
      .from(spriteLike)
      .innerJoin(sprite, eq(sprite.id, spriteLike.spriteId))
      // A left join: a sprite with no author is still somebody's favourite, and
      // the ban rule reads a missing author as one nobody closed.
      .leftJoin(user, eq(user.id, sprite.authorId))
      .where(
        and(
          gte(spriteLike.createdAt, rangeStart(days)),
          isPublished,
          readableSprites({ isModerator: false }),
        ),
      )
      .groupBy(sprite.id)
      .orderBy(desc(likes), desc(sprite.likeCount), sprite.id)
      .limit(TOP_SPRITES_LIMIT)
  );
}

/**
 * The sites people arrived from over the range, busiest first, and what the
 * rest sent together — a long tail of one-off hosts is worth a number, not a
 * row each.
 *
 * Every host is read rather than the top ones and a second sum: there are as
 * many rows as sites times days, which for a moderator's occasional look is
 * nothing.
 */
export async function referrerStats({
  days,
}: StatsRangeInput): Promise<ReferrerStats> {
  const arrivals = sql<number>`sum(${dailyReferrer.count})`;

  const rows = await db
    .select({ host: dailyReferrer.host, arrivals })
    .from(dailyReferrer)
    .where(gte(dailyReferrer.day, statsDay(rangeStart(days))))
    .groupBy(dailyReferrer.host)
    .orderBy(desc(arrivals), dailyReferrer.host);

  const total = rows.reduce((all, row) => all + row.arrivals, 0);
  const hosts = rows.slice(0, TOP_REFERRERS_LIMIT);

  return {
    hosts,
    others: total - hosts.reduce((all, row) => all + row.arrivals, 0),
    total,
  };
}
