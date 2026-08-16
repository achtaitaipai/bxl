import { db } from '@repo/db';
import { env } from '@repo/env/server';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@repo/contract/auth';
import { createTranslator, DEFAULT_LOCALE } from '@repo/i18n';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { anonymous } from 'better-auth/plugins/anonymous';
import { authLogger } from '#auth-logger';
import { sendEmail } from '#email';
import { transferGuestContent } from '#link-account';
import { createProfile, resolveName } from '#profile';

/**
 * The header Better Auth reads the caller's address from, and the contract
 * between this package and whoever mounts it.
 *
 * Better Auth only ever learns an address from a header — `auth.handler` takes
 * a `Request`, which has no socket behind it — and the header it reads by
 * default is `X-Forwarded-For`, whose leftmost entry is written by the caller.
 * Rate limiting on a value the rate-limited party chooses is not rate limiting.
 *
 * So the transport resolves the address itself, from however many proxies it
 * knows are in front, and states it here. **Whoever sets this header must
 * overwrite it unconditionally** — leave an inbound one in place and the hole
 * is exactly the one this closes. `apps/server` does; see its `client-ip.ts`.
 */
export const CLIENT_IP_HEADER = 'x-client-ip';

/**
 * Bound to the default locale rather than to the request's: the name it words is
 * written to `user.name`, and that row is read by everyone who sees the byline —
 * one visitor's `Accept-Language` has no business deciding what the rest of them
 * read. Everything else Better Auth words is a message, and messages are worded
 * per request, in `apps/server`.
 */
const t = createTranslator(DEFAULT_LOCALE);

const SECONDS = 1;
const MINUTES = 60 * SECONDS;
const HOURS = 60 * MINUTES;
const DAYS = 24 * HOURS;

