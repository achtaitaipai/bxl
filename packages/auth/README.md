# @repo/auth

Authentication built on [Better Auth](https://better-auth.com), storing its data
through `@repo/db` with the Drizzle adapter. Email and password only for now.

## Exports

| Import              | Runs in | Contains                                                                                                        |
| ------------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| `@repo/auth`        | Node    | `auth`, `sendEmail`, `transferGuestContent` (for its test alone — see Guests), and the `Session` / `User` types |
| `@repo/auth/client` | Browser | `authClient`, `signIn` / `signUp` / `signOut` / `useSession` / `getSession`, and the `Session` / `User` types   |

The two entries are deliberately separate: `src/client.ts` must never import
`#auth`, or the server runtime (`@repo/db`, `@libsql/client`) would end up in the browser
bundle. They live in one package so that adding a plugin — which requires a
matching client plugin — makes the pairing obvious.

## How it is mounted

`apps/server` owns the HTTP surface:

```ts
app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));
```

and resolves the session before handing it to tRPC, so `@repo/api` never imports
the auth runtime:

```ts
const session = await auth.api.getSession({ headers });
return createTRPCContext({ headers, session });
```

In `@repo/api`, `publicProcedure` sees `ctx.session` as `Session | null`, while
`protectedProcedure` rejects with `UNAUTHORIZED` and narrows it to non-null — both
are defined in `packages/api/src/lib/trpc.ts`, and the sprite router is where the
narrowing pays off (`ctx.session.user.id` without a null check).

That `getSession` runs on **every** tRPC request, which is why
`session.cookieCache` is on. Better Auth signs a copy of the session into a
second cookie and reads it back instead of the table: measured over ten
authenticated requests, ten `select … from "session"` become none. The cost is
that nothing consults the table while the copy is valid, so
`revokeSessionsOnPasswordReset` takes up to `maxAge` — five minutes — to bite.
Shorten it if that window matters more than the reads; the web app re-reads its
own session on the same cadence, and that read is what refreshes the cookie.

## Guests

The `anonymous` plugin is on, so « continue as a guest » opens a real session
against a real `user` row — one with `is_anonymous` set, a generated
`temp@<uuid>.com` address and the name « Guest ». Nothing else distinguishes it:
`protectedProcedure` narrows a guest's session like any other, so a guest draws,
publishes and likes exactly as a signed-up reader does.

That name comes from `@repo/i18n` (`auth.guest.name`) like every other string a
reader sees, through a translator bound to the default locale rather than to the
request's: it is written to `user.name`, and that row is what everyone reads the
byline from — one visitor's `Accept-Language` does not get to word it for the
rest. Selecting the guest in a spec goes through the same key.

**The session cookie is the only thing tying a browser to its guest.** No
fingerprint, no address — `session.ip_address` and `session.user_agent` are
metadata, and the IP is read for rate-limit counters alone. A cleared cookie, a
private window closed, or the seven days of `expiresIn` and the guest is
unreachable for good.

When that guest signs up or signs in for real, the plugin retires the anonymous
user: the request still carries its cookie, so Better Auth pairs the old session
with the new one, calls `onLinkAccount`, and then deletes the row. Everything
still pointing at it goes with it — `sprite.author_id`, `sprite_like.user_id`
and both of `notification`'s two user columns all cascade.

`src/link-account.ts` is what runs in that window. It re-points the guest's
sprites, likes and notifications at the new account, inside one transaction, and it is the one
piece of business logic that cannot live in `@repo/api`: that package sits above
this one in the dependency graph, so it talks to `@repo/db` directly.

Two rules it inherits from `packages/api/src/features/sprite/service.ts`, which
owns those tables:

- **`sprite.like_count` is a cache of the `spriteLike` rows.** A like both
  accounts held becomes one row, so the counter comes down by one — and a like
  merely left behind would have been deleted by the cascade with no counter
  moving at all, which is the drift this closes.
- **Neither the slug nor `updated_at` moves.** A slug is an address already
  shared, and changing hands is not an edit.

The notifications move for the same reason the likes do, and in both directions:
what was announced _about_ the guest's sprites belongs to whoever owns those
sprites now, and what the guest _did_ to somebody else's is still a thing that
happened — the like itself has just been re-pointed, so letting the cascade take
the line that announced it would leave an author a vote they were never told
about. Two passes run before the move, each removing a row the move could not
produce: one that would end up addressed to its own actor (the guest liked a
sprite belonging to the very account they are becoming), and one that would
collide with `notification_like_unique` (both sides had liked the same sprite).
The second is read off the notification table rather than reused from the
duplicate-like pass above it, because a notification outlives the like it
announced.

It throws rather than swallows. A sign-up that fails loudly leaves the anonymous
user alive and its content reachable; one that half-transferred would not.

**What that failure costs is the address, not the sprites.** `onLinkAccount` is
an _after_ hook: the account and its session already exist by the time it runs,
so a throw returns an error to a browser that still holds its guest cookie — the
sprites are still there, still the guest's. The new row survives too, though, and
the plugin's matcher only fires while the caller's session is anonymous: signing
in as that half-made account later would come from a session that is no longer a
guest's, so nothing would re-run the transfer. The way out is to sign up again
with another address, from the same guest session. Worth knowing before adding a
step to this hook that can fail on ordinary input rather than on a database that
is down.

`packages/api/tests/guest-link.test.ts` pins what it moves — that suite being the
only tier with a database behind it — and
`packages/e2e/tests/guest-upgrade.spec.ts` proves Better Auth actually calls it.

In `apps/web`, `/sign-in` and `/sign-up` both carve out guests in `beforeLoad`
(a live session normally redirects away, and signing up _from_ a guest session is
the whole mechanism), and the header menu offers them « Create an account ». There
is no second « continue as a guest » button once a guest has one — the endpoint
answers a second anonymous sign-in with a 400.

## Cookies across sites

`AUTH_COOKIE_SAME_SITE` is `lax`, and stays `lax` for almost every deployment:
the browser counts `app.example.com` and `api.example.com` as one site, and the
split ports in dev are one origin's worth of difference. It only has to change
when the web app and the API sit on genuinely different registrable domains,
where `lax` withholds the session cookie from every `fetch` — the API then reads
an anonymous request, the visitor is bounced to `/sign-in`, and nothing in the
log says why. That topology wants `none`, which browsers only honour on HTTPS;
the config sets `secure` alongside it for you.

It is a variable rather than something derived from `CORS_ORIGIN` and
`PUBLIC_SERVER_URL` because deciding "same site" from two URLs needs the public
suffix list — `foo.github.io` and `bar.github.io` are different sites — and a
wrong guess here signs everyone out.

## In the web app

The browser reads its session from Better Auth directly, not through tRPC: there
is no `session` procedure to call. `apps/web/src/features/auth/api/session.ts`
wraps `authClient.getSession()` in a single TanStack Query entry,
so the `beforeLoad` guards and the components read one cache. Guarded pages go
under `src/app/routes/_authenticated/`, whose layout route redirects to
`/sign-in?redirect=…` when there is no session. After any sign-in, sign-up or
sign-out, call `invalidateSession(queryClient)` so guards and UI agree.

Both the tRPC client and the auth client send `credentials: 'include'`; the
server's CORS `origin` and Better Auth's `trustedOrigins` both come from
`CORS_ORIGIN`, so the cross-origin dev setup works without extra configuration.

## Environment

`BETTER_AUTH_SECRET` is required and has no fallback — a default would silently
ship to production. Generate one with `openssl rand -base64 32`. `baseURL` comes
from `PUBLIC_SERVER_URL` and `trustedOrigins` from `CORS_ORIGIN`, so there is no
separate auth URL to keep in sync. This package reads no other variable: who the
caller is comes in on a header, not from the environment — see below.

## Rate limiting

Every `/api/auth/*` route is rate limited. Two defaults are overridden:

- **Enabled everywhere**, not only in production. The 429 is part of the
  behaviour, so it should be exercised while developing rather than discovered
  on the day it fires.
- **Stored in the database** (`storage: 'database'`), in the `rate_limit` table.
  Counters survive a restart and stay correct if the server is ever replicated,
  at the cost of one write per auth request. Switching back to `'memory'` is a
  one-word change, but the table then stops being generated.

On top of Better Auth's global 100 requests per 10 seconds, `customRules` sets
sign-in to 10 per minute and sign-up to 5 per minute — its own default of 3 per
10 seconds punishes an ordinary typo. **Rule paths are relative to the base
path**: Better Auth strips `/api/auth` before matching, so the key is
`'/sign-in/email'`. Password-reset and verification-email routes keep their
built-in 3 per minute once those flows are switched on.

### Who the counters are keyed by

Better Auth only ever learns an address from a header — `auth.handler` takes a
`Request`, which has no socket behind it — and the header it reads by default is
`X-Forwarded-For`, whose leftmost entry is written by the caller. **Rate
limiting on a value the rate-limited party chooses is not rate limiting**: an
attacker varies one header and every attempt lands in a fresh bucket.

So the address is not read from the request as it arrived. `ipAddressHeaders`
names `CLIENT_IP_HEADER` — `x-client-ip`, exported from this package — and
nothing else, and whoever mounts the handler is responsible for putting the
address there. `apps/server` does it in the `/api/auth/*` route, overwriting any
inbound value, from the entry of `X-Forwarded-For` that `TRUSTED_PROXY_HOPS`
says its own proxies wrote. That variable is the thing to settle before
deploying, and `apps/server/README.md` is where it is explained.

Naming the header **replaces** the `x-forwarded-for` default rather than adding
to it, which is the point — a second source would just be the forgeable one
back again. It also means the header has to be set on every request, not on the
ones that look like they need it: Better Auth skips rate limiting entirely for a
request it cannot place an address on, with no error and no log. A limiter that
reports nothing because it never ran looks exactly like one that is working.

Note that `advanced.ipAddress.trustedProxies` — which reads like the answer to
all of this — does not exist in Better Auth 1.4.22. It type-checks, because the
option object is not checked for excess properties, and it does nothing.

The 429 body is Better Auth's own sentence with no error code, and the
retry delay rides on a non-standard `X-Retry-After` header. `apps/server` lists
that header in the CORS `exposeHeaders` so the browser can read it, and
`apps/web/src/features/auth/api/auth-error.ts` turns the status into wording
from `@repo/i18n`.

## Emails

`src/email.ts` is a mock transport: it logs instead of sending. Every mail goes
through `sendEmail`, so switching to a real provider (Resend, Postmark, SES) is a
change to that one function.

It writes through `@repo/logger`, so the line carries the request that triggered
it. Recipient and subject come out at `info`; the body — which holds the
verification link — only at `debug`, so a working link is not left sitting in a
production log.

Email verification is wired but dormant — `sendVerificationEmail` is defined
while `sendOnSignUp` and `requireEmailVerification` are both `false`. Flip them
once a real transport is in place.

## Logging

`src/auth-logger.ts` hands Better Auth the `@repo/logger` instance instead of
letting it write to the console in its own format. Its lines then look like
every other line, and — since its handler runs inside the store the request log
opened — carry the `requestId` of the request that produced them. An error
passed alongside the message comes out under `err`, with its stack.

Its own `level` is pinned to `debug` there, which sounds like a lot but is not:
Better Auth filters on that threshold _before_ the handler runs, so anything
higher would silently drop lines that `LOG_LEVEL` was asking for. `LOG_LEVEL` is
the single knob; Better Auth's default of `warn` would have been a second one.

## Changing the schema

The auth tables live in `@repo/db`, not here, so the whole project keeps a single
migrations folder. After changing the auth config (adding a plugin, an extra user
field...), regenerate and migrate:

```sh
pnpm auth:generate   # rewrites packages/db/src/schema/auth.ts
pnpm db:generate     # new SQL migration
pnpm db:migrate
```

`packages/db/src/schema/auth.ts` is generated — edit the Better Auth config
rather than the file, since the next `auth:generate` overwrites it. `pnpm format`
reformats it afterwards, which is only cosmetic.

CI re-runs both generators and fails on any diff, so the committed schema and the
config cannot drift apart. That check is only meaningful if the generator is
reproducible, which is why `@better-auth/cli` is an exact-versioned dependency:
an `npx` call would have left its own dependency tree — including the `prettier`
that formats the emitted file — floating outside `pnpm-lock.yaml`, so a patch
release upstream could move the generated schema under a check whose whole job is
to notice movement. Bump it deliberately, and commit the regenerated file with
the bump.

**The CLI is a devDependency of the workspace root, not of this package**, and
`pnpm auth:generate` is a plain root script rather than a turbo task. It reads
`--config packages/auth/src/auth.ts`, so it still loads the config object from
here — `#` imports and all, since subpath imports resolve from the file's own
package.

That distance is the point. The pinned 1.4 CLI wants `kysely@^0.28.5` where the
1.6 runtime wants `^0.29.4`, and pnpm keys a package's peer-resolved variant on
what is resolvable around it: with the CLI in this package's devDependencies,
`packages/auth` got a physical copy of `drizzle-orm@0.45.2` of its very own, and
`src/link-account.ts` type-checked its queries against a different one than
`@repo/db` built the tables with. The symptom is `SQL<unknown> is not assignable
to SQL<unknown>` over a private field, and it reads as nonsense until you notice
the two paths inside it. **Adding an import of `drizzle-orm` to a package that
also carries a Better Auth CLI is what brings it back** — the two are only
compatible while nothing here touches the ORM directly.

The price of the CLI is ~90 packages in the workspace, since it carries an
adapter for every database it can generate for. `@prisma/client` and
`better-sqlite3` are among them and both want a build script;
`pnpm-workspace.yaml` denies both in `allowBuilds` — nothing here loads them, and
an undecided build script fails `pnpm install --frozen-lockfile`.

**The CLI version cannot track `better-auth`.** The runtime is on 1.6.x while
`@better-auth/cli` has no stable release past 1.4.22 (1.5 is beta-only), and the
CLI depends on its own pinned `better-auth` rather than the workspace's. Plugin
tables still come out right — those travel in the config object the CLI loads
from `src/auth.ts` — but a column that 1.5 or 1.6 added to a _core_ table would
be invisible to the generator and to the CI drift check, while the runtime
expected it. As of `better-auth@1.6.26` the two agree, table for table. Re-check
that when bumping the runtime across a minor, and watch for a stable CLI on the
1.6 line.
