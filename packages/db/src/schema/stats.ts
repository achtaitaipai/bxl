import {
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

/**
 * How many browsers opened the app, one row per day.
 *
 * A counter rather than a row per visit, and that is the privacy of it: there
 * is no visitor id, no address and no account here, so there is nothing to
 * correlate and nothing to forget later. Telling « a new browser today » from
 * « the same one again » is the browser's job — it remembers the last day it
 * was counted and asks once per day — which is what makes one increment worth
 * one visitor.
 *
 * `day` is `YYYY-MM-DD` in UTC, written by `statsDay` in `@repo/contract/stats`,
 * so it compares as text in the order the calendar does.
 */
export const dailyVisit = sqliteTable('daily_visit', {
  day: text('day').primaryKey(),
  count: integer('count').notNull().default(0),
  // Of those, how many had been counted on an earlier day — which the browser
  // knows and says, being the one that keeps that day. The rest were new. Not
  // `returning`: that is a keyword in the SQLite this runs on.
  returningCount: integer('returning_count').notNull().default(0),
});

/**
 * How many arrivals each other site sent, per day.
 *
 * A counter for the reason `dailyVisit` is one, and kept to the host for the
 * same one: a full address can name a private thread or carry somebody's
 * search, where `reddit.com` names nobody. It is also most of what arrives
 * anyway — browsers send other sites only the origin unless told otherwise.
 *
 * Counted per arrival rather than per browser and day: somebody counted as a
 * visit this morning who comes back through a link this afternoon still came
 * from that link. So these do not add up to the visits, and are not meant to.
 */
export const dailyReferrer = sqliteTable(
  'daily_referrer',
  {
    day: text('day').notNull(),
    // Lowercase, without a leading `www.` — see `referrerHost` in
    // `@repo/contract/stats`, which is what both sides spell it with.
    host: text('host').notNull(),
    count: integer('count').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.day, table.host] })],
);
