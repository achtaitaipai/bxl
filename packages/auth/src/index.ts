import { auth } from '#auth';

export { auth };
export { CLIENT_IP_HEADER } from '#auth';
// Better Auth calls this itself, from the `onLinkAccount` hook — nothing here
// is meant to invoke it. Exported so the `@repo/api` suite, the only tier with
// a database to run it against, can pin what it moves.
export { transferGuestContent } from '#link-account';
// Exported for the same reason and to the same tier: nothing calls these but
// the sign-up hook, and the suite walks the two lists to prove every pair they
// make is an address. See `#random-name`.
export { NAME_ADJECTIVES, NAME_CREATURES, randomName } from '#random-name';

// Inferred from the running config, so plugins that extend the session or the
// user show up here automatically.
export type Session = typeof auth.$Infer.Session;
export type User = Session['user'];
