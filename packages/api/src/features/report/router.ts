import {
  reportSpriteInput,
  reportUserInput,
  spriteReportsInput,
  userReportsInput,
} from '@repo/contract/report';
import { profileHandleInput } from '@repo/contract/profile';
import { spriteIdInput } from '@repo/contract/sprite';

import {
  countSpriteReports,
  countUserReports,
  listSpriteReports,
  listUserReports,
  reportSprite,
  reportUser,
} from '#features/report/service';
import { readerFrom } from '#features/sprite/visibility';
import { moderatorProcedure, protectedProcedure, router } from '#lib/trpc';

/**
 * Two ways to say « look at this », and four ways to read what was said.
 *
 * The writes are `protectedProcedure` rather than public: a report is only worth
 * anything if it is attributable, and the unique indexes in `@repo/db` — one
 * report per account per target — need an account to be about. A reader with no
 * session gets one on the gesture, in the browser, the same way a like does.
 *
 * The reads are `moderatorProcedure`, which re-reads `user.role` from the table
 * rather than trusting the five-minute session cache. That matters more here
 * than for a ban: what is behind these is other people's names and their free
 * text.
 *
 * Its own feature rather than four procedures bolted onto `sprite` and
 * `profile`, for the reason `moderation` gives about its own four: what they
 * have in common is the noun, not the thing they are about.
 */
export const reportRouter = router({
  sprite: protectedProcedure
    .input(reportSpriteInput)
    .mutation(({ ctx, input }) =>
      reportSprite({
        spriteId: input.id,
        reporterId: ctx.session.user.id,
        message: input.message,
        t: ctx.t,
      }),
    ),

  user: protectedProcedure.input(reportUserInput).mutation(({ ctx, input }) =>
    reportUser({
      handle: input.handle,
      reporterId: ctx.session.user.id,
      message: input.message,
      reader: readerFrom(ctx.session),
      t: ctx.t,
    }),
  ),

  // The number a moderator sees beside the likes and the forks. Its own query
  // rather than a field on `sprite.bySlug`, so no reader who is not a moderator
  // is served a column about it at all.
  countForSprite: moderatorProcedure
    .input(spriteIdInput)
    .query(({ input }) => countSpriteReports({ id: input.id })),

  countForUser: moderatorProcedure
    .input(profileHandleInput)
    .query(({ input }) => countUserReports({ handle: input.handle })),

  // And what is behind the number: who said it, and what they said.
  listForSprite: moderatorProcedure
    .input(spriteReportsInput)
    .query(({ ctx, input }) => listSpriteReports({ ...input, t: ctx.t })),

  listForUser: moderatorProcedure
    .input(userReportsInput)
    .query(({ ctx, input }) => listUserReports({ ...input, t: ctx.t })),
});
