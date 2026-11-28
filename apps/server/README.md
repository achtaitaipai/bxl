# @repo/server

The HTTP transport. Hono on `@hono/node-server`, and nothing else: it opens the
port, applies the response headers and the limits every caller is held to,
mounts Better Auth and the tRPC router, and hands every request on. There is no
business logic here, that lives in `@repo/api`.

```sh
pnpm dev                             # from the repo root, starts every app
pnpm --filter @repo/server dev       # this app alone, tsx watch (.env included)
pnpm --filter @repo/server build     # tsdown → dist/index.mjs
pnpm --filter @repo/server start     # runs the built bundle
pnpm --filter @repo/server lint
pnpm --filter @repo/server check-types
```

## Surface

`src/index.ts` is the whole app, in the order the middleware runs.

| Route                   | Handled by                                             |
| ----------------------- | ------------------------------------------------------ |
| `/*`                    | `requestLog`, from `src/request-log.ts`                |
| `/s/*/og.png`           | `previewImageHeaders`, from `src/preview.ts`           |
| `/*`                    | `secureHeaders`, inline — see **Hardening** below      |
| `/*`                    | CORS, from `CORS_ORIGIN`, `credentials: true`          |
| `GET /health`           | `{ status: 'ok' }`, inline — liveness                  |
| `GET /ready`            | pings the database, `503` when it is gone              |
| `GET\|POST /api/auth/*` | `auth.handler` — Better Auth owns its base path        |
| `/s/*`                  | `previewRateLimit`, from `src/preview.ts`              |
| `GET /s/:slug`          | a link preview, from `src/preview.ts`                  |
| `GET /s/:slug/og.png`   | its picture, same file                                 |
| `GET /robots.txt`       | from `src/crawl.ts`, under `previewRateLimit`          |
| `GET /sitemap.xml`      | every published sprite's address, same file            |
| `/trpc/*`               | `trpcRateLimit`, `trpcBodyLimit`, `src/trpc-limits.ts` |
| `/trpc/*`               | `appRouter`, through `@hono/trpc-server`               |

### The link preview

The two `/s/` routes are the only thing here that does not answer JSON, and they
exist because nothing else can. `apps/web` is a bundle of static files: every
address under `/s/` gets the same prebuilt `index.html`, and the tags the router
writes for one drawing land in the DOM only once JavaScript has run — which
Slack, Discord, Twitter, Facebook and iMessage never do. So `deploy/caddy` sends
a sprite's address here **for crawler user-agents only**, and everyone else on
to the bundle. A person who reaches them under this server's own name is moved
on by a `<meta http-equiv="refresh">` and, failing that, by the one link in the
body.

That refresh is emitted only when the request did not already arrive under
`PUBLIC_WEB_URL`'s host, and the condition is the whole point of it. The proxy's
user-agent list matches on substrings, so `Pinterest`, `WhatsApp`, `Mastodon`
and `Bluesky` also match the in-app browser each of those companies ships —
under `baxel.art` the address the tag names is then the address the reader
already asked for, and a refresh is a reload loop rather than a way out. The
matcher excludes `Sec-Fetch-Mode: navigate` for the same reason; this is the
half that holds without it.

Four things about them are load-bearing:

- **They read with no session at all.** `getSpritePreview` hardcodes a reader
  with no id and no role, so a draft, a banned drawing and one by a closed
  account all answer `404` — the same `404` an address that never existed gets,
  because telling the three apart is exactly the leak that read avoids. No
  cookie is parsed on the way in, so there is no session to borrow either.
- **The document carries no script, no stylesheet and no image of its own.**
  That is what lets `default-src 'none'` below stay as strict as it was written
  rather than gaining an exception.
- **The picture is served under `baxel.art`, not `api.baxel.art`.** Same-origin
  with the page that names it, so it never meets the resource policy at all.
  `previewImageHeaders` relaxes that policy to `cross-origin` for the clients it
  does meet — the ones that hotlink a card's picture instead of proxying it. It
  is mounted **above** `secureHeaders` on purpose: a middleware's work after
  `await next()` runs outermost-last, so an exception set inside the route would
  be undone on the way back out.

