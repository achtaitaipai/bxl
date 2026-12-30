# @repo/api

The API itself: the tRPC routers and the code behind them. Everything the app
_does_ on the server is here, split one folder per feature.

What it deliberately leaves out is as telling as what it holds. It does not open
a port — `apps/server` does. It does not resolve a session — the context arrives
with one already in it. It does not define the input contract — that is
`@repo/contract`, so the browser can validate against the same objects.

## Exports

A single entry, and it is type-only from the browser's side.

| Import      | Contains                                                                                                                                      |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `@repo/api` | `appRouter`, `AppRouter`, `subscriptionPaths`, `abortSubscriptions`, `createTRPCContext`, `Context`, `SpriteListItem`, `NotificationListItem` |

`apps/server` imports the values; `apps/web` must only ever write
`import type { AppRouter } from '@repo/api'`. Pulling a _value_ out would drag
the routers — and with them `@repo/db` and the libSQL driver — into the browser
bundle. `apps/web/eslint.config.mjs` enforces it.

## Structure

```
src/
├── index.ts                 # the public surface, deliberately small
├── root.ts                  # appRouter — the feature routers, mounted
├── lib/
│   └── trpc.ts              # initTRPC, the context, the procedure builders
└── features/
    ├── health/
    │   ├── router.ts
    │   ├── schema.ts        # only what the server alone needs
    │   └── service.ts
    ├── moderation/
    │   ├── router.ts
    │   └── service.ts
    ├── stats/               # daily counts for moderators, and the visit and referral pings
    │   ├── router.ts
    │   └── service.ts
    └── sprite/
        ├── embedding.ts     # reads new drawings for the search, hourly
        ├── preview.ts       # the link preview's read — see below
        ├── preview-image.ts # and its picture, as PNG bytes
        ├── router.ts
        ├── search.ts        # titles and look-alikes — see The search below
        ├── service.ts
        └── visibility.ts    # who may read what — see Moderation below
```

**Two exports are not procedures.** `getSpritePreview` and
`renderSpritePreview` are values `apps/server` imports directly, because the
link preview it serves for `/s/<slug>` is a document and a picture rather than
JSON and never goes through tRPC. What may be seen is still decided here: the
read calls the same `getSpriteBySlug` a browser does, with a reader that has no
id and no role — which an unfurler genuinely is — so a draft, a banned drawing
and one by a closed account answer `NOT_FOUND` without a rule of their own. A
leaner query would have been a second answer waiting to disagree with the first.

**`router.ts` wires, `service.ts` works.** A router picks the procedure builder,
attaches an input schema, and calls a service function with a plain object — no
`ctx` reaches the service, so nothing there knows it is being called over tRPC.
The drizzle queries, the transactions and the `TRPCError`s all live in the
service.

```ts
create: protectedProcedure
  .input(createSpriteInput)
  .mutation(({ ctx, input }) => createSprite({ input, authorId: ctx.session.user.id })),
```

**`schema.ts` is the exception, not the rule.** An input the browser also needs
belongs in `@repo/contract/<feature>` — it is the same object on both sides, so a
limit exists exactly once. A local `schema.ts` is for inputs no client ever
builds by hand; `features/health/schema.ts` is the only one so far.

## Procedures

Both come from `src/lib/trpc.ts`:

| Builder              | `ctx.session`     | On no session             |
| -------------------- | ----------------- | ------------------------- |
| `publicProcedure`    | `Session \| null` | resolves, session is null |
| `protectedProcedure` | `Session`         | throws `UNAUTHORIZED`     |
| `moderatorProcedure` | `Session`         | throws `UNAUTHORIZED`     |

`moderatorProcedure` narrows further, and it is the one place in this package
that reads the `user` table for something `session.user` already carries — see
**Moderation** below for why.

The narrowing is the point: `ctx.session.user.id` in a protected resolver needs
no null check. `sprite.list` is public on purpose — the feed reads signed out, and
the session is only what fills in `likedByMe`.

`sprite.count` sits beside it and reads the session for exactly one thing —
whether the reader is a moderator, and so whether the rows a moderator can see
are among the ones being counted. It used to read none at all, on the grounds
that how long the feed is is a fact about the page rather than about whoever is
on it; moderation ended that, because a moderator's grid holds the banned tiles
and a count that left them out would be a number the reader can see is wrong.
Nothing else about them reaches it: no `likedByMe`, no drafts. It takes the one filter
`listSpritesInput` takes and neither the ordering nor the page — `countSpritesInput`
is _picked_ from the list's own input rather than restated, so a second filter has
to be picked here or deliberately left out. Both go through `readerFilters` in
the service for the same reason: the home prints the count directly above the
rows, and a filter that reached one and not the other would show a number the
reader can see is wrong.

