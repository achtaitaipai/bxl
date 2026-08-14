import { router } from '#lib/trpc';
import { healthRouter } from '#features/health/router';
import { profileRouter } from '#features/profile/router';
import { spriteRouter } from '#features/sprite/router';

export const appRouter = router({
  health: healthRouter,
  profile: profileRouter,
  sprite: spriteRouter,
});

export type AppRouter = typeof appRouter;