- **They have a rate limit of their own.** These are the only addresses here
  that will do real work for anyone who asks, and drawing a picture is
  `deflateSync` at level 9 over 2.27 MB of scanlines — ~9 ms in which this
  process answers nothing else, `/ready` included. The ETag is no defence on its
  own: a caller who never sends `If-None-Match` never revalidates. So
  `previewRateLimit` gives them a bucket separate from `/trpc/*` — an unfurler
  counted against a reader's allowance would be a card that stops rendering on
  the day a link does well — and the last few pictures drawn are kept by their
  tag, so a link doing the rounds costs the encoder once rather than once per
  reader.

`packages/api` owns what may be seen and what is drawn; this file owns the
document, the headers and the ETag — which is taken over the sixty-four
characters rather than a timestamp, the renderer being deterministic.

The session is resolved here, in `createContext`, and passed into
`createTRPCContext` rather than looked up from inside `@repo/api`:

```ts
const session = await auth.api.getSession({ headers });
return createTRPCContext({ headers, session });
```

That is what keeps `@repo/api` free of the auth runtime — it receives a
`Session | null` and never imports `better-auth`. `/health` stays inline for the
same reason a load balancer wants it: it must answer even if tRPC is broken.
The `health` _router_ in `@repo/api` is a separate thing, a tRPC probe for the
client.

**`/health` and `/ready` answer different questions, and conflating them costs
an outage.** `/health` is liveness: is this process alive. It says nothing about
the database on purpose — restarting the app does not fix a database it cannot
read, and an orchestrator that kills every instance because of it has turned one
outage into two. `/ready` is readiness: can this process
serve, which for this app means it has a database. A `503` there takes the
instance out of rotation and leaves it running, ready to rejoin.

The probe is bounded at 2s in `src/ready.ts`, the driver having no timeout of
its own: something polled every few seconds has to answer within one interval. `/ready` is also in `QUIET_PATHS`, so neither probe fills the log.

Mutations are cross-origin POSTs carrying `content-type: application/json`, so
the browser preflights each one — queries go out as GETs with no custom header
and are exempt. `maxAge` is what keeps that preflight cached; the spec's default
without it is five seconds, which is an extra round-trip on nearly every
mutation. It shows up in the log as a separate `OPTIONS … 204` line with its own
request id and no `userId`, because credentials are never sent on a preflight.

## Hardening

Three things sit between the internet and a procedure. None of them is a
substitute for a WAF or for whatever the platform in front does; they are the
floor, and they are here because the floor should not depend on the platform.

**Response headers.** `secureHeaders` runs on `/*`, above CORS — a preflight is
answered by the CORS middleware itself and never reaches anything mounted after
it. Most of Hono's defaults are kept; three are not, and the reasons matter:

- The CSP says `default-src 'none'` because this server answers JSON and
  nothing else. It is the instruction a browser needs if it is ever talked into
  rendering a response as a document instead of parsing it.
- `X-Frame-Options: DENY` rather than Hono's `SAMEORIGIN`. There is no origin
  that should be framing an API.
- HSTS without `includeSubDomains`. The directive is sticky for the whole
  `max-age` and speaks for hosts this server knows nothing about — a sibling
  subdomain still on HTTP would go dark for a year, with no way to undo it from
  here. Add it once every host under the domain is HTTPS.

**Body size.** `/trpc/*` is capped at 1 MB. Nothing this app accepts comes close
— the longest field in `@repo/contract` is a 120-character title — so the number is not a
product limit but the point past which a request stops being one: without it a
single caller can make the process buffer as much memory as they care to send.

**Rate.** `/trpc/*` allows `TRPC_MAX_REQUESTS_PER_MINUTE` requests a minute per
caller — 300 by default — in a fixed window.
The window and the stream allowance beside it are constants at the top of
`src/trpc-limits.ts`. It is mounted in
front of the tRPC adapter rather than written as a procedure middleware, because
what it is protecting against is the cost of the request itself — the body read,
the session lookup, the batch fanned out into however many procedures — and none
of that has happened yet there. Two properties to know before trusting it:

- **The counters are process-local.** Two replicas mean two allowances. That is
  enough to slow a script down and enough for a single deployment; a limit that
  has to hold across replicas needs shared storage, the way `@repo/auth` puts
  its own counters in the database.
