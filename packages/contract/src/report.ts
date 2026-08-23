import { z } from 'zod';

import { handleInput } from '#profile';
import { spriteId } from '#sprite';

/**
 * How short a report may be and still be a report.
 *
 * Ten characters rather than one: what a moderator acts on is the sentence, not
 * the click. A bare « bad » names nothing to look at, and a queue of them is a
 * queue nobody can work through — so the floor is the difference between
 * flagging something and saying what is wrong with it.
 */
export const REPORT_MESSAGE_MIN_LENGTH = 10;

/**
 * And how long. Long enough for the context a hard case needs, short enough
 * that the list stays readable at a glance — the same reasoning as a bio's own
 * ceiling, and for the same reader: whoever has to read fifty of them.
 */
export const REPORT_MESSAGE_MAX_LENGTH = 500;

// Named on its own because both procedures validate one, and the browser's form
// validates the same object rather than restating the two numbers above.
export const reportMessage = z
  .string()
  .trim()
  .min(REPORT_MESSAGE_MIN_LENGTH)
  .max(REPORT_MESSAGE_MAX_LENGTH);

/**
 * The half of a report the reader actually types, on its own.
 *
 * Named because the browser's form validates *this* rather than either of the
 * two below: the field is the only thing the form holds, and the target comes
 * from the page it was opened on. Validating a whole procedure input against a
 * form that has no `id` in it fails on the missing key — and the issue is filed
 * against a field nothing is mounted at, so the form refuses to submit while
 * showing nothing at all. See `zodValidator` in `apps/web`, which describes that
 * trap in its own words.
 *
 * The two below extend it, so the floor on the message exists exactly once.
 */
export const reportMessageInput = z.object({ message: reportMessage });

// Two inputs rather than one discriminated on a `target` field, the way
// `moderation.banSprite` and `moderation.banUser` are two procedures: a report
// names the thing being reported, and there is no third way to name a sprite or
// an account.
export const reportSpriteInput = reportMessageInput.extend({ id: spriteId });

export const reportUserInput = reportMessageInput.extend({
  handle: handleInput,
});

// One page, for both sides: the server default and the size the client asks for.
export const REPORT_PAGE_SIZE = 20;

/**
 * What both lists take past the thing they are about.
 *
 * Written out rather than imported from `#sprite`, which holds an identical
 * shape: the two lists are ordered by different columns, and sharing the object
 * would suggest they share a cursor — they do not. The literal is two fields.
 */
const reportPage = {
  limit: z.number().int().min(1).max(50).default(REPORT_PAGE_SIZE),
  // Opaque `<iso>|<uuid>` string rather than a structured cursor: this tRPC
  // instance has no transformer, so a `Date` field would arrive back as a
  // string and lie about its own type.
  cursor: z.string().optional(),
} as const;

export const spriteReportsInput = z.object({ id: spriteId }).extend(reportPage);

export const userReportsInput = z
  .object({ handle: handleInput })
  .extend(reportPage);

/**
 * How many reports one account may file in an hour.
 *
 * Not a limit on being bothered by things — it is what stops a fan-out. Every
 * report writes one notification *per moderator*, and the unique indexes in
 * `@repo/db` only stop the same target being reported twice by the same
 * account. Without a ceiling across targets, one reader can write an arbitrary
 * number of rows into every moderator's bell, one per drawing they open.
 */
export const REPORTS_PER_HOUR = 10;

export type ReportMessageInput = z.infer<typeof reportMessageInput>;
export type ReportSpriteInput = z.infer<typeof reportSpriteInput>;
export type ReportUserInput = z.infer<typeof reportUserInput>;
export type SpriteReportsInput = z.infer<typeof spriteReportsInput>;
export type UserReportsInput = z.infer<typeof userReportsInput>;
