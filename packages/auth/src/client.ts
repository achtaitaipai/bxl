import { env } from '@repo/env/web';
import {
  anonymousClient,
  genericOAuthClient,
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
  plugins: [anonymousClient(), genericOAuthClient()],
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