- **A fixed window lets a caller burst.** Spend the allowance at the end of one
  window and again at the start of the next and 600 requests go through back to
  back. That is what a fixed window costs, and it is still a ceiling.

**Streams have an allowance of their own** — 60 opens a minute, counted in a
second map that rolls over with the first. A subscription is recognised from its
procedure path, read out of `subscriptionPaths` in `@repo/api`, which derives it
from the router rather than from a list anyone has to remember to extend. Not
from `Accept: text/event-stream`, which any caller can assert and would then be
a way to pick which allowance to be counted against; and a batched GET is
excluded, since tRPC never batches a subscription.

Two allowances rather than one, or an exemption, because neither simpler answer
is right. A stable stream costs one request for its whole life, so the thing to
bound is _reconnecting_: an EventSource retries every few seconds on its own, and
a server restart or a laptop waking up is twenty opens a minute per tab.
Exempting leaves that free; sharing the budget lets it spend what the reader's
queries need, and the page then fails at everything at once.

The refusal is also harsher on this path than elsewhere, which is why the number
is generous. A response that is not a `200 text/event-stream` fails an
EventSource for good — a browser reconnects from a dropped socket, never from an
answer — so a `429` here costs a reader their live updates until something asks
again. `apps/web` handles that by resetting the subscription after a delay.

Better Auth runs its own limiter over `/api/auth/*` — see
`packages/auth/README.md` — which is why neither limit is mounted globally.
`auth.api.getSession()` is a direct call and never passes through either.

Both refusals are written above the tRPC adapter, so nothing has produced the
envelope the client parses. `src/trpc-limits.ts` builds it, from tRPC's own code
and status tables: a `429` carries `TOO_MANY_REQUESTS` and a `413` carries
`PAYLOAD_TOO_LARGE`, each with a message translated into the caller's language
through `@repo/i18n`. Both codes are listed in `apps/web`'s
`utils/api-error.ts`, which is what makes the wording reach the screen instead
of the generic sentence. The `429` also carries a standard `Retry-After`;
`exposeHeaders` names it alongside Better Auth's non-standard `X-Retry-After`,
without which the browser cannot read either cross-origin.

### Who the caller is

Everything above rests on `src/client-ip.ts`, and it is the part to settle
before deploying. `X-Forwarded-For` is appended to by every proxy on the way in
and forged by anyone who feels like it, so the leftmost entry — the one that
reads like the client — is exactly the one a client controls. What cannot be
forged is the right-hand end: our own proxies wrote those, after the header had
already left the caller.

`TRUSTED_PROXY_HOPS` is how many entries that is. **Set it to the number of
proxies in front of this server**, and the entry just past them is the address
the outermost one actually saw. Left at `0` the header is ignored entirely and
the socket peer is used, which is right with nothing in front and wrong behind a
proxy: every caller then shares the proxy's address, and with it one bucket. Set
it too high and the fallback is the same shared bucket rather than a forged
address, which is the direction to fail in.

IPv6 callers are bucketed by `/64`, not by address: a residential client is
handed a whole `/64` and may pick a fresh address out of it for every request,
so an address is not an identity and a limiter keyed on one counts to infinity.
That is the subnet Better Auth's own limiter defaults to, so the two agree about
who a caller is.

Better Auth is fed from the same place, and has to be: it only ever learns an
address from a header, and the one it reads by default is `X-Forwarded-For` —
the forgeable end of it. The `/api/auth/*` route resolves the address the same
way and writes it to `CLIENT_IP_HEADER`, overwriting whatever the caller sent,
which is the only reason its limiter counts anything real. `packages/auth/README.md`
has the rest, including what happens when that header goes missing.

The address handed to Better Auth is the whole one, not the `/64` — it does its
own normalising and needs something it can parse. Ours is bucketed here.

## Observability

`requestLog` runs before everything else. It opens the per-request store from
`@repo/logger` and logs one line on the way out — method, path, status,
duration — at a level chosen by the outcome: `error` at 5xx, `warn` at 4xx,
`debug` for `/health`, `info` otherwise. An alert can therefore key on `error`
alone. The request id is taken from an inbound `x-request-id` when there is one
and echoed back on the response, so a line here joins up with the proxy's access
log.

