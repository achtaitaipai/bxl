import {
  NOTIFICATION_FORK,
  NOTIFICATION_LIKE,
  NOTIFICATION_REPORT,
  type ListNotificationsInput,
  type NotificationType,
} from '@repo/contract/notification';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';
import { db } from '@repo/db';
import {
  notification,
  report,
  sprite,
  user,
  userProfile,
} from '@repo/db/schema';
import type { TranslateFn } from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';

/**
 * The handle a caller's own transaction arrives as.
 *
 * Written out rather than imported from the sprite service, which holds an
 * identical one: both are the same structural type, and a shared alias would be
 * one more thing for `features/sprite` to depend on when what it actually needs
 * from here is two functions.
 */
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** The drawing a fork became, read up the other side of `fork_id`. */
const forkSprite = alias(sprite, 'notification_fork');

/**
 * The drawing a report is about, read through `report` rather than through
 * `notification.sprite_id`.
 *
 * A second alias rather than the column next door, and the difference is the
 * whole reason a report does not use it: the `sprite` join below carries the ban
 * rule, so a line naming a banned drawing drops out whole. That is right for a
 * like — the address behind it now answers 404 — and exactly wrong for a report,
 * which would disappear from a moderator's bell at the moment they banned the
 * thing it asked them to look at. This join filters nothing, on purpose.
 */
const reportedSprite = alias(sprite, 'notification_reported_sprite');

/** What one row of the panel needs, and nothing else. */
export type NotificationListItem = {
  id: number;
  type: NotificationType;
  actorName: string;
  /** The reader's own sprite: the one liked, or the one drawn from. Null on a report. */
  spriteSlug: string | null;
  spriteTitle: string | null;
  spritePixels: string | null;
  /** The drawing a fork became — null on a like. */
  forkSlug: string | null;
  forkTitle: string | null;
  forkPixels: string | null;
  /**
   * What a report is about: a drawing, or an account. Exactly one of the two is
   * set on a report line and neither is on anything else — the CHECK in
   * `@repo/db` is what makes that true of the row rather than hoped for here.
   */
  reportSpriteSlug: string | null;
  reportSpriteTitle: string | null;
  reportedHandle: string | null;
  createdAt: string;
  openedAt: string | null;
  readAt: string | null;
};

/**
 * The columns every read of this table selects, joined the same way each time.
 *
 * The actor is inner-joined — it is a cascade parent of every row, so a
 * notification cannot outlive it. Everything else is a left join, because no
 * other column is filled on every type: a like has no fork, and a report has no
 * `sprite_id` at all.
 */
const notificationColumns = {
  id: notification.id,
  type: notification.type,
  actorName: user.name,
  spriteSlug: sprite.slug,
  spriteTitle: sprite.title,
  spritePixels: sprite.pixels,
  forkSlug: forkSprite.slug,
  forkTitle: forkSprite.title,
  forkPixels: forkSprite.pixels,
  reportSpriteSlug: reportedSprite.slug,
  reportSpriteTitle: reportedSprite.title,
  reportedHandle: userProfile.handle,
  createdAt: notification.createdAt,
  openedAt: notification.openedAt,
  readAt: notification.readAt,
};

/**
 * The four joins every read shares.
 *
 * Takes whoever is asking, because one caller is not `db`: `insertNotification`
 * reads the row back inside the transaction that has just written it, and
 * SQLite shows an uncommitted write to nothing but the connection holding it.
 * Through the singleton that read comes back empty — no error, no row, and a
 * notification that is in the database but was never announced.
 *
 * **A line is shown when every row it names still is.** The two inner joins
 * carry the ban rule, so a notification about a banned drawing, or from an
 * account that has been closed, drops out whole — which is the only sensible
 * answer for a line whose whole purpose is to be followed: the address behind
 * it now answers 404.
 *
 * No reader here, and nothing is deleted — unbanning gives every one of these
 * lines back, which is what makes the ban reversible all the way down.
 *
 * **A report is the exception to all of it, and deliberately.** A bell used to
 * be its owner's alone and not a surface to moderate from; it is both now, and
 * the two readers want opposite things from the ban rule. An author is told
 * about a drawing so they can go and look at it — a banned one answers 404, so
 * the line goes with it. A moderator is told about a drawing so they can decide
 * whether to ban it, and the line has to survive their deciding, or acting on a
 * report is what makes the record of it disappear. So a report reaches its
 * subject through `report` — three joins that filter nothing — and its
 * `sprite_id` is null.
 *
 * The fork's join is `left` and stays `left`, but a banned fork has to fall out
 * of the line rather than out of the join alone — `notification.list` would
 * otherwise print « drew  from your … » with a hole where the title was. The
 * `sprite` join is `left` now for the same class of reason, and both are caught
 * by the two guards below, in the WHERE of every read.
 */
