import {
  profileHandleInput,
  setAvatarInput,
  updateProfileInput,
} from '@repo/contract/profile';
import {
  listSpritesInput,
  SPRITE_DRAFT,
  SPRITE_PUBLISHED,
} from '@repo/contract/sprite';

import { protectedProcedure, publicProcedure, router } from '#lib/trpc';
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
      viewerId: ctx.session?.user.id,
      t: ctx.t,
    }),
  ),

  // What the header points « mon profil » at. `null` rather than a throw when
  // there is no session, so the menu can ask without branching first.
  me: publicProcedure.query(({ ctx }) =>
    ctx.session ? getMyProfile({ userId: ctx.session.user.id }) : null,
  ),

  sprites: publicProcedure
    .input(profileListInput)
    .query(async ({ ctx, input }) => {
      const authorId = await getProfileUserId({
        handle: input.handle,
        t: ctx.t,
      });

      return listSpritesByAuthor({
        ...input,
        authorId,
        // Published only, and for everyone — the author included. This tab is
        // the gallery, and it has to show its owner exactly what it shows a
        // stranger, or they cannot tell what they have actually put out. Their
        // drafts are on the same page, in the private strip `drafts` below
        // feeds, and a drawing in both places would be one drawing read twice.
        status: SPRITE_PUBLISHED,
        // Still read: it is what fills in `likedByMe` on each tile.
        viewerId: ctx.session?.user.id,
        t: ctx.t,
      });
    }),

  likes: publicProcedure
    .input(profileListInput)
    .query(async ({ ctx, input }) => {
      const likedByUserId = await getProfileUserId({
        handle: input.handle,
        t: ctx.t,
      });

      return listLikedSprites({
        ...input,
        likedByUserId,
        viewerId: ctx.session?.user.id,
        t: ctx.t,
      });
    }),

  // The drawings the reader has set aside, on their own profile and nowhere
  // else. Protected and taking no handle at all: this list is not addressable,
  // it is the session's own.
  drafts: protectedProcedure.input(listSpritesInput).query(({ ctx, input }) =>
    listSpritesByAuthor({
      ...input,
      authorId: ctx.session.user.id,
      viewerId: ctx.session.user.id,
      status: SPRITE_DRAFT,
      t: ctx.t,
    }),
  ),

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
