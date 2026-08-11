# @repo/api

The API itself: the tRPC routers and the code behind them. Everything the app
_does_ on the server is here, split one folder per feature.

What it deliberately leaves out is as telling as what it holds. It does not open
a port — `apps/server` does. It does not resolve a session — the context arrives
with one already in it. It does not define the input contract — that is
`@repo/contract`, so the browser can validate against the same objects.

## Exports

A single entry, and it is type-only from the browser's side.

| Import      | Contains                                                                 |
| ----------- | ------------------------------------------------------------------------ |
| `@repo/api` | `appRouter`, `AppRouter`, `createTRPCContext`, `Context`, `JokeListItem` |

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
    └── joke/
        ├── router.ts
        └── service.ts
```

**`router.ts` wires, `service.ts` works.** A router picks the procedure builder,
attaches an input schema, and calls a service function with a plain object — no
`ctx` reaches the service, so nothing there knows it is being called over tRPC.
The drizzle queries, the transactions and the `TRPCError`s all live in the
service.

```ts
create: protectedProcedure
  .input(createJokeInput)
  .mutation(({ ctx, input }) => createJoke({ input, authorId: ctx.session.user.id })),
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

The narrowing is the point: `ctx.session.user.id` in a protected resolver needs
no null check. `joke.list` is public on purpose — the feed reads signed out, and
the session is only what fills in `likedByMe`.

The context also carries `locale` and a `t` bound to it, both built by
`apps/server` from the request's `Accept-Language`.

## Errors and wording

Messages shown to the reader come from `@repo/i18n`, and a service receives the
`t` to say them with — `ctx.t`, passed down like any other argument. A new
message means a new `error.*` key rather than a string inlined next to the
`throw`.

```ts
// router.ts
remove: protectedProcedure
  .input(jokeIdInput)
  .mutation(({ ctx, input }) =>
    deleteJoke({ id: input.id, userId: ctx.session.user.id, t: ctx.t }),
  ),

// service.ts
throw new TRPCError({ code: 'NOT_FOUND', message: t('error.joke.notFound') });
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

logger.debug({ cursor }, 'listing jokes');
// requestId:"bafee119…"  userId:"kdMVW…"  procedure:"joke.list"  cursor:null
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
DEBUG procedure  procedure:"joke.list"  type:"query"  ms:28  ok:true
DEBUG procedure  procedure:"joke.mine"  type:"query"  ms:0   ok:false  code:"UNAUTHORIZED"
INFO  request    path:"/trpc/joke.list,joke.mine"  status:207  ms:37
```

The client batches, so that one request line covers both procedures and can only
report their total — the per-procedure lines are the only place a slow one is
visible. Run with `LOG_LEVEL=debug` to see them.

The procedure name is stamped into a **nested** store, not the request's own.
A batch resolves its procedures concurrently inside the one store the server
opened, so writing to that store would have `joke.mine` overwrite `joke.list`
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
│   └── db.ts         # resetDb(), createUser(), createJokeRow()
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
still carries its English source message rather than the French one a browser
would be shown, and pinning either one couples the test to wording.

```ts
await expect(caller().joke.mine({ limit: 10 })).rejects.toMatchObject({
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
