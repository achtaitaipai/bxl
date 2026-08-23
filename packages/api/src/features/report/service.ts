import {
  REPORTS_PER_HOUR,
  type SpriteReportsInput,
  type UserReportsInput,
} from '@repo/contract/report';
import { SPRITE_PUBLISHED } from '@repo/contract/sprite';
import { db } from '@repo/db';
import { report, sprite, user, userProfile } from '@repo/db/schema';
import type { TranslateFn } from '@repo/i18n';
import { TRPCError } from '@trpc/server';
import { and, count, desc, eq, gt } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';

import { toProfileAvatar } from '#features/profile/avatar';
import { notificationBus } from '#features/notification/events';
import { notifyReport } from '#features/notification/service';
import { readableUsers, type Reader } from '#features/sprite/visibility';
import {
  afterCursor,
  decodeCursor,
  encodeCursor,
  type CursorField,
} from '#lib/cursor';

/** The drawing a reporter wears, read the way every other byline here reads it. */
const avatarSprite = alias(sprite, 'report_avatar');

/** The handle a *reported account* lives at, told apart from a reporter's own. */
const targetProfile = alias(userProfile, 'report_target_profile');

/** One hour, in milliseconds — the window `REPORTS_PER_HOUR` is counted over. */
const HOUR_MS = 60 * 60 * 1000;

/** What one row of a moderator's list needs, and nothing else. */
export type ReportListItem = {
  id: string;
  message: string;
  reportedAt: string;
  reporter: {
    id: string;
    name: string;
    handle: string | null;
    avatar: ReturnType<typeof toProfileAvatar>;
  };
};

type ReportRow = { id: string; reportedAt: Date };

// Newest first, with the id closing the tie: two people can report inside the
// same millisecond, and a key that ties lets a page cut through the middle of
// one and lose a row. Both indexes in `@repo/db` are cut to this order.
const reportedAtField: CursorField<ReportRow> = {
  column: report.createdAt,
  encode: (row) => row.reportedAt.toISOString(),
  decode: (raw) => {
    const parsed = new Date(raw);

    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  },
};

const reportIdField: CursorField<ReportRow> = {
  column: report.id,
  encode: (row) => row.id,
  // Non-empty is the whole rule: the comparison it feeds is against a column,
  // and a value naming nothing matches nothing.
  decode: (raw) => (raw === '' ? undefined : raw),
};

/**
 * How many reports this account has filed in the last hour.
 *
 * Not about how often a person may be bothered by something — it is what stops
 * a fan-out. One report writes one notification *per moderator*, and the unique
 * indexes only stop the same target being reported twice by the same account.
 * Without a ceiling *across* targets, a reader who opens fifty drawings can put
 * fifty lines in every moderator's bell.
 *
 * Counted inside the caller's transaction, against the window rather than a
 * stored counter: the rows are already there, `report_reporter_id_created_at_idx`
 * walks them, and a counter would be a second state to keep in step with the
 * first.
 */
async function assertUnderHourlyLimit(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  { reporterId, t }: { reporterId: string; t: TranslateFn },
) {
  const [row] = await tx
    .select({ recent: count() })
    .from(report)
    .where(
      and(
        eq(report.reporterId, reporterId),
        gt(report.createdAt, new Date(Date.now() - HOUR_MS)),
      ),
    );

  if ((row?.recent ?? 0) >= REPORTS_PER_HOUR) {
    throw new TRPCError({
      code: 'TOO_MANY_REQUESTS',
      message: t('error.report.tooMany'),
    });
  }
}

/**
 * Announces a written report to every moderator, once the write is safely down.
 *
 * Outside the transaction and only after it resolves — which, given the queue
 * `@repo/db` puts around `transaction`, is also after it commits. The rule
 * `setSpriteLike` states: a rollback would otherwise have announced a row that
 * does not exist, and an SSE frame cannot be taken back.
 */
function announce(pending: Awaited<ReturnType<typeof notifyReport>>) {
  for (const one of pending) notificationBus.emit(one.recipientId, one.event);
}

