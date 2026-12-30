export { appRouter, subscriptionPaths, type AppRouter } from '#root';
export { createTRPCContext, type Context } from '#lib/trpc';
// A value, and one apps/server alone imports: it is what tells the process to
// let go of its live streams so `server.close()` has something that can finish.
export { abortSubscriptions } from '#lib/events';

// Values too, and apps/server alone imports them: the link preview it serves for
// /s/<slug> is markup and a picture rather than JSON, so it does not go through
// tRPC — but what may be seen and what is drawn are still this package's.
export { getSpritePreview, type SpritePreview } from '#features/sprite/preview';
// The same again for the sitemap: a list of addresses rather than one, served
// as XML by apps/server, and still this package's rule about who may see what.
export { listSitemapSprites } from '#features/sprite/sitemap';
export {
  PREVIEW_HEIGHT,
  PREVIEW_WIDTH,
  renderSpritePreview,
} from '#features/sprite/preview-image';

// The passes that read new drawings and titles for the search, which last as long as the
// process does — so apps/server starts them, and stops them with itself.
export { startSpriteEmbedding } from '#features/sprite/embedding';
export { startTitleTagging } from '#features/sprite/tagging';

// Type-only, deliberately: the web app needs this shape, but importing any
// *value* from this package would pull the routers — and with them @repo/db and
// the `pg` driver — into the browser bundle. Everything the browser needs as a
// *value* — categories, limits, the input schemas — is in @repo/contract.
export type { SpriteDetail, SpriteListItem } from '#features/sprite/service';
export type { ProfileDetail, ProfileSummary } from '#features/profile/service';
export type { ProfileAvatar } from '#features/profile/avatar';
export type { NotificationListItem } from '#features/notification/service';
