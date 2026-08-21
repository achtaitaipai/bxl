import {
  profileHandleInput,
  setAvatarInput,
  updateProfileInput,
} from '@repo/contract/profile';
import { listSpritesInput } from '@repo/contract/sprite';

import { protectedProcedure, publicProcedure, router } from '#lib/trpc';
import { readerFrom } from '#features/sprite/visibility';
import {
  getMyProfile,
  getProfileByHandle,
  getProfileUserId,
  setProfileAvatar,
  updateProfile,
} from '#features/profile/service';
import {
  listLikedSprites,
  listSpritesByAuthor,
} from '#features/sprite/service';

/**
 * A profile is read by handle and written by session — never the other way
 * round. Nothing here takes a user id from the request: the two lists resolve
 * the handle to an account themselves, and the one mutation writes to whoever is
 * signed in.
 */

/** The two lists take a handle on top of everything the feed takes. */
const profileListInput = listSpritesInput.extend(profileHandleInput.shape);

export const profileRouter = router({
  // Public, like the gallery it hangs off: a handle is what someone writes in a
  // bio elsewhere, and the page behind it opens for a reader with no session.
  byHandle: publicProcedure.input(profileHandleInput).query(({ ctx, input }) =>
    getProfileByHandle({
      handle: input.handle,
      reader: readerFrom(ctx.session),
      t: ctx.t,
    }),
  ),

  // What the header points « my profile » at. `null` rather than a throw when
  // there is no session, so the menu can ask without branching first.
  me: publicProcedure.query(({ ctx }) =>
    ctx.session ? getMyProfile({ userId: ctx.session.user.id }) : null,
  ),

  sprites: publicProcedure
    .input(profileListInput)
    .query(async ({ ctx, input }) => {
      const authorId = await getProfileUserId({
        handle: input.handle,
        reader: readerFrom(ctx.session),
        t: ctx.t,
      });

      return listSpritesByAuthor({
        ...input,
        authorId,
        // No status filter, so the tab is everything this author has: published
        // for whoever is reading, and their drafts on top of it when the author
        // is the one reading. `listSpritesByAuthor` decides that from
        // `viewerId === authorId` and never from a flag — a stranger cannot ask
        // for the drafts by getting an argument wrong.
        //
        // One list rather than a gallery and a private strip beside it: a
        // drawing set aside is one of the author's drawings, and reading it as
        // « not yet out » is what the dimmed tile says. The reader is also what
        // fills in `likedByMe` on each of them, and what decides whether a
        // banned drawing is among them at all.
        reader: readerFrom(ctx.session),
        t: ctx.t,
      });
    }),

  likes: publicProcedure
    .input(profileListInput)
    .query(async ({ ctx, input }) => {
      const likedByUserId = await getProfileUserId({
        handle: input.handle,
        reader: readerFrom(ctx.session),
        t: ctx.t,
      });

      return listLikedSprites({
        ...input,
        likedByUserId,
        reader: readerFrom(ctx.session),
        t: ctx.t,
      });
    }),

  update: protectedProcedure
    .input(updateProfileInput)
    .mutation(({ ctx, input }) =>
      updateProfile({ userId: ctx.session.user.id, input, t: ctx.t }),
    ),

  // Sent from a sprite's own page, which is the only place an avatar is chosen.
  // It names a sprite rather than reading one off a list, so the service is
  // what checks the drawing is the caller's.
  setAvatar: protectedProcedure
    .input(setAvatarInput)
    .mutation(({ ctx, input }) =>
      setProfileAvatar({
        userId: ctx.session.user.id,
        spriteId: input.spriteId,
        t: ctx.t,
      }),
    ),
});