/**
 * « A moderator should look at this drawing. »
 *
 * A published, unbanned sprite whose author is not closed — anything else takes
 * the same 404 `setSpriteLike` gives, and for the same reason: a drawing nobody
 * can reach is not a drawing anyone can report, and telling a visitor that it
 * exists but is not theirs to see is telling them that it exists.
 *
 * Reporting one's own drawing is refused rather than hidden. The page hides the
 * control too, but the refusal is the rule: a self-report writes a row into
 * every moderator's queue about a thing its owner can simply delete.
 */
export async function reportSprite({
  spriteId,
  reporterId,
  message,
  t,
}: {
  spriteId: string;
  reporterId: string;
  message: string;
  t: TranslateFn;
}) {
  const pending = await db.transaction(async (tx) => {
    const [target] = await tx
      .select({
        authorId: sprite.authorId,
        status: sprite.status,
        bannedAt: sprite.bannedAt,
        authorBannedAt: user.bannedAt,
      })
      .from(sprite)
      // For the author's ban, and for the self-check below. Left, because a
      // sprite may have no author at all — an inherited drawing is reportable
      // like any other, and both reads below answer correctly on a null: it is
      // not banned by an account nobody holds, and it is nobody's own sprite to
      // be refused for reporting.
      .leftJoin(user, eq(sprite.authorId, user.id))
      .where(eq(sprite.id, spriteId))
      .limit(1);

    if (
      !target ||
      target.status !== SPRITE_PUBLISHED ||
      target.bannedAt ||
      target.authorBannedAt
    ) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: t('error.sprite.notFound'),
      });
    }

    if (target.authorId === reporterId) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: t('error.report.self'),
      });
    }

    await assertUnderHourlyLimit(tx, { reporterId, t });

    const [written] = await tx
      .insert(report)
      .values({ spriteId, reporterId, message })
      .onConflictDoNothing()
      .returning({ id: report.id });

    // Nothing written means the unique index refused it: this account has
    // already reported this drawing. A refusal rather than an upsert — the
    // second message would rewrite, under a moderator who may already have read
    // and acted on the first, a record of what was said when. And a refusal
    // rather than a silent success, because « you already told us » is the true
    // answer and the one that stops the reader wondering.
    if (!written) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: t('error.report.duplicate'),
      });
    }

    return notifyReport(tx, { reportId: written.id, actorId: reporterId });
  });

  announce(pending);

  return { reported: true };
}

/** « A moderator should look at this account. » The same shape, by handle. */
export async function reportUser({
  handle,
  reporterId,
  message,
  reader,
  t,
}: {
  handle: string;
  reporterId: string;
  message: string;
  reader: Reader;
  t: TranslateFn;
}) {
  const pending = await db.transaction(async (tx) => {
    const [target] = await tx
      .select({ id: user.id })
      .from(userProfile)
      .innerJoin(user, eq(userProfile.userId, user.id))
      .where(and(eq(userProfile.handle, handle), readableUsers(reader)))
      .limit(1);

    if (!target) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: t('error.profile.notFound'),
      });
    }

    if (target.id === reporterId) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: t('error.report.self'),
      });
    }

    await assertUnderHourlyLimit(tx, { reporterId, t });

    const [written] = await tx
      .insert(report)
      .values({ targetUserId: target.id, reporterId, message })
      .onConflictDoNothing()
      .returning({ id: report.id });

    if (!written) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: t('error.report.duplicate'),
      });
    }

    return notifyReport(tx, { reportId: written.id, actorId: reporterId });
  });

  announce(pending);

  return { reported: true };
}

/**
 * How many distinct people flagged one thing.
 *
 * « Distinct » is the unique index's doing rather than a `distinct` here: an
 * account reports a target once, so a row *is* a person. That is what makes the
 * number worth putting on a page — one a single reader could inflate by
 * clicking twice would say nothing at all.
 *
 * No ban filter on the reporter, deliberately. The count and the list have to
 * agree, and the list shows whoever wrote the sentence a moderator is reading.
 */
