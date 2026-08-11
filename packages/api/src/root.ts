import { router } from '#lib/trpc';
import { healthRouter } from '#features/health/router';
import { jokeRouter } from '#features/joke/router';

export const appRouter = router({
  health: healthRouter,
  joke: jokeRouter,
});

export type AppRouter = typeof appRouter;
