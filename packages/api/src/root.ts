import { router } from '#lib/trpc';
import { healthRouter } from '#features/health/router';
import { moderationRouter } from '#features/moderation/router';
import { notificationRouter } from '#features/notification/router';
import { profileRouter } from '#features/profile/router';
import { reportRouter } from '#features/report/router';
import { spriteRouter } from '#features/sprite/router';
import { statsRouter } from '#features/stats/router';

export const appRouter = router({
  health: healthRouter,
  moderation: moderationRouter,
  notification: notificationRouter,
  profile: profileRouter,
  report: reportRouter,
  sprite: spriteRouter,
  stats: statsRouter,
});

export type AppRouter = typeof appRouter;

/**
 * Which procedures answer over SSE, by dotted path.
 *
 * Derived rather than listed, because `apps/server` has to recognise a
 * subscription *before* the tRPC adapter sees the request — a long-lived stream
 * is billed against a different allowance than a query, and a hand-kept list is
 * one that is wrong the first time a second subscription is added.
 */
export const subscriptionPaths: ReadonlySet<string> = new Set(
  // Flat, and keyed by dotted path — `notification.onNew`, not a nested
  // `notification` object. That is what the router holds at runtime; its public
  // types describe the *caller's* shape instead, where the same property is the
  // decorated sub-router, so the read is narrowed by hand. Narrowed to exactly
  // what is read and nothing more, so the day tRPC types this itself the cast is
  // the only thing to delete.
  Object.entries(
    appRouter._def.procedures as unknown as Record<
      string,
      { _def: { type: string } }
    >,
  )
    .filter(([, procedure]) => procedure._def.type === 'subscription')
    .map(([path]) => path),
);