function selectNotifications(executor: Transaction | typeof db = db) {
  return executor
    .select(notificationColumns)
    .from(notification)
    .innerJoin(
      user,
      and(eq(notification.actorId, user.id), isNull(user.bannedAt)),
    )
    .leftJoin(
      sprite,
      and(eq(notification.spriteId, sprite.id), isNull(sprite.bannedAt)),
    )
    .leftJoin(
      forkSprite,
      and(eq(notification.forkId, forkSprite.id), isNull(forkSprite.bannedAt)),
    )
    .leftJoin(report, eq(notification.reportId, report.id))
    .leftJoin(reportedSprite, eq(report.spriteId, reportedSprite.id))
    .leftJoin(userProfile, eq(report.targetUserId, userProfile.userId));
}

/**
 * « The fork this line names is still there » — or it named none to begin with.
 *
 * The other half of the `left` join above. A row with a `fork_id` whose sprite
 * the join has just refused is a sentence missing its subject, so it leaves the
 * list rather than being printed short.
 */
const forkStillThere = or(
  isNull(notification.forkId),
  isNotNull(forkSprite.id),
);

/**
 * « The sprite this line is about is still there » — or it names none.
 *
 * The other half of the `sprite` join, which went from `inner` to `left` when
 * reports arrived. The inner join used to carry this on its own; now it does
 * not, and without this clause a like whose sprite was banned would come back
 * as a sentence with a hole in it instead of dropping out. A report names no
 * sprite here at all, so it passes on the first branch — which is exactly the
 * point: its own subject is reached through `report`, unfiltered.
 */
const spriteStillThere = or(
  isNull(notification.spriteId),
  isNotNull(sprite.id),
);

/** Inferred from the query above rather than restated: the joins decide which of these are nullable. */
type NotificationRow = Awaited<ReturnType<typeof selectNotifications>>[number];

/**
 * Dates serialised here rather than left to the wire, for the reason
 * `toSpriteItem` gives: this tRPC instance has no transformer, so the client
 * receives a string either way and the type may as well say so.
 */
function toNotificationItem(row: NotificationRow): NotificationListItem {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    openedAt: row.openedAt?.toISOString() ?? null,
    readAt: row.readAt?.toISOString() ?? null,
  };
}

/**
 * One page of a reader's own notifications, newest first.
 *
 * The cursor is the id and nothing else. Every other list in this app carries a
 * composed key because the column it walks is not unique; this one walks the
 * primary key itself, which is monotonic by construction — so « the page after
 * this row » is a single comparison and there is nothing to encode.
 */
export async function listNotifications({
  recipientId,
  limit,
  cursor,
}: ListNotificationsInput & { recipientId: string }) {
  const rows = await selectNotifications()
    .where(
      and(
        eq(notification.recipientId, recipientId),
        spriteStillThere,
        forkStillThere,
        cursor === undefined ? undefined : lt(notification.id, cursor),
      ),
    )
    .orderBy(desc(notification.id))
    // One row past the page, as everywhere here: its presence is the answer to
    // « is there more ».
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);

  return {
    items: page.map((row) => toNotificationItem(row)),
    nextCursor: hasMore && last ? last.id : null,
  };
}

/**
 * What a reconnecting stream missed, oldest first.
 *
 * Ascending, unlike the list: these are replayed in the order they happened, so
 * that the cursor the generator carries only ever moves forward.
 */
