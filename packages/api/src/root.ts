import { router } from '#lib/trpc';
import { healthRouter } from '#features/health/router';
import { spriteRouter } from '#features/sprite/router';

export const appRouter = router({
  health: healthRouter,
  sprite: spriteRouter,
});

export type AppRouter = typeof appRouter;
