import {
  createJokeInput,
  jokeIdInput,
  listJokesInput,
  updateJokeInput,
} from '@repo/contract/joke';

import { protectedProcedure, publicProcedure, router } from '#lib/trpc';
import {
  createJoke,
  deleteJoke,
  getOwnedJoke,
  likeJoke,
  listJokes,
  listJokesByAuthor,
  unlikeJoke,
  updateJoke,
} from '#features/joke/service';

export const jokeRouter = router({
  // The feed is readable signed out; everything below it is not. The session is
  // still read when there is one — it is what fills in `likedByMe`.
  list: publicProcedure
    .input(listJokesInput)
    .query(({ ctx, input }) =>
      listJokes({ ...input, viewerId: ctx.session?.user.id, t: ctx.t }),
    ),

  mine: protectedProcedure
    .input(listJokesInput)
    .query(({ ctx, input }) =>
      listJokesByAuthor({ ...input, authorId: ctx.session.user.id, t: ctx.t }),
    ),

  byId: protectedProcedure
    .input(jokeIdInput)
    .query(({ ctx, input }) =>
      getOwnedJoke({ id: input.id, userId: ctx.session.user.id, t: ctx.t }),
    ),

  create: protectedProcedure
    .input(createJokeInput)
    .mutation(({ ctx, input }) =>
      createJoke({ input, authorId: ctx.session.user.id }),
    ),

  update: protectedProcedure
    .input(updateJokeInput)
    .mutation(({ ctx, input }) =>
      updateJoke({ input, userId: ctx.session.user.id, t: ctx.t }),
    ),

  remove: protectedProcedure
    .input(jokeIdInput)
    .mutation(({ ctx, input }) =>
      deleteJoke({ id: input.id, userId: ctx.session.user.id, t: ctx.t }),
    ),

  // Two idempotent procedures rather than one toggle: the client already knows
  // which way it is going, and a retried request then cannot flip the state
  // back on the reader.
  like: protectedProcedure
    .input(jokeIdInput)
    .mutation(({ ctx, input }) =>
      likeJoke({ jokeId: input.id, userId: ctx.session.user.id, t: ctx.t }),
    ),

  unlike: protectedProcedure
    .input(jokeIdInput)
    .mutation(({ ctx, input }) =>
      unlikeJoke({ jokeId: input.id, userId: ctx.session.user.id, t: ctx.t }),
    ),
});
