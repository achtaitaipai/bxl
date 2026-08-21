import { profileHandleInput } from '@repo/contract/profile';
import { spriteIdInput } from '@repo/contract/sprite';

import { moderatorProcedure, router } from '#lib/trpc';
import { setSpriteBan, setUserBan } from '#features/moderation/service';

/**
 * The four mutations a moderator has, and no query at all.
 *
 * There is nothing to read here on purpose. What a moderator looks at is the
 * site itself — the gallery, a sprite's page, somebody's profile — with the
 * banned rows left in rather than filtered out, which `readerFrom` decides one
 * layer down. A moderation console would be a second interface to keep in step
 * with the first, and the thing it would show is the thing everyone is looking
 * at anyway.
 *
 * Its own feature rather than four procedures bolted onto `sprite` and
 * `profile`, because what they have in common is who may call them, not what
 * they are about — and `moderatorProcedure` is the only thing in this package
 * that says so.
 *
 * Inputs from the two features these act on: a ban names the thing being
 * banned, and there is no third way to name a sprite or an account.
 */
export const moderationRouter = router({
  // Two procedures rather than one toggle, as `sprite.like` and `sprite.unlike`
  // are: a retried request must not flip the state back under whoever sent it.
  banSprite: moderatorProcedure
    .input(spriteIdInput)
    .mutation(({ ctx, input }) =>
      setSpriteBan({ id: input.id, banned: true, t: ctx.t }),
    ),

  unbanSprite: moderatorProcedure
    .input(spriteIdInput)
    .mutation(({ ctx, input }) =>
      setSpriteBan({ id: input.id, banned: false, t: ctx.t }),
    ),

  banUser: moderatorProcedure
    .input(profileHandleInput)
    .mutation(({ ctx, input }) =>
      setUserBan({
        handle: input.handle,
        banned: true,
        moderatorId: ctx.session.user.id,
        t: ctx.t,
      }),
    ),

  unbanUser: moderatorProcedure
    .input(profileHandleInput)
    .mutation(({ ctx, input }) =>
      setUserBan({
        handle: input.handle,
        banned: false,
        moderatorId: ctx.session.user.id,
        t: ctx.t,
      }),
    ),
});
