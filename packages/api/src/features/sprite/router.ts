import {
  countSpritesInput,
  createSpriteInput,
  listSpritesInput,
  searchSpritesInput,
  spriteForksInput,
  spriteIdInput,
  spriteLikersInput,
  spriteSlugInput,
  updateSpriteInput,
} from '@repo/contract/sprite';

import {
  accountProcedure,
  protectedProcedure,
  publicProcedure,
  router,
} from '#lib/trpc';
import { searchSprites } from '#features/sprite/search';
import { readerFrom } from '#features/sprite/visibility';
import {
  claimSprite,
  countSprites,
  createSprite,
  deleteSprite,
  getOwnedSprite,
  getSpriteBySlug,
  likeSprite,
  listSprites,
  listSpriteForks,
  listSpriteLikers,
  publishSprite,
  unlikeSprite,
  updateSprite,
} from '#features/sprite/service';

export const spriteRouter = router({
  // The feed is readable signed out; everything below it is not. The session is
  // still read when there is one — it is what fills in `likedByMe`.
  list: publicProcedure
    .input(listSpritesInput)
    .query(({ ctx, input }) =>
      listSprites({ ...input, reader: readerFrom(ctx.session), t: ctx.t }),
    ),

  // How long that same feed is. Public for the reason the feed is, and asked
  // apart from it rather than answered alongside — see `countSprites`. It reads
  // the session for exactly one thing, which is the one thing the grid beside it
  // reads it for: a moderator's feed holds the banned rows, so the sentence
  // above it has to count them or it prints a number the reader can see is
  // wrong.
  count: publicProcedure
    .input(countSpritesInput)
    .query(({ ctx, input }) =>
      countSprites({ ...input, reader: readerFrom(ctx.session) }),
    ),

  // The same gallery, asked a question. Apart from `list` because the answer is
  // of another shape — see `searchSpritesInput`.
  search: publicProcedure
    .input(searchSpritesInput)
    .query(({ ctx, input }) =>
      searchSprites({ ...input, reader: readerFrom(ctx.session), t: ctx.t }),
    ),

  // The address the feed advertises, and the only other public read: an author
  // hands out `/hot-air-balloon`, and whoever follows it has no session yet.
  bySlug: publicProcedure.input(spriteSlugInput).query(({ ctx, input }) =>
    getSpriteBySlug({
      slug: input.slug,
      reader: readerFrom(ctx.session),
      t: ctx.t,
    }),
  ),

  // The two lists the fiche opens under its own counters. Public like the page
  // that opens them, and reached by id rather than by address: the reader has
  // the sprite in front of them, so there is nothing to look up again — and the
  // service checks that the id is one they were entitled to read.
  likers: publicProcedure.input(spriteLikersInput).query(({ ctx, input }) =>
    listSpriteLikers({
      ...input,
      reader: readerFrom(ctx.session),
      t: ctx.t,
    }),
  ),

  forks: publicProcedure.input(spriteForksInput).query(({ ctx, input }) =>
    listSpriteForks({
      ...input,
      reader: readerFrom(ctx.session),
      t: ctx.t,
    }),
  ),

  byId: protectedProcedure
    .input(spriteIdInput)
    .query(({ ctx, input }) =>
      getOwnedSprite({ id: input.id, userId: ctx.session.user.id, t: ctx.t }),
    ),

  create: protectedProcedure
    .input(createSpriteInput)
    .mutation(({ ctx, input }) =>
      createSprite({ input, authorId: ctx.session.user.id, t: ctx.t }),
    ),

  update: protectedProcedure
    .input(updateSpriteInput)
    .mutation(({ ctx, input }) =>
      updateSprite({ input, userId: ctx.session.user.id, t: ctx.t }),
    ),

  // Publishing, from a list that holds nothing but ids. There is no procedure
  // going the other way: an address handed around is not taken back, so the
  // status has one door and it opens once.
  publish: protectedProcedure
    .input(spriteIdInput)
    .mutation(({ ctx, input }) =>
      publishSprite({ id: input.id, userId: ctx.session.user.id, t: ctx.t }),
    ),

  // « This one is mine », on a drawing the gallery inherited and nobody signed.
  // `accountProcedure` rather than `protectedProcedure`, and it is the only
  // procedure in this app that asks for more than a session: a guest may draw
  // and publish and like, but a claim outlives the browser that made it — see
  // the note on that procedure.
  claim: accountProcedure
    .input(spriteIdInput)
    .mutation(({ ctx, input }) =>
      claimSprite({ id: input.id, userId: ctx.session.user.id, t: ctx.t }),
    ),

  remove: protectedProcedure
    .input(spriteIdInput)
    .mutation(({ ctx, input }) =>
      deleteSprite({ id: input.id, userId: ctx.session.user.id, t: ctx.t }),
    ),

  // Two idempotent procedures rather than one toggle: the client already knows
  // which way it is going, and a retried request then cannot flip the state
  // back on the reader.
  like: protectedProcedure
    .input(spriteIdInput)
    .mutation(({ ctx, input }) =>
      likeSprite({ spriteId: input.id, userId: ctx.session.user.id, t: ctx.t }),
    ),

  unlike: protectedProcedure.input(spriteIdInput).mutation(({ ctx, input }) =>
    unlikeSprite({
      spriteId: input.id,
      userId: ctx.session.user.id,
      t: ctx.t,
    }),
  ),
});