async function countReports(where: SQL) {
  const [row] = await db.select({ total: count() }).from(report).where(where);

  return { total: row?.total ?? 0 };
}

export function countSpriteReports({ id }: { id: string }) {
  return countReports(eq(report.spriteId, id));
}

export async function countUserReports({ handle }: { handle: string }) {
  const [target] = await db
    .select({ id: userProfile.userId })
    .from(userProfile)
    .where(eq(userProfile.handle, handle))
    .limit(1);

  // An address nobody claimed has been reported by nobody. A zero rather than a
  // 404: this is read beside a page that has already loaded, and a failure here
  // would replace a profile with an error over a number nobody asked for.
  if (!target) return { total: 0 };

  return countReports(eq(report.targetUserId, target.id));
}

/**
 * One page of what was said about a thing, newest first.
 *
 * Behind `moderatorProcedure` rather than the reader's own role, unlike the
 * count beside it: what is here is other people's names and their free text,
 * and `Reader.isModerator` is read off a session cookie cached for five
 * minutes. A demoted moderator keeps *seeing a number* for a few minutes; they
 * do not keep reading the sentences.
 */
async function listReports({
  where,
  limit,
  cursor,
  t,
}: {
  where: SQL;
  limit: number;
  cursor?: string;
  t: TranslateFn;
}) {
  const fields = [reportedAtField, reportIdField];
  const after = cursor
    ? afterCursor(
        fields,
        decodeCursor(cursor, fields, t('error.report.malformedCursor')),
      )
    : undefined;

  const rows = await db
    .select({
      id: report.id,
      message: report.message,
      reportedAt: report.createdAt,
      reporterId: user.id,
      reporterName: user.name,
      // The same three columns every byline in this package reads, joined the
      // same way: `userProfile` for the address, `avatarSprite` for the drawing
      // they picked. Both left, because an account may have no profile row.
      reporterHandle: userProfile.handle,
      avatarSeed: userProfile.avatarSeed,
      avatarPixels: avatarSprite.pixels,
    })
    .from(report)
    .innerJoin(user, eq(report.reporterId, user.id))
    .leftJoin(userProfile, eq(report.reporterId, userProfile.userId))
    .leftJoin(
      avatarSprite,
      // No `aliasReadable` here: only a moderator reads this list, and a
      // moderator reads past the ban anyway — so the clause it would add is the
      // clause it drops.
      eq(userProfile.avatarSpriteId, avatarSprite.id),
    )
    .where(and(where, after))
    .orderBy(desc(report.createdAt), desc(report.id))
    // One row past the page, as everywhere here: its presence is the answer to
    // « is there more ».
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page.at(-1);

  return {
    items: page.map((row) => ({
      id: row.id,
      message: row.message,
      // Serialised here for the reason `toSpriteItem` gives: without a
      // transformer the client receives a string either way.
      reportedAt: row.reportedAt.toISOString(),
      reporter: {
        id: row.reporterId,
        name: row.reporterName,
        handle: row.reporterHandle,
        avatar: toProfileAvatar({
          avatarPixels: row.avatarPixels,
          avatarSeed: row.avatarSeed,
        }),
      },
    })) satisfies ReportListItem[],
    nextCursor: hasMore && last ? encodeCursor(last, fields) : null,
  };
}

export function listSpriteReports({
  id,
  limit,
  cursor,
  t,
}: SpriteReportsInput & { t: TranslateFn }) {
  return listReports({ where: eq(report.spriteId, id), limit, cursor, t });
}

export async function listUserReports({
  handle,
  limit,
  cursor,
  t,
}: UserReportsInput & { t: TranslateFn }) {
  const [target] = await db
    .select({ id: targetProfile.userId })
    .from(targetProfile)
    .where(eq(targetProfile.handle, handle))
    .limit(1);

  if (!target) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: t('error.profile.notFound'),
    });
  }

  return listReports({
    where: eq(report.targetUserId, target.id),
    limit,
    cursor,
    t,
  });
}
