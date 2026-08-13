import { auth } from '#auth';

export { auth };
export { CLIENT_IP_HEADER } from '#auth';
export { sendEmail } from '#email';
// Better Auth calls this itself, from the `onLinkAccount` hook — nothing here
// is meant to invoke it. Exported so the `@repo/api` suite, the only tier with
// a database to run it against, can pin what it moves.
export { transferGuestContent } from '#link-account';

// Inferred from the running config, so plugins that extend the session or the
// user show up here automatically.
export type Session = typeof auth.$Infer.Session;
export type User = Session['user'];
