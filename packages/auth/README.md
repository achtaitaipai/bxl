# @repo/auth

Authentication built on [Better Auth](https://better-auth.com), storing its data
through `@repo/db` with the Drizzle adapter.

**Google, and nothing else.** There is one button, and it signs in and opens an
account indifferently — Better Auth decides which of the two happened and says
so by sending a new account to `/welcome` instead of home. There is no password
anywhere in this package, which is the point: a password nobody can reset needs
a mailer, and a mailer was the one piece this project did not want to own before
going live. Recovering an account is Google's problem now, and the address it
returns arrives already verified.

**And the address is all that is asked for.** Better Auth's default scopes for
this provider are `email profile openid`; `auth.ts` turns the defaults off with
`disableDefaultScope` and asks for `openid email` instead. `openid` is what
makes Google return an id token, and the id token is the only thing the provider
reads; `email` is the account key. `profile` would buy a display name and a
picture URL, and this package writes neither — see **The name an account is born
with** below, and `avatarSeed` for the face. A consent screen should list what
crosses the boundary and nothing else.

The guest session is what keeps a single provider from being a locked door:
anyone can draw and publish without an account at all, and keeps everything they
drew when they later open one. See **Guests** below.

## Exports

| Import              | Runs in | Contains                                                                                                                      |
| ------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `@repo/auth`        | Node    | `auth`, `transferGuestContent`, `randomName` and `resolveGuestName` (for their tests alone), and the `Session` / `User` types |
| `@repo/auth/client` | Browser | `authClient`, `signIn` / `signOut` / `useSession` / `getSession`, and the `Session` / `User` types                            |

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
`temp@<uuid>.com` address and a name like « Sleepy Guest ». Nothing else
distinguishes it: `protectedProcedure` narrows a guest's session like any other,
so a guest draws, publishes and likes exactly as a signed-up reader does.

That name comes from `@repo/i18n` (`auth.guest.name`) like every other string a
reader sees, through a translator bound to the default locale rather than to the
request's: it is written to `user.name`, and that row is what everyone reads the
byline from — one visitor's `Accept-Language` does not get to word it for the
rest. Selecting the guest in a spec goes through the same key.

The adjective in front is one of `NAME_ADJECTIVES`, picked by `resolveGuestName`
among the ones no address holds yet. It used to be « Guest » alone, numbered on
every collision — and `Guest 312` read as a count of something while counting
nothing, since the numbers are freed when a guest signs up and handed out again.
Sixty-four adjectives is sixty-four guests at once before a number comes back;
guests are only ever deleted by signing up, so that is the figure to watch, and
a longer list is the lever.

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

In `apps/web`, `/sign-in` carves out guests in `beforeLoad` (a live session
normally redirects away, and signing in _from_ a guest session is the whole
mechanism), and the header menu offers them « Create an account » — pointing at
that same page, since it is the only door there is. There is no second
« continue as a guest » button once a guest has one: the endpoint answers a
second anonymous sign-in with a 400, so the page hides it from them.

## The name an account is born with

Google is never asked for a display name, and would not be believed if it sent
one. Writing it to `user.name` would put civil names on every byline by default,
on a site where everyone has always chosen what they are called — so
`src/random-name.ts` draws a pseudonym instead (« Cobalt Newt »), and the sign-up
hook writes that, unconditionally. The hook is the rule; the narrowed scope is
what stops the site from collecting a name it was always going to discard.

Two consequences worth knowing:

- **`resolveName` has one answer to a collision: number it.** It used to have
  two — a guest was numbered, somebody signing up was refused in the field,
  because the name was theirs and they could type another. Nobody types a name
  at creation any more, so there is nothing to refuse. The refusal moved to
  `updateProfile` in `@repo/api`, where a rename is a name somebody just chose
  and a `CONFLICT` is a sentence they can act on. A guest reaches the
  numbering only once every adjective is held — see **Guests** above.
- **`/welcome` is an offer, not a gate.** A new account lands there through
  `newUserCallbackURL` and can rename itself with the profile form it already
  has. Skipping is a real answer, because « Cobalt Newt » is a name rather than
  a placeholder — which is exactly why the list is drawn from and not derived.

The word lists are short and hand-picked, unlike the vendored thousands
`apps/web/src/features/sprite/random-title.ts` uses for drawings. Sixty-four
nouns is a list one person can read to the end, and it has been read: nothing in
it doubles as an insult, because the pairing is somebody's name for as long as
they keep it. `packages/api/tests/random-name.test.ts` walks all four thousand
pairs and proves each one folds to a legal, numberable address.

## Roles, and the closed door

Two columns beyond what Better Auth ships with, both declared as
`user.additionalFields` in `auth.ts` and both `input: false` — nothing a
sign-up sends can name itself either of them:

| Field      | What it holds                        | Who writes it                         |
| ---------- | ------------------------------------ | ------------------------------------- |
| `role`     | `member` or `moderator`              | `pnpm moderator <email>`, and only it |
| `bannedAt` | when the account was closed, or null | `@repo/api`'s `moderation.banUser`    |

`additionalFields` rather than a column added by hand to
`packages/db/src/schema/auth.ts`, which `pnpm auth:generate` overwrites — and
rather than `user_profile`, where the avatar and the links live: those two are a
foreign key and a second table, these two are scalars, and a scalar is what
`additionalFields` is the right answer for.

`role` is `returned` and so travels in the session; `bannedAt` is
`returned: false` and so does not. The second is deliberate and shows up in the
types: `session.user.bannedAt` does not exist, which is the type saying out loud
that a ban is only ever read from the table.

`src/client.ts` mirrors the first half with `inferAdditionalFields`, declared by
hand rather than inferred from `typeof auth` — the inferred form would put
`#auth` in a type position in the browser entry, which is the one import that
file may not have.

### The refusal

`databaseHooks.session.create.before` reads `user.banned_at` and throws an
`APIError`. Every door ends in one `createSession` — Google, the suite's own
provider, the anonymous plugin — so a refusal written once covers the door that
has not been built yet. It fires when a session is _made_, not on every request:
`getSession` still answers from the cookie.

**A throw and not a `return false`.** Both refuse the row, but Better Auth reads
a `false` as « the session could not be made » and lands the browser on
`/sign-in?error=unable_to_create_session`, which names an internal failure. An
`APIError` carrying a `code` is caught by the OAuth callback instead and
redirected to `onAPIError.errorURL` with that code in the query — which is a
sentence `/sign-in` can actually say. The code is `BANNED_SIGN_IN_ERROR` in
`@repo/contract/moderation`, and `packages/e2e/tests/moderation-sign-in.spec.ts`
is what proves the redirect really happens: no unit test can.

### What the cookie cache costs

`session.cookieCache` is five minutes, and nothing reads the `session` or `user`
table while a valid signed copy exists. So both directions are stale for that
long, and the app is built around it rather than against it:

| In that window                 | What happens                                                                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A role just granted            | The controls appear on the next sign-in, not the next reload. `pnpm moderator` then sign in again — which is the instruction a first moderator gets                                   |
| A role just revoked            | They still _see_ banned rows; every moderation write is refused, `moderatorProcedure` reading the table                                                                               |
| An account just closed         | Its browser is still signed in. Its sessions are gone from the table, so it stops on the next cookie refresh                                                                          |
| That account writing meanwhile | Rows nobody can see: the read rule hides everything it authors. Its likes announce nothing either — `insertNotification` reads the row back through a query that drops a banned actor |

The same window this README already documents for `revokeSessionsOnPasswordReset`;
inherited, not new.

### Guest bans are weak, by nature

`/sign-in/anonymous` mints a fresh `user` row every time, so a banned guest opens
a new one. The ban that bites is the one on an account. Nothing about that is
worth pretending otherwise — and a guest cannot be a moderator in any way that
lasts either, `expiresIn` being seven days.

A guest whose session dies is unreachable for good, which the section above
already says. Closing an account is a case of that: the row survives, everything
it drew survives, and unbanning gives all of it back.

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

**`strict` is not an option, and the reason is the guest upgrade.** The anonymous
plugin links a guest to their new account from a hook on the OAuth callback, and
it finds the guest by reading their session cookie off that request — a request
the browser makes on its way back from Google, as a top-level navigation from
another origin. `lax` sends the cookie on exactly that; `strict` withholds it.
Nothing would error: the callback would simply see no guest, open a fresh
account, and the sprites drawn as a guest would be cascaded away with the guest.
`guest-upgrade.spec.ts` is what would notice.

## In the web app

The browser reads its session from Better Auth directly, not through tRPC: there
is no `session` procedure to call. `apps/web/src/features/auth/api/session.ts`
wraps `authClient.getSession()` in a single TanStack Query entry,
so the `beforeLoad` guards and the components read one cache. Guarded pages go
under `src/app/routes/_authenticated/`, whose layout route redirects to
`/sign-in?redirect=…` when there is no session.

Signing in is the one flow that does not come back through this cache on its
own. `signIn.social` ends in a full-page navigation to Google, so there is no
`onSuccess` in the tab that started it — the page landed on afterwards is a cold
boot of the app, which reads the session for the first time anyway. Only the
guest button and sign-out call `invalidateSession(queryClient)`.

One thing does not survive that round trip: the way back a page carries on its
history entry, which `useBackTo` explains. `features/auth/api/pending-back-to.ts`
parks it in `sessionStorage` before the redirect and puts it back on the entry
the browser lands on. The like somebody clicked needs none of that — it rides in
`?like=` inside `?redirect=`, which is what the address was for.

Both the tRPC client and the auth client send `credentials: 'include'`; the
server's CORS `origin` and Better Auth's `trustedOrigins` both come from
`CORS_ORIGIN`, so the cross-origin dev setup works without extra configuration.

## Environment

`BETTER_AUTH_SECRET` is required and has no fallback — a default would silently
ship to production. Generate one with `openssl rand -base64 32`.

`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are required for the same reason
and with the same lack of a default: a server that boots without them is one
nobody can sign into, and finding that out from a redirect loop is worse than
finding it out from a refused boot. The authorised redirect URI registered with
Google is `${PUBLIC_SERVER_URL}/api/auth/callback/google`, one per environment —
so `PUBLIC_SERVER_URL` has to be an address a browser can reach, not an origin
internal to the cluster.

`baseURL` comes from `PUBLIC_SERVER_URL` and `trustedOrigins` from
`CORS_ORIGIN`, so there is no separate auth URL to keep in sync. `CORS_ORIGIN`
carries more weight than it used to: every `callbackURL` is validated against
`trustedOrigins`, and `onAPIError.errorURL` points into the web app so that a
cancelled sign-in lands on `/sign-in` rather than on Better Auth's own page at
the API's origin.

`E2E_OAUTH_ISSUER_URL` is the last one, and it is unset everywhere but
`pnpm test:e2e`. Google's token endpoint is hardcoded inside Better Auth — a
provider's `authorizationEndpoint` can be pointed at localhost, its token
exchange cannot — so a suite that drives the real button drives a real provider
of its own instead; see `packages/e2e/src/oidc-server.ts`. Its presence is what
mounts a second provider, and `@repo/env/server` refuses to boot with it set
unless `NODE_ENV=test`. Stated that way round on purpose: a rule that only fired
on `production` would leave the door open on any deployment that never set the
variable at all, which is every deployment that starts the bundle outside the
image.

Who the caller is comes in on a header, not from the environment — see below.

## Rate limiting

Every `/api/auth/*` route is rate limited. Two defaults are overridden:

- **Enabled everywhere**, not only in production. The 429 is part of the
  behaviour, so it should be exercised while developing rather than discovered
  on the day it fires.
- **Stored in the database** (`storage: 'database'`), in the `rate_limit` table.
  Counters survive a restart and stay correct if the server is ever replicated,
  at the cost of one write per auth request. Switching back to `'memory'` is a
  one-word change, but the table then stops being generated.

On top of Better Auth's global 100 requests per 10 seconds, `customRules` widens
three paths from its own default of 3 per 10 seconds, which punishes somebody
who clicked twice: the outbound `/sign-in/social`, the returning `/callback/*`,
and `/sign-in/anonymous`. The last two are generous on purpose — the counter is
keyed by IP, and an office or a classroom behind one address should not lock
itself out halfway through a redirect, or five guests into the one thing the
site invites people to do without an account.

Two things about the keys:

- **They are relative to the base path.** Better Auth strips `/api/auth` before
  matching, so the key is `'/sign-in/social'`.
- **They match by exact equality or by `*`, never as a route pattern.**
  `'/callback/:id'` looks right, matches nothing, and leaves the return leg on
  the strict default with no error and no log to say so. The key is
  `'/callback/*'`.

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

There are none, and there is no transport waiting to be filled in.

The two that existed — a password reset and an address verification — went with
the passwords. Google returns `email_verified`, so `user.emailVerified` arrives
true on its own, and an account is recovered by recovering the Google account
behind it. `user.email` is still stored, and still unique; it is what the header
names the account menu after, and what makes the seed idempotent. Nothing sends
to it.

The day a genuinely transactional mail is wanted — an account closed, a drawing
taken down — a transport has to be chosen and this section rewritten. Better a
gap than a stub that looks like a feature.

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
