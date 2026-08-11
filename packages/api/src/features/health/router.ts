import { publicProcedure, router } from '#lib/trpc';
import { echoInput } from '#features/health/schema';
import { echo, healthCheck } from '#features/health/service';

export const healthRouter = router({
  check: publicProcedure.query(() => healthCheck()),
  echo: publicProcedure.input(echoInput).query(({ input }) => echo(input)),
});