A read of its own rather than a field on the page, because `list` is paginated
and its pages are cached one by one: a total riding along would be recomputed for
every screen scrolled past, and go stale on the pages nobody scrolls back to.

The context also carries `locale` and a `t` bound to it, both built by
`apps/server` from the request's `Accept-Language`.

## The search

`sprite.search` is a procedure of its own rather than a filter on the feed: it has
an ordering the feed has not, and answers with a total and a correction beside its
page. `features/sprite/search.ts` weighs every readable sprite against the query,
in memory, and finds three kinds:

- the ones **named** after it, compared on `sprite.search_key` — the title folded
  by the same function as the query, so neither accents nor case count;
- the ones **similar** to it, compared on vectors `apps/search` made out of the
  drawing and out of its title, the title counting for three quarters as much:
  `TITLE_WEIGHT`, in `embedding.ts`. Changing it takes a restart and nothing
  else, the two being stored apart;
- the ones **tagged** with it: other words for their title, in both languages,
  that Claude was asked for. They are what the model above misses — slang, a
  misspelt name, a character — so that « Megot » answers « cigarette ».

A title that _is_ the query comes first. The rest is one list in the order of
their scores, a title merely containing the query being sure of a place in it and
not of a good one. A tag does better, adding `TAG_BONUS` to the score.

The similar ones need `SEARCH_SERVICE_URL` and a service behind it. Without
either, names and tags are the whole search: `lib/search-client.ts` answers `null` rather than
throwing, and nothing above it treats that as a failure.

**The queue is the absence of a row.** A published sprite with no row in
`sprite_embedding`, or one made from another title or by another model, is waiting
to be read; `features/sprite/embedding.ts` looks for those once an hour and at
boot. No write has to enqueue anything, so none can forget to, and a new gallery
or a new model needs no import: everything is simply waiting.

**Tags belong to a title, not to a sprite.** `title_tag` is keyed by
`sprite.search_key`, so it is a cache too: every « Cat » is one question, asked
once. `features/sprite/tagging.ts` asks for the titles without a row, on the same
hourly pass, when `ANTHROPIC_API_KEY` is set. Only the titles of published sprites
leave the server, without their drawing or their author. The prompt is in
`lib/title-tagger.ts`; a change to it wants a new `TAGS_VERSION`, which has every
title asked about again, for less than ten cents at 1,500 drawings.

## The sprite slug

`sprite.create` derives the slug from the title — accents folded, everything
outside `[a-z0-9-]` collapsed to a separator — and suffixes it when the base is
taken: `chateau-fort`, then `chateau-fort-2`. That scan and the insert share one
transaction, and `sprite_slug_unique` in `@repo/db` is the backstop for a race
rather than the mechanism: branching on `UNIQUE constraint failed: sprite.slug`
would build control flow on the very driver string `lib/trpc.ts` exists to keep
off a reader's screen.

That the scan is inside the write lock and not merely inside a transaction is
the driver's doing: `db.transaction` drops the config argument drizzle's other
dialects take, and libsql opens in `write` mode — `begin immediate` — unless
told otherwise. A deferred `begin` would take the lock at the insert and leave
the scan racing. The other writer never reaches that lock in the first place:
`@repo/db` queues transactions per process, for reasons of its own.

`sprite.bySlug` is what the address leads to, and public like `sprite.list`: a
slug is what an author hands around, so the page behind it opens with no session
and reads one only to fill in `likedByMe`. `@repo/contract` validates the shape
before it becomes a query — the browser's router hands over whatever the URL's
first segment held.

**A slug never moves.** `sprite.update` does not recompute it, because it is the
sprite's address and re-deriving it from a corrected title would break every link
already shared. Retitling stays free; if you do want the address to follow, call
the same `claimSlug` from inside `updateSprite`'s transaction, which is already
there for the rule below.

## One drawing, one sprite

`sprite_pixels_unique` is a unique index over the whole table, not over
`(author_id, pixels)`: the point is a gallery where no two tiles look alike, and
« someone has drawn it already » is the answer whoever drew it first. The column
holds the drawing verbatim over an alphabet with no case, so equality on the
text is equality on the image.

`createSprite` and `updateSprite` both look the drawing up before writing and
throw `CONFLICT` with `error.sprite.duplicatePixels`, for the reason the slug
scan gives: the index is the backstop for a race, and matching
`UNIQUE constraint failed: sprite.pixels` would put a driver string in front of
an author. Two things follow, and both are load-bearing:

- **The check comes before the UPDATE**, not after it. The index fires on the
  statement itself, so a check that ran later would never be reached.
- **Ownership comes before the check.** `updateSprite` now opens with a SELECT
  scoped to the author — an id that is not the caller's is a `NOT_FOUND`
  whatever else is wrong with the payload, and a stranger is told nothing about
  a sprite they cannot edit. Everything happens in one transaction, so the
  window between the two the SELECT would otherwise open is not there.

The visible consequence is « remix this drawing » in `apps/web`: it copies a
drawing into the editor, and submitting it untouched is refused. The wording
says so, and the artboard is already open to change it.

## Notifications, and the one stream

`features/notification` is the app's only subscription, and the only feature
another one writes into: `features/sprite` calls `notifyLike` and `notifyFork`
from inside the transactions that record a like and a fork. That direction is
the data's own — a like _produces_ a notification — and nothing here forbids it;
the « one feature never imports another » rule belongs to `apps/web`.

Three rules live in `features/notification/service.ts` and are worth knowing
before changing either side:

- **Nobody is told about their own drawing.** Liking or forking your own sprite
  writes no row, so no read downstream has to filter one out.
- **A like tells its author once, ever.** `notification_like_unique` in
  `@repo/db` is what says so, which is also why unliking erases nothing: the
  event happened, and a badge that counted back down would be lying about what
  is left to look at.
- **A draft fork tells nobody.** `forkCount()` counts published forks alone, so
  a line raised at `create` time would open a page its recipient cannot see.
  `publishSprite` raises it instead, guarded by its own early return and backed
  by `notification_fork_unique`.

Two states rather than one flag, and they answer different questions.
`opened_at` is set for the whole set when the panel is opened, and is what the
count on the bell reads; `read_at` is set on one line when it is followed. So a
panel opened and closed leaves the bell quiet and every line it listed still
marked unread.

### The stream

`notification.onNew` is a `protectedProcedure.subscription(async function*)`
answered over SSE. Four things about it are load-bearing:

- **The listener is attached before the replay query, not after.**
  `UserEventBus.subscribe` is deliberately not an async generator: one would
  attach nothing until first pulled, and everything emitted while the replay was
  in flight would be lost with no sign of it. Its cost is the `finally` beside
  it: attached that early, the listener has to be released on the way out that
  does not reach the loop — a replay query that throws — or `events.on` goes on
  buffering for a stream that has already ended.
- **The event id is the row's own `id`**, an auto-incremented integer where
  every other id in this app is a uuid. A reconnecting browser hands back the
  last id it saw and the server answers « here is what came after it », which a
  v4 uuid cannot be asked and two rows in one millisecond cannot answer either.
- **Emitting happens after the commit**, never inside the transaction: the
  services return the pending notification and the caller emits once
  `db.transaction` has resolved. An SSE frame cannot be taken back.
- **Reading the row back uses the caller's `tx`.** SQLite shows an uncommitted
  write to nothing but the connection holding it, so the same read through the
  `@repo/db` singleton comes back empty — no error, no row, and a notification
  that is in the database but was never announced.

`src/lib/events.ts` holds the bus, and the limitation to state plainly:
**it is process-local**. With a second replica, an event raised by one process
never reaches a reader whose stream the other is holding — no error, no log,
nothing to retry. The deployment is one replica, the same assumption the rate
limiter in `apps/server` already makes and says out loud. Because every event is
`tracked()` and the procedure replays from the database on reconnect, the way
out when there is one to want is a shared broker behind `emit`, and the
procedure itself does not change.

`subscriptionPaths` is derived from `appRouter` and exported for `apps/server`,
which has to recognise a stream before the tRPC adapter sees the request — see
its README on why that is a separate rate-limit allowance.

## Moderation

There is one role beyond « signed in », and it is granted at a terminal:
`pnpm moderator <email>` (see `apps/server`). No procedure writes `user.role`
and none is going to — a privilege handed out over HTTP is a privilege with an
attack surface, and the first moderator would have had to come from a terminal
anyway.

What a moderator can do is take a drawing out of the world and close an
account, and undo either. `features/moderation` is four mutations and no query:
what they look at is the site itself, with the banned rows left in.