export const auth = betterAuth({
  appName: 'baxel',
  logger: authLogger,
  // The server owns /api/auth/*; basePath is Better Auth's default.
  baseURL: env.PUBLIC_SERVER_URL,
  secret: env.BETTER_AUTH_SECRET,
  // `db` is built with its schema attached, so the adapter reads the tables
  // from there — including the ones generated into @repo/db by the CLI.
  database: drizzleAdapter(db, { provider: 'sqlite' }),
  // The web app runs on another origin in dev; without this Better Auth
  // rejects its requests as cross-origin.
  trustedOrigins: [env.CORS_ORIGIN],
  plugins: [
    anonymous({
      // The default is "Anonymous", and `name` is user-visible — the sprite
      // byline and the header menu would print the library's own string rather
      // than the app's. Worded from `@repo/i18n` like the rest of it, so the e2e
      // specs can select the guest by the same key rather than by a literal that
      // drifts.
      generateName: () => t('auth.guest.name'),
      // The one window in which the two ids exist side by side. The plugin
      // deletes the anonymous user immediately after this returns, and the
      // `on delete cascade` on `sprite.author_id` and `sprite_like.user_id`
      // takes whatever is still pointing at it — so anything not moved here is
      // moved nowhere. See `#link-account` for what that means for the counter.
      onLinkAccount: ({ anonymousUser, newUser }) =>
        transferGuestContent({
          guestId: anonymousUser.user.id,
          accountId: newUser.user.id,
        }),
    }),
  ],
  databaseHooks: {
    user: {
      create: {
        /**
         * The name is the identity here, so uniqueness is settled before the
         * row is written — `before` can still refuse, `after` could only
         * apologise. A guest is renumbered instead of refused; see
         * `resolveName`.
         *
         * Returning `{ data }` is how Better Auth takes an amended row: the
         * name that comes back is the one written, and the one `after` folds
         * into an address a moment later.
         */
        before: async (data) => ({
          data: {
            ...data,
            name: await resolveName({
              name: data.name,
              // The anonymous plugin sets this on the row it is about to write.
              isAnonymous: Boolean(
                (data as { isAnonymous?: boolean }).isAnonymous,
              ),
              t,
            }),
          },
        }),
        // Every door into the `user` table comes through here — email sign-up,
        // the anonymous plugin, and whatever provider is added next — which is
        // the point: a profile minted at one of them and not the others would
        // leave bylines pointing at a page that 404s.
        //
        // `after` rather than `before` for this half: the row the profile hangs
        // off has to exist first. Nothing here is caught, so a sign-up whose
        // profile cannot be written fails loudly instead of leaving an account
        // nobody can reach.
        after: (created) =>
          createProfile({ userId: created.id, name: created.name, t }),
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    // Restating Better Auth's own defaults, but from the shared contract, so
    // the sign-up form and the server cannot disagree about either bound.
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: MAX_PASSWORD_LENGTH,
    // Every session dies with the password. A reset is what someone does when
    // they suspect the old one is known, and leaving the thief's session alive
    // is exactly what they were trying to end.
    revokeSessionsOnPasswordReset: true,
    // Wired like the verification email below, and just as inert until a real
    // transport replaces the mock — but not dormant in the same way: without
    // this function Better Auth cannot issue a reset at all, so a forgotten
    // password is a dead end rather than a feature waiting to be switched on.
    // What is still missing is the two screens that call
    // `authClient.requestPasswordReset` and `authClient.resetPassword`.
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: 'Reset your password',
        body: `Choose a new password by opening ${url}`,
      });
    },
  },
  session: {
    // Better Auth's own defaults, restated now that the block exists: how long
    // someone stays signed in is a product decision, and it should be readable
    // here rather than inferred from a library version.
    expiresIn: 7 * DAYS,
    // How stale a session may get before the row's expiry is pushed back. The
    // gap between this and `expiresIn` is what lets a session be extended
    // without writing to the table on every request.
    updateAge: 1 * DAYS,
    cookieCache: {
      // Without this, resolving a session reads the session table — and
      // `apps/server` resolves one on every tRPC call, so a page issuing four
      // queries paid for four lookups of the same row. The cached copy is
      // signed with the same secret, so the server can trust it without asking
      // the database.
      enabled: true,
      // Also the window a revoked session keeps working in: nothing reads the
      // table while the cached copy is valid, so `revokeSessionsOnPasswordReset`
      // above takes up to this long to bite. Five minutes because that is
      // already how often the web app re-reads its own session — the staleTime
      // in apps/web/src/features/auth/api/session.ts — and that read is what
      // refreshes this cookie.
      maxAge: 5 * MINUTES,
      // Signed rather than encrypted, and the smallest of the three: what it
      // carries is the reader's own name and address, which their browser
      // already shows them. Switch to 'jwe' the day a session holds something
      // its owner should not read.
      strategy: 'compact',
    },
  },
  emailVerification: {
    // Wired but dormant: flip both flags above and below to require it.
    sendOnSignUp: false,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: 'Verify your email address',
        body: `Confirm your address by opening ${url}`,
      });
    },
  },
  rateLimit: {
    // Better Auth only turns this on in production; forced on everywhere so
    // the 429 path is exercised in dev rather than discovered in production.
    enabled: true,
    // Rows rather than a process-local Map: the counters survive a restart and
    // stay correct if the server is ever replicated. The price is one write
    // per /api/auth/* request.
    storage: 'database',
    // Paths are relative to basePath — Better Auth strips /api/auth before
    // matching. Both loosen its 3-per-10s default, which punishes a typo.
    customRules: {
      '/sign-in/email': { window: 60, max: 10 },
      '/sign-up/email': { window: 60, max: 5 },
      // Each call inserts a user row, so it is a sign-up in disguise — same
      // budget as one.
      '/sign-in/anonymous': { window: 60, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === 'production',
    // `lax` is right whenever the browser counts the web app and the API as one
    // site — which includes app.example.com talking to api.example.com, and is
    // why the split ports in dev need nothing. It is wrong, and silently so,
    // when they are genuinely different sites: `lax` withholds the cookie from
    // every fetch, so the API reads an anonymous request and the visitor is
    // signed out on arrival with nothing in the log to say why.
    defaultCookieAttributes: {
      sameSite: env.AUTH_COOKIE_SAME_SITE,
      // Browsers drop a SameSite=None cookie that is not also Secure, so the
      // two travel together; in production useSecureCookies has already said as
      // much.
      ...(env.AUTH_COOKIE_SAME_SITE === 'none' ? { secure: true } : {}),
    },
    ipAddress: {
      // Rate limit counters are keyed by IP, and this is the only place the IP
      // is read from — naming it replaces the `x-forwarded-for` default rather
      // than adding to it, which is the point: the transport has already
      // decided which entry of that chain is the caller, and a second source
      // would just be the forgeable one back again.
      //
      // The cost of getting this wrong is silent. Better Auth skips rate
      // limiting entirely for a request it cannot place an address on — no
      // error, no log, a limiter that reports nothing because it never ran — so
      // the header has to be set on every request, not on the ones that look
      // like they need it.
      ipAddressHeaders: [CLIENT_IP_HEADER],
    },
  },
});