export async function listNotificationsSince({
  recipientId,
  afterId,
  limit,
}: {
  recipientId: string;
  afterId: number;
  limit: number;
}) {
  const rows = await selectNotifications()
    .where(
      and(
        eq(notification.recipientId, recipientId),
        spriteStillThere,
        forkStillThere,
        gt(notification.id, afterId),
      ),
    )
    .orderBy(asc(notification.id))
    .limit(limit);

  return rows.map((row) => toNotificationItem(row));
}

/** What the bell counts: everything the reader has not opened the panel over. */
export async function countUnopened({ recipientId }: { recipientId: string }) {
  const [row] = await db
    // Through the same joins the panel reads, and not over `notification`
    // alone: the badge counts what the panel will show, or a reader opens it on
    // fewer lines than the number promised and the bell has lied. The same rule
    // `sprite.count` keeps against `sprite.list`, for the same reason.
    .select({ count: count() })
    .from(notification)
    // Repeated by hand rather than read off `selectNotifications`, which
    // returns a full row this has no use for. The price is that the two can
    // drift, and drifting is the one thing this function may not do — so any
    // join added above is added here in the same commit. The report joins are
    // absent on purpose: they add no filter, so they cannot change a count.
    .innerJoin(
      user,
      and(eq(notification.actorId, user.id), isNull(user.bannedAt)),
    )
    .leftJoin(
      sprite,
      and(eq(notification.spriteId, sprite.id), isNull(sprite.bannedAt)),
    )
    .leftJoin(
      forkSprite,
      and(eq(notification.forkId, forkSprite.id), isNull(forkSprite.bannedAt)),
    )
    .where(
      and(
        eq(notification.recipientId, recipientId),
        spriteStillThere,
        forkStillThere,
        isNull(notification.openedAt),
      ),
    );

  return { count: row?.count ?? 0 };
}

/**
 * Opening the panel, which is a claim about the badge and not about any line.
 *
 * `read_at` is deliberately untouched: a reader who glances at the bell has seen
 * that something arrived, not what it said, and the lines they did not click
 * keep saying so.
 */
export async function markOpened({ recipientId }: { recipientId: string }) {
  // The driver's own count, not a `returning()`: the number is the whole of
  // what anyone wants back, and a reader coming home from a long absence would
  // otherwise have their entire backlog of ids carried out of the database to
  // be measured and dropped.
  const { rowsAffected } = await db
    .update(notification)
    .set({ openedAt: new Date() })
    .where(
      and(
        eq(notification.recipientId, recipientId),
        // Only the ones that are not, so a second open does not restamp the
        // moment the first one recorded.
        isNull(notification.openedAt),
      ),
    );

  return { count: rowsAffected };
}

/**
 * One line, clicked.
 *
 * Scoped to the reader in the WHERE rather than checked after the fact: an id
 * that is not theirs updates nothing and comes back as a 404, which is also all
 * a stranger learns about whether it exists.
 */
export async function markRead({
  id,
  recipientId,
  t,
}: {
  id: number;
  recipientId: string;
  t: TranslateFn;
}) {
  const [row] = await db
    .update(notification)
    .set({
      readAt: new Date(),
      // Clicking a line is also having seen it, and a reader who reaches one
      // from the page rather than from the panel would otherwise keep it in the
      // badge's count.
      openedAt: sql`coalesce(${notification.openedAt}, ${Date.now()})`,
    })
    .where(
      and(eq(notification.id, id), eq(notification.recipientId, recipientId)),
    )
    .returning({ id: notification.id });

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.notification.notFound'),
    });
  }

  return { id };
}

/**
 * A written notification and the reader it is addressed to.
 *
 * The address is not part of the item because the item is what goes down a
 * stream that is already one reader's — repeating it there would put a user id
 * on the wire for nothing. The bus needs it, so it rides alongside.
 */
export type PendingNotification = {
  recipientId: string;
  event: NotificationListItem;
};

