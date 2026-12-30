import { db } from '@repo/db';
import { env } from '@repo/env/server';
import { createTranslator, DEFAULT_LOCALE } from '@repo/i18n';
import {
  BANNED_SIGN_IN_ERROR,
  USER_ROLE_MEMBER,
} from '@repo/contract/moderation';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { user } from '@repo/db/schema';
import { eq } from 'drizzle-orm';
import { anonymous } from 'better-auth/plugins/anonymous';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import { authLogger } from '#auth-logger';
import { transferGuestContent } from '#link-account';
import { createProfile, resolveGuestName, resolveName } from '#profile';
import { randomName } from '#random-name';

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
 * The provider id the suite signs in through.
 *
 * Not exported, and repeated once: `packages/e2e/src/config.ts` hands the same
 * string to the browser as `PUBLIC_E2E_OAUTH_PROVIDER`. The two could share a
 * constant only through a package `@repo/e2e` deliberately does not depend on —
 * it drives the app over HTTP and takes `@repo/i18n` and `@repo/env` and nothing
 * else — so the coupling is written down at both ends instead. Naming a provider
 * the server never mounted comes back as a 404 from `/sign-in/oauth2`.
 */
const E2E_OAUTH_PROVIDER_ID = 'e2e';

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
  // rejects its requests as cross-origin. It is also what every `callbackURL`
  // is checked against, so the `/welcome` a new account lands on depends on
  // this entry as much as the tRPC calls do.
  trustedOrigins: [env.CORS_ORIGIN],
  socialProviders: {
    // The only door. Google alone is a single point of failure — no Google
    // account, no account here — and the guest session is what keeps that from
    // being a locked door: anyone can draw without signing in at all. A second
    // provider is one block like this one, the day it is wanted.
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      // What the consent screen actually asks for, and it asks for one thing.
      //
      // Better Auth's default for this provider is `email profile openid`, and
      // `scope` only ever *adds* to that — taking one away means turning the
      // defaults off first, which is all `disableDefaultScope` does.
      //
      // `openid` is what makes Google return an id token at all, and the id
      // token is the only thing the provider's `getUserInfo` reads. `email` is
      // the account key: a returning reader is looked up by address, and a
      // callback without one is refused as `email_not_found`. `profile` bought
      // a display name and a picture URL, and this app writes neither — the
      // sign-up hook below draws its own name, and the face comes from
      // `avatarSeed` in `#profile`. Asking for them anyway would put two things
      // on the consent screen that never cross the boundary.
      disableDefaultScope: true,
      scope: ['openid', 'email'],
    },
  },
  // Where Better Auth sends a browser it cannot finish a sign-in for.
  //
  // Its default is `${baseURL}/error`, which is a page of its own on the *API*
  // origin — so somebody who presses « Cancel » on Google's consent screen would
  // land on an unstyled page at api.example.com with no way back to the site.
  // And `errorCallbackURL` does not cover it: a provider that refuses redirects
  // to the callback with `?error=` and no code, which is read before the state
  // holding that URL has been parsed.
  //
  // So this is the one that catches a cancelled sign-in, and it points at the
  // page the reader started on. `/sign-in` reads the `?error=` Better Auth
  // appends and words it — see `auth.signIn.googleFailed`.
  onAPIError: { errorURL: `${env.CORS_ORIGIN}/sign-in` },
  plugins: [
    anonymous({
      // No `generateName`: whatever it returned, the sign-up hook below would
      // overwrite — a guest's name depends on which ones are already held, and
      // that is a question for the database the hook already asks. The
      // plugin's own « Anonymous » is dropped there too.
      //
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
    // The suite's stand-in for Google, and only ever that. It exists because
    // better-auth hardcodes Google's token endpoint — a provider's
    // `authorizationEndpoint` can be pointed at localhost, its token exchange
    // cannot — so a suite that drives the real button has to drive a real
    // provider of its own. See `packages/e2e/src/oidc-server.ts`.
    //
    // Mounted off the presence of an address rather than off `NODE_ENV`, so
    // there is no flag to misread: no issuer, no provider, no endpoint. And
    // `@repo/env/server` refuses the two together in production outright.
    //
    // What it buys is that everything past the click is the one code path —
    // `/callback/:id`, the guest linking, the hook that draws a name, the
    // redirect to `/welcome`. Only the name of the provider differs.
    //
    // The scopes match Google's above, but the stub still answers `/userinfo`
    // with a name: this plugin refuses a profile that has none — the callback
    // redirects with `name_is_missing` — where the Google provider falls back
    // to an empty string and lets the hook fill it in. So the name is there for
    // the plugin's sake, and every spec that reads a byline is proving it was
    // thrown away.
    ...(env.E2E_OAUTH_ISSUER_URL
      ? [
          genericOAuth({
            config: [
              {
                providerId: E2E_OAUTH_PROVIDER_ID,
                clientId: 'e2e',
                clientSecret: 'e2e',
                authorizationUrl: `${env.E2E_OAUTH_ISSUER_URL}/authorize`,
                tokenUrl: `${env.E2E_OAUTH_ISSUER_URL}/token`,
                userInfoUrl: `${env.E2E_OAUTH_ISSUER_URL}/userinfo`,
                scopes: ['openid', 'email'],
              },
            ],
          }),
        ]
      : []),
  ],
  databaseHooks: {
    user: {
      create: {
        /**
         * The name is the identity here, so uniqueness is settled before the
         * row is written — `before` can still amend, `after` could only
         * apologise. A name that is taken is numbered; see `resolveName`. A
         * guest's is picked among the free ones first, so it rarely is; see
         * `resolveGuestName`.
         *
         * This is also where the **name an account is born under** is drawn,
         * on the `randomName()` line below. Nothing a provider offers is
         * written: putting a civil name on every byline is not a decision this
         * site has ever made, and the account gets a pseudonym instead — see
         * `randomName` in `#random-name`, which is in this package and not in
         * `@repo/contract` for a reason it states. `/welcome` is where somebody
         * trades it for a name of their own.
         *
         * Google is no longer even asked for one — the scopes above stop at
         * `openid email` — so what arrives in `data.name` is the empty string
         * the callback falls back to. The overwrite stays unconditional
         * regardless: it is what makes the rule hold for the provider that has
         * not been mounted yet.
         *
         * Returning `{ data }` is how Better Auth takes an amended row: the
         * name that comes back is the one written, and the one `after` folds
         * into an address a moment later.
         */
        before: async (data) => ({
          data: {
            ...data,
            // The anonymous plugin sets `isAnonymous` on the row it is about to
            // write, and it is the whole difference between the two: a guest
            // is an adjective in front of the wording all guests share, so
            // « Sleepy Guest » still reads as a guest, where an account gets
            // two words of its own.
            name: (data as { isAnonymous?: boolean }).isAnonymous
              ? await resolveGuestName({ t })
              : await resolveName({ name: randomName(), t }),
          },
        }),
        // Every door into the `user` table comes through here — Google, the
        // anonymous plugin, and whatever provider is added next — which is the
        // point: a profile minted at one of them and not the others would leave
        // bylines pointing at a page that 404s.
        //
        // `after` rather than `before` for this half: the row the profile hangs
        // off has to exist first. Nothing here is caught, so a sign-up whose
        // profile cannot be written fails loudly instead of leaving an account
        // nobody can reach.
        after: (created) =>
          createProfile({ userId: created.id, name: created.name, t }),
      },
    },
    session: {
      create: {
        /**
         * The door a closed account is turned away at.
         *
         * Here rather than beside any one provider, because every way in ends
         * in one `createSession` — Google, the suite's own, the anonymous
         * plugin, and whatever is mounted next. A refusal written once covers
         * the door that has not been built yet.
         *
         * **A throw and not a `return false`.** Both refuse the row, and Better
         * Auth reads the second as « the session could not be made »: the
         * browser lands on `/sign-in?error=unable_to_create_session`, which
         * names an internal failure and would be worded as one. An `APIError`
         * carrying a `code` is caught by the OAuth callback instead and
         * redirected to `onAPIError.errorURL` with that code in the query,
         * which is a sentence `/sign-in` can actually say — see
         * `BANNED_SIGN_IN_ERROR`.
         *
         * One read per sign-in, not per request. This fires when a session is
         * *made*, which happens once; `getSession` is what runs on every tRPC
         * call, and it still answers from the cookie.
         *
         * What it does not cover is the session somebody already holds. That is
         * `@repo/api`'s half — `setUserBan` deletes those rows — and it takes up
         * to `session.cookieCache.maxAge` to bite, for the reason stated there.
         */
        before: async (data) => {
          const [row] = await db
            .select({ bannedAt: user.bannedAt })
            .from(user)
            .where(eq(user.id, data.userId))
            .limit(1);

          if (row?.bannedAt) {
            throw new APIError('FORBIDDEN', {
              code: BANNED_SIGN_IN_ERROR,
              // Worded from the default locale like the guest's name above,
              // and for a weaker version of the same reason: this travels in a
              // redirect rather than in a response the request's own
              // `Accept-Language` reached.
              message: t('auth.signIn.banned'),
            });
          }
        },
      },
    },
  },
  /**
   * The two columns this app adds to `user`, and the reason they are here
   * rather than on `user_profile` beside the handle and the bio.
   *
   * `packages/db/src/schema/auth.ts` is written by `better-auth generate` and
   * overwritten by every run of it, so a column added there survives exactly
   * until the next `pnpm auth:generate`. `additionalFields` is Better Auth's
   * answer to that, and it is the right one for a scalar — which both of these
   * are, unlike the avatar's foreign key that sent the profile to a table of
   * its own.
   *
   * What it buys is that both arrive in `session.user` with no join, on every
   * request, for nothing. What it costs is `session.cookieCache`: five minutes
   * in which nothing reads the table, so a role granted takes up to five
   * minutes to be usable and a role taken back up to five minutes to stop
   * working. The same window this package already documents for a revoked
   * session — inherited rather than new. `moderatorProcedure` in `@repo/api`
   * closes it where it matters, by reading the row for a *write* and trusting
   * the session only for what is *shown*.
   */
  user: {
    additionalFields: {
      /**
       * `input: false` is the half that carries the weight: without it, the
       * payload of a sign-up could name itself a moderator. Nothing over HTTP
       * writes this column at all — `pnpm moderator <email>` does, and only it.
       */
      role: {
        type: 'string',
        defaultValue: USER_ROLE_MEMBER,
        input: false,
        required: false,
      },
      /**
       * When the account was closed, or null. Reversible and unattributed on
       * purpose: what a moderator needs back is « is this account open », and a
       * name beside the date would be a register this app has not decided to
       * keep.
       *
       * `returned: false` because the browser has nothing to do with it — a
       * banned account has no session to read it from — and everything marked
       * returned rides in the session cookie.
       */
      bannedAt: {
        type: 'date',
        input: false,
        required: false,
        returned: false,
      },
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
      // table while the cached copy is valid, so a session revoked anywhere —
      // by a sign-out on another device, or by a row deleted by hand — takes up
      // to this long to stop working. Five minutes because that is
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
  rateLimit: {
    // Better Auth only turns this on in production; forced on everywhere so
    // the 429 path is exercised in dev rather than discovered in production.
    enabled: true,
    // Rows rather than a process-local Map: the counters survive a restart and
    // stay correct if the server is ever replicated. The price is one write
    // per /api/auth/* request.
    storage: 'database',
    // Paths are relative to basePath — Better Auth strips /api/auth before
    // matching. All three loosen its 3-per-10s default, which punishes somebody
    // who clicked twice.
    //
    // A key is matched by **exact equality, or by `*`** — never as a route
    // pattern. `/callback/:id` would look right, match nothing, and leave the
    // return leg on the strict default with no error and no log to say so.
    customRules: {
      // The outbound leg: one verification row written, one URL answered.
      '/sign-in/social': { window: 60, max: 10 },
      // The return leg, and the generous one on purpose. It is one request per
      // real sign-in, and the counter is keyed by IP — an office or a school
      // behind a single address would otherwise lock itself out at the one
      // moment it cannot retry, halfway through somebody else's redirect.
      '/callback/*': { window: 60, max: 20 },
      // Each call inserts a user row, so it is a sign-up in disguise — which is
      // the argument for keeping it bounded, not for keeping it at five. This
      // is the front door: drawing without an account is the first thing the
      // site offers, and the counter is keyed by IP, so five a minute is five
      // people in an office or a classroom before the sixth is turned away from
      // the one thing they were invited to do. Same reasoning as the callback
      // above, and above its number: this is the only one of the three a burst
      // of *first-time* readers arrives at, so it is the one where a shared
      // address is worth the extra headroom.
      '/sign-in/anonymous': { window: 60, max: 30 },
      // The suite's provider answers on two paths of its own — `genericOAuth`
      // mounts `/sign-in/oauth2` and `/oauth2/callback/:id`, not the two above —
      // and they are mounted only when it is. Without a rule of their own they
      // fall to Better Auth's default of three in ten seconds, which a suite
      // that opens half a dozen accounts in a minute spends before it is
      // halfway through. Wider than the real doors because there is nothing
      // behind these to protect.
      ...(env.E2E_OAUTH_ISSUER_URL
        ? {
            '/sign-in/oauth2': { window: 60, max: 60 },
            '/oauth2/callback/*': { window: 60, max: 60 },
            // One read per page load, against a default of a hundred that only
            // starts over after ten quiet seconds — which a suite never leaves
            // it. Every spec past the hundredth load would be refused its
            // session, wherever that lands.
            '/get-session': { window: 60, max: 1000 },
          }
        : {}),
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