Errors are logged in two places, because neither sees the other's:

- `onError` on the tRPC mount, for anything thrown inside a procedure. It is
  split the same way — a 5xx is a bug of ours and carries the stack, a 4xx is
  the caller's input and stays at `warn`. Without it, a throw in `@repo/api` is
  answered to the client and never recorded here.
- `app.onError`, for anything that escapes a Hono handler — a throw from Better
  Auth's handler, for instance, which tRPC never sees.

`createContext` stamps the `userId` onto the open store once the session is
resolved, which is why every line logged during a procedure carries it.

Better Auth logs through the same instance — see `packages/auth/README.md` — so
`/api/auth/*` is covered too, despite owning its own handler.

After the port opens, `SIGTERM` or `SIGINT` first aborts the live subscriptions —
an SSE stream has no end of its own, so this is what lets one finish on purpose
rather than by having its socket pulled — then closes the server so in-flight
requests finish, then `closeDb()` releases the database connection — without
that last call the process hangs, because that connection is what keeps the
event loop alive. During a boot migration there is no server to drain and the
migrator owns a separate connection: the first signal records the shutdown
request, lets the migration finish, then closes the application's and exits
without ever listening. A migration
failure remains fatal even when shutdown was requested. `uncaughtException` and
`unhandledRejection` log at `fatal` and exit non-zero.

Two measured notes on that first step. `close()` here returns within a second
whether or not the streams are aborted first — `@hono/node-server` takes those
sockets down with it, so an SSE connection does not in fact hold the process
open. That is the adapter's behaviour rather than a promise of the API, which is
reason enough to say what should happen. And the streams are _aborted_ rather
than returned from, which readers can see: a bare socket close is what a browser
reconnects from, while a tRPC `return` event is what it reads as the
subscription being over for good. A deploy should not sign everyone out of their
notifications. The five-second timer beside it is for the connection `close()`
does wait on — a keep-alive socket with no request on it — and has never fired.

## Adding an endpoint

Almost always: don't. A new operation is a tRPC procedure in
`packages/api/src/features/<name>/`, and `turbo gen feature` scaffolds the
router, the service and the mount. This file only grows when something needs to
sit outside the tRPC envelope — a webhook whose sender dictates the shape, a
file upload, a health probe.

## Build

`tsdown.config.ts` bundles with `noExternal: [/@repo\/.*/]`. The workspace
packages ship TypeScript source and have no build step of their own, so they are
inlined into `dist/index.mjs`; real dependencies stay external and are resolved
from `node_modules` at runtime.

That inlining is why this `package.json` declares `@libsql/client`, `better-auth`,
`drizzle-orm`, `zod` and `@trpc/server` even though `src/index.ts` imports none
of them directly — they are the runtime dependencies of the code being bundled
in, and they have to resolve from here.

## Deployment

`Dockerfile` builds from the **repository root**, not from this folder — the
bundle inlines every `@repo/*` package, so the build needs the whole workspace:

```sh
docker build -f apps/server/Dockerfile -t baxel-server .
docker compose --profile app up --build   # on its own sqlite-data volume
```