/**
 * Writes the row, inside the caller's transaction, and hands it back rather
 * than announcing it.
 *
 * Two things follow from that signature, and both are load-bearing. It takes the
 * caller's `tx` because `@repo/db` serialises transactions per process — one
 * opened here, inside another, would block the thread on a lock only the outer
 * one can release. And it *returns* the row instead of emitting it, because a
 * transaction that later rolls back would otherwise have announced a
 * notification that does not exist, and an SSE frame cannot be taken back.
 *
 * `onConflictDoNothing` is where the idempotency lives: the partial unique
 * indexes in `@repo/db` decide that a re-liked sprite and a retried publish tell
 * their author once. A row that was already there comes back as `null`, which
 * reads the same as « nothing to announce » at every call site.
 */
async function insertNotification(
  tx: Transaction,
  values: {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    spriteId?: string;
    forkId?: string;
    reportId?: string;
  },
): Promise<PendingNotification | null> {
  const [row] = await tx
    .insert(notification)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: notification.id });

  if (!row) return null;

  const [item] = await selectNotifications(tx).where(
    eq(notification.id, row.id),
  );

  return item
    ? { recipientId: values.recipientId, event: toNotificationItem(item) }
    : null;
}

/**
 * « Someone liked your sprite. »
 *
 * Silent when the reader is the actor: liking your own drawing is not news, and
 * declining to write the row is cheaper than every read downstream learning to
 * filter it out.
 */
export function notifyLike(
  tx: Transaction,
  {
    recipientId,
    actorId,
    spriteId,
  }: { recipientId: string; actorId: string; spriteId: string },
) {
  if (recipientId === actorId) return Promise.resolve(null);

  return insertNotification(tx, {
    recipientId,
    actorId,
    spriteId,
    type: NOTIFICATION_LIKE,
  });
}

/**
 * « Someone drew something from your sprite. »
 *
 * `spriteId` is the parent — the drawing that belongs to whoever is being told —
 * and `forkId` is what came out of it, which is where the click leads.
 */
export function notifyFork(
  tx: Transaction,
  {
    recipientId,
    actorId,
    spriteId,
    forkId,
  }: {
    recipientId: string;
    actorId: string;
    spriteId: string;
    forkId: string;
  },
) {
  if (recipientId === actorId) return Promise.resolve(null);

  return insertNotification(tx, {
    recipientId,
    actorId,
    spriteId,
    forkId,
    type: NOTIFICATION_FORK,
  });
}

/**
 * « Somebody reported something », to every moderator at once.
 *
 * The only notification in this file with more than one recipient, and the only
 * one not addressed to an owner — which is why it returns an array where the
 * other two return a row. The caller emits them after its transaction settles,
 * one `notificationBus.emit` each, for the reason `setSpriteLike` gives: an SSE
 * frame cannot be taken back.
 *
 * The moderators are read **on the caller's transaction**, not through the `db`
 * singleton. `@repo/db` serialises transactions per process, so the singleton is
 * a different connection — it would read a state the write about to be paired
 * with it cannot see, and would block besides.
 *
 * A moderator who reported the thing themselves is not among them: `notifyLike`
 * declines to tell a reader what they just did, and there is no reason a
 * moderator should hear their own report announced back.
 *
 * The message never travels. The line says *that* something was reported and
 * leads to it; what a stranger wrote about it is read in the moderator's own
 * list, behind a deliberate click. A bell is shown without being asked for, and
 * free text from an unknown reader does not belong in one.
 */
export async function notifyReport(
  tx: Transaction,
  { reportId, actorId }: { reportId: string; actorId: string },
): Promise<PendingNotification[]> {
  const moderators = await tx
    .select({ id: user.id })
    .from(user)
    .where(
      and(
        eq(user.role, USER_ROLE_MODERATOR),
        // A closed account is told nothing. It cannot sign in to read it, and
        // reopening gives the backlog back — the rows are still there.
        isNull(user.bannedAt),
        ne(user.id, actorId),
      ),
    );

  const pending: PendingNotification[] = [];

  // Sequential, not `Promise.all`: these share one transaction, which is one
  // connection, and firing them at once would only queue them inside the driver
  // with the error handling made harder. A site has a handful of moderators.
  for (const moderator of moderators) {
    const written = await insertNotification(tx, {
      recipientId: moderator.id,
      actorId,
      reportId,
      type: NOTIFICATION_REPORT,
    });

    if (written) pending.push(written);
  }

  return pending;
}