`features/stats` holds the queries a moderator has that the site does not
answer anyway. `stats.daily` counts, per UTC day, the sprites published and the
authors behind them, the likes, the accounts opened — read off the rows as they
are now, so a deletion takes its day's count down with it — and the visitors,
from `daily_visit`. Beside the days it counts the range's authors once more, as
a whole: the one total the days do not add up to. `stats.totals` adds the same rows up since the beginning;
`stats.categories` and `stats.topSprites` break the range down by category and
by the likes a sprite got in it, leaving out what the public cannot see.
`stats.referrers` lists the sites visitors followed a link from, busiest first,
the tail past fifteen summed into one number.

`daily_visit` is two counters per day — visitors, and how many of them had been
counted on an earlier day — fed by `stats.recordVisit`, a public mutation the
browser calls at most once a day with that one boolean. It holds no id of any
kind.

`daily_referrer` is one counter per day and host, fed by `stats.recordReferral`
each time a tab arrives from another site. The host comes from
`document.referrer`, not from the request: the app is static files, and the
call's own `Referer` is the app. Only the host is kept — `referrerHost` in
`@repo/contract/stats` reduces the address, and the input refuses anything it
could not have returned. Counted per arrival rather than per visitor, so it does
not add up to `daily_visit`.

### The rule, in one place

`features/sprite/visibility.ts` holds it:

> a sprite is readable if it has not been banned, and neither has its author.

Every read in this package takes a `Reader` — `{ id?: string; isModerator: boolean }`
— and passes it to `readableSprites`, `readableUsers` or `aliasReadable`. One
object rather than the `viewerId?: string` these services used to carry, because
the second half is not optional the way the first is: a boolean travelling
beside an id is a boolean somebody forgets to forward, and the type refuses the
call instead. For a moderator the helpers return `undefined`, which `and()`
drops — the query they run is the query as it was before this feature existed.

Two things follow from « and neither has its author »: closing an account is one
UPDATE rather than a write whose size is the account's, and there is no second
state to keep in step with the first. The cost is that a read of a sprite must
have `user` joined — every one already did, for the byline, and the two that did
not say so where they join it.

### Banned, not deleted, and not a status

`sprite.banned_at` is a nullable date beside `status`, not a third value of it.
`sprite_pixels_unique` is partial on `status = 'published'`, so a banned sprite
that stopped being published would hand its drawing back to the gallery — and
« ban it, redraw it » is the one loop this must not open. `assertPixelsFree`
therefore does **not** carry the ban rule: whoever redraws a banned drawing is
told `error.sprite.duplicatePixels`, which is true and says nothing about the
ban. Do not "fix" that.

For the same reason `ownSprite` in `features/sprite/service.ts` scopes every
owner write — edit, publish, delete, avatar — by the ban as well as by
ownership. An author who cannot see their drawing cannot act on it blind, and an
author free to delete it is an author free to redraw it.

### Two clocks, and only one of them is trusted

`session.cookieCache` is five minutes: Better Auth answers from a signed copy of
the row and does not touch the table. So the role a request arrives with is up
to five minutes old, and this package splits on that deliberately:

- **Reads** trust the session. `readerFrom(ctx.session)` decides whether banned
  rows are shown, and a demoted moderator seeing a tile for five minutes costs
  nothing.
- **Writes** do not. `moderatorProcedure` reads `user.role` by primary key, so a
  role taken back bites on the next request rather than on the next quarter of
  an hour.

The same clock applies to a closed account: `setUserBan` deletes its `session`
rows, and `@repo/auth` refuses to make it new ones, but a browser holding a
valid cached cookie goes on being signed in for up to five minutes. Everything
it can write in that window is invisible to everyone by the read rule — and its
likes announce nothing, because `insertNotification` reads the row back through
`selectNotifications`, which drops a banned actor.

## Errors and wording

Messages shown to the reader come from `@repo/i18n`, and a service receives the
`t` to say them with — `ctx.t`, passed down like any other argument. A new
message means a new `error.*` key rather than a string inlined next to the
`throw`.

```ts
// router.ts
remove: protectedProcedure
  .input(spriteIdInput)
  .mutation(({ ctx, input }) =>
    deleteSprite({ id: input.id, userId: ctx.session.user.id, t: ctx.t }),
  ),

// service.ts
throw new TRPCError({ code: 'NOT_FOUND', message: t('error.sprite.notFound') });
```

**Not the `t` exported by `@repo/i18n` directly.** That one reads a locale held
once per process, which is right in a browser and wrong here: one server answers
every language at once, and the last request to call `setLocale()` would pick the
wording for all the others.

Messages the reader should never see — `'The insert returned no row.'` — stay in
English in the source. They are for whoever reads the logs, and the
`errorFormatter` replaces them on the way out anyway.

## Debugging a procedure