The image is three stages: install, build, then a runtime holding only `dist/`,
the production `node_modules` (`pnpm deploy --legacy --prod`, a handful of
packages rather than the workspace's install) and the committed SQL. It runs as
`node`, node is PID 1 so the graceful shutdown above gets its SIGTERM, and
`HEALTHCHECK` polls `/ready`.

### Migrations

`drizzle-kit` is a devDependency and is not in the image. The migrator that is
comes from `@repo/db` — `migrate()` from `drizzle-orm/libsql/migrator`,
idempotent, recording what it applied in `__drizzle_migrations`. Two ways to run
it, same image:

```sh
node dist/migrate.mjs          # release step, before any replica starts
RUN_MIGRATIONS_ON_BOOT=true    # or let the server do it before it listens
```

**Prefer the release step once there is more than one replica.** Drizzle takes
no advisory lock, so N containers booting together migrate concurrently. On boot
is the right choice for a single process, where one command starting a working
app is worth more than the race it cannot have.

A signal during an on-boot migration does not abort SQL in flight. The process
waits for the migrator to close its own connection, skips `serve()`, closes the
application's and exits. This avoids reporting a clean shutdown after
interrupting a schema change halfway.

`DRIZZLE_MIGRATIONS_DIR` is what makes either work in the image. The SQL lives in
`packages/db/drizzle`, and the bundle cannot resolve that: tsdown inlined
`@repo/db`, so a path relative to the module resolves beside `dist/` instead. The
image copies the folder to `/app/drizzle` and names it. Get it wrong and the
migrator says so, with the path it looked in.

### Making somebody a moderator

```sh
pnpm moderator someone@example.com            # from a checkout
pnpm moderator someone@example.com --revoke
node dist/moderator.mjs someone@example.com   # in the image
```

A third tsdown entry beside `index` and `migrate`, so the same bundle carries
it. The root script goes through `tsx` rather than through `dist/`, unlike
`migrate`: that one is a release step and only ever runs inside the image, where
`dist/` exists; this one is run by a person at a checkout, where it does not.

It sets `user.role` and nothing else, straight through drizzle. **It is the only
door** — no tRPC procedure writes that column, and none is going to: a privilege
handed out over HTTP is a privilege with an attack surface, and the first
moderator had to come from a terminal anyway. Banning is the moderator's own
job, from the pages the ban is about; see `@repo/api`'s `features/moderation`.

The account has to exist first, and the role does not reach a session that is
already open: `session.cookieCache` holds a signed copy for five minutes. So the
sequence is **sign in with Google, run this, sign in again** — reloading is not
enough.

### Recomputing the search keys

```sh
pnpm search-keys             # from a checkout
pnpm search-keys --dry-run   # counts what would change, writes nothing
node dist/search-keys.mjs    # in the image
```

The search matches `sprite.search_key`, the title folded by `searchKey` in
`@repo/contract/sprite`. `@repo/api` writes it with every title, so this has
nothing to do in the ordinary run of things. It exists for the rows that code
did not write: the ones migration `0015` backfilled in SQL, where `fold` has no
spelling and the key is an approximation. **Run it once after deploying that
migration.** It is idempotent — a second run finds nothing to change — and it
is also what to run if `fold` itself ever changes.

A fourth tsdown entry, for the reason `moderator` is one. It works in a single
transaction, so a rename landing mid-run cannot be overwritten with the key of
the title it replaced, and it leaves `updated_at` alone: recomputing an index is
not the author editing their sprite.

### What the container must be given

Under `NODE_ENV=production` every local default is dropped, so `DATABASE_URL`,
`CORS_ORIGIN`, `PUBLIC_WEB_URL` and `PUBLIC_SERVER_URL` are required alongside
`BETTER_AUTH_SECRET` — a missing one fails on the first line of the log rather
than writing a database into the image's own filesystem and losing it with the
container.

`DATABASE_URL` is a path, so it has to name somewhere that outlives a rebuild.
The image creates `/app/data` owned by `node` for that, and `docker-compose.yml`
mounts the `sqlite-data` volume there. A `file:` path anywhere else in the image
works right up until the first redeploy. There is no `.env` in the image and
none is wanted: `@repo/env`'s dotenv step looks for a `pnpm-workspace.yaml` above
the cwd, finds none, and does nothing. **Never set `SKIP_ENV_VALIDATION` at
runtime** — it is a build-time escape hatch, and it would defeat exactly the
check that makes a misconfigured deploy fail fast.

Settle `TRUSTED_PROXY_HOPS` and `AUTH_COOKIE_SAME_SITE` before going live. Left
at `0` behind a proxy, every visitor shares one rate limit bucket — in both
limiters. See **Hardening** above, and `packages/auth/README.md` for the cookie.

## Environment

Read through `@repo/env/server`, from the single `.env` at the repo root.
`SERVER_PORT`, `CORS_ORIGIN`, `PUBLIC_WEB_URL`, `TRUSTED_PROXY_HOPS` and `LOG_LEVEL` are used here;
`DATABASE_URL`, `BETTER_AUTH_SECRET` and `PUBLIC_SERVER_URL` are used by
the packages it pulls in. Validation runs at import time, so a missing `BETTER_AUTH_SECRET` fails on
boot rather than on the first request.
