import { env } from '@repo/env/web';
import {
  anonymousClient,
  genericOAuthClient,
  inferAdditionalFields,
} from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

// Browser entry. It must never import `#auth` — that would drag the server
// runtime (@repo/db, @libsql/client) into the bundle. Client plugins added here have to
// mirror the server plugins in `auth.ts`; keeping both in this package is what
// makes a mismatch obvious.
export const authClient = createAuthClient({
  // The API lives on the server's origin; Better Auth appends its base path.
  baseURL: env.PUBLIC_SERVER_URL,
  // The web app is on another origin in dev, so the session cookie only travels
  // if credentials are sent explicitly.
  fetchOptions: { credentials: 'include' },
  // `genericOAuthClient` unconditionally, where the server mounts its half only
  // when `E2E_OAUTH_ISSUER_URL` says to. It is the client half of a plugin, so
  // all it adds to the bundle is the two methods that call the endpoints — and
  // a client whose plugins depended on a build flag would be a client that types
  // differently in the suite than in production, which is the one thing this
  // arrangement is meant to avoid. Calling `signIn.oauth2` against a server with
  // no such provider is a 404, not a hole.
  plugins: [
    anonymousClient(),
    genericOAuthClient(),
    // The one plugin here that mirrors no plugin over there: `role` is declared
    // in `auth.ts` as a `user.additionalFields`, and without this the browser's
    // session types stop at the columns Better Auth ships with — so
    // `session.user.role`, which is what draws the moderator's controls, would
    // be a property that does not exist.
    //
    // Declared by hand rather than inferred from `typeof auth`. Better Auth
    // offers both, and the inferred form would make this file name `#auth` in a
    // type position — which is exactly the import the comment above forbids,
    // and which one careless `import` away from `import type` puts the libSQL
    // driver in the bundle. The pairing is written down at both ends instead,
    // as it is for the suite's provider id.
    //
    // `bannedAt` is deliberately not here: it is `returned: false` on the
    // server, so it is not in the session at all — the type saying out loud
    // that a ban is only ever read from the table.
    inferAdditionalFields({ user: { role: { type: 'string' } } }),
  ],
});

// No `signUp`: `emailAndPassword` is off, so `signUp.email` would answer a 404
// — and there is no such thing as signing up here any more. `signIn.social`
// opens the account, and Better Auth says whether it did by sending the browser
// to `newUserCallbackURL`.
export const { signIn, signOut, useSession, getSession } = authClient;

// The browser-side counterpart of the `Session` the server entry infers off
// `auth.$Infer`. Deriving it from `getSession`'s return type instead widens to
// `any` — the method is generic over its fetch options, so `ReturnType` has
// nothing to instantiate it with.
export type Session = typeof authClient.$Infer.Session;
export type User = Session['user'];