Import the logger and call it. It needs nothing from `ctx` and nothing from the
caller — `@repo/logger` keeps the request in an `AsyncLocalStorage`, so the
fields are already there:

```ts
import { logger } from '@repo/logger';

logger.debug({ cursor }, 'listing sprites');
// requestId:"bafee119…"  userId:"kdMVW…"  procedure:"sprite.list"  cursor:null
```

That is why the logger is _not_ on the context, where `t` is. Both are
per-request, but only one of them can be read back out of thin air: `@repo/logger`
owns the `AsyncLocalStorage` the request lives in, so a `ctx.logger` would buy a
`logger` argument on every signature and nothing else. `@repo/i18n` has no such
store to reach for — it is a leaf the browser imports too, and giving it one
would put an `AsyncLocalStorage` in the bundle — so the translator is threaded by
hand.

Every procedure also logs itself, from the `observed` middleware in
`src/lib/trpc.ts`, at `debug`:

```
DEBUG procedure  procedure:"sprite.list"  type:"query"  ms:28  ok:true
DEBUG procedure  procedure:"sprite.mine"  type:"query"  ms:0   ok:false  code:"UNAUTHORIZED"
INFO  request    path:"/trpc/sprite.list,sprite.mine"  status:207  ms:37
```

The client batches, so that one request line covers both procedures and can only
report their total — the per-procedure lines are the only place a slow one is
visible. Run with `LOG_LEVEL=debug` to see them.

The procedure name is stamped into a **nested** store, not the request's own.
A batch resolves its procedures concurrently inside the one store the server
opened, so writing to that store would have `sprite.mine` overwrite `sprite.list`
half way through the line above.

## Tests

```sh
pnpm --filter @repo/api test        # nothing to start first
pnpm --filter @repo/api test:watch
```

```
tests/
├── env.ts            # the environment, applied before anything reads it
├── setup-env.ts      # …applied again inside the worker
├── global-setup.ts   # a database built from the migrations, once per run
├── setup.ts          # empty it before each test, close it after each file
├── helpers/
│   ├── caller.ts     # caller(session), sessionFor(userRow)
│   └── db.ts         # resetDb(), createUser(), createSpriteRow()
└── *.test.ts
```

**They run against a real SQLite.** The services close over the `@repo/db`
singleton, and what is worth testing in them _is_ the SQL — the keyset
pagination, the correlated `EXISTS` behind `likedByMe`, the transaction that
keeps `likeCount` in step with the rows it counts. Mocking the driver would test
the mock. It costs nothing to run: `global-setup.ts` deletes the test database
file and rebuilds it from the committed migrations, which is a second of work
and needs no container.

**The environment has to be in place before the first import.** `@repo/db`
opens its connection the moment it is loaded, from a `DATABASE_URL` that
`@repo/env/server` resolves through dotenv — which never overwrites a variable
that is already set. So `vitest.config.ts` calls `applyTestEnv()` at module
scope, in the main process, and the forked workers inherit it. `tests/env.ts`
refuses to run at all unless `TEST_DATABASE_URL` names a test database distinct
from `DATABASE_URL`: the suite empties every table between tests.

**Assert on the `code`, never on the message.** `createCaller` skips the HTTP
boundary, and with it the `errorFormatter` — so an `INTERNAL_SERVER_ERROR` here
still carries its raw source message rather than the wording a browser would be
shown, and pinning either one couples the test to wording.

```ts
await expect(caller().sprite.mine({ limit: 10 })).rejects.toMatchObject({
  code: 'UNAUTHORIZED',
});
```

**One file at a time** (`fileParallelism: false`). The database is shared and
every test starts by emptying it, so two files in flight would wipe each other's
rows mid-assertion. The way out, the day the suite is slow enough to want it, is
a database file per worker — named from `VITEST_POOL_ID` in a setup file, before
`@repo/db` is imported. It also means each worker migrating its own, and
`@repo/db` no longer being a process-wide singleton. Not worth it yet.

`resetDb()` reads the tables off `sqlite_master` rather than listing them, and
excludes `__drizzle_migrations` by name: SQLite has no schemas, so drizzle's
bookkeeping sits beside the application's tables, and emptying it would undo the
one migration `global-setup.ts` ran.

## Adding a feature

`turbo gen feature --args <name> <plural>` writes
`features/<name>/{router,service}.ts`, the `@repo/contract/<name>` entry and the
mount in `root.ts`. It stops at the server: the drizzle table, the migration,
the query and everything in `apps/web` are left as TODOs. See the Generators
section of the root `AGENTS.md`.
