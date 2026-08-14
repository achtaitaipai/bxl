export { appRouter, type AppRouter } from '#root';
export { createTRPCContext, type Context } from '#lib/trpc';

// Type-only, deliberately: the web app needs this shape, but importing any
// *value* from this package would pull the routers — and with them @repo/db and
// the `pg` driver — into the browser bundle. Everything the browser needs as a
// *value* — categories, limits, the input schemas — is in @repo/contract.
export type { SpriteDetail, SpriteListItem } from '#features/sprite/service';
export type { ProfileDetail, ProfileSummary } from '#features/profile/service';
export type { ProfileAvatar } from '#features/profile/avatar';
