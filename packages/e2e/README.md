# `@repo/e2e`

Playwright smoke tests: the flows that must never break.

Five specs, deliberately. This is not the place to cover a feature's edge cases
— that is what `packages/api`'s suite is for, where a case costs milliseconds
instead of a browser. What lives here is the handful of paths that span every
tier at once, and whose breakage no unit test would catch: the feed renders,
validation and sign-in errors surface, an account can sign up and publish, and a
like round-trips.

```sh
pnpm --filter @repo/e2e exec playwright install chromium   # once
pnpm test:e2e
pnpm --filter @repo/e2e test:e2e:ui                # the Playwright UI
```

## The stack it drives

`playwright.config.ts` starts `apps/server` and `apps/web` itself, on **4400**
and **4300**, pointed at `TEST_DATABASE_URL`. The values are injected through
`webServer[].env`, and `@repo/env` loads the root `.env` with dotenv — which
never overwrites a variable that is already set, so the injected ones win
without a second config file to keep in sync.

That buys three things: `pnpm test:e2e` works from cold, it never writes to the
database `pnpm dev` uses, and it does not fight a `pnpm dev` already holding
3000 and 3001. The ports are far apart on purpose — Vite does not run with
`strictPort`, so a busy port makes it quietly serve on the next one.

`src/global-setup.ts` puts that database back to migrations-plus-seed, by
shelling out to `db:migrate` and `db:seed` rather than reimplementing them,
after dropping every table it finds — the seed skips its work as soon as one
sprite exists, so without that the specs would run against whatever the
previous run left. Before any of it, `assertTestDatabaseUrl()` requires a
standalone `test` marker in the file name and verifies that the path it
resolves to is not `DATABASE_URL`'s.

**It drops the tables; it must never delete the file.** Playwright starts
`webServer` _before_ global setup, so `apps/server` already has that file open.
Unlinking it would leave the server reading the old inode — the previous run's
rows — while the seed writes to a new file nobody is reading, and the specs
would then pass or fail on the state of the run before them.

**`__drizzle_migrations` goes with them**, unlike in the api tier, which keeps
it. This database is the one persistent thing the suite has, and dropping
drizzle's bookkeeping is what makes the schema come from the committed
migrations on every run — including after a baseline that was regenerated
rather than added to, which the migrator would otherwise replay against tables
that already exist.

## Two constraints on new specs

**The rate limiter is a per-run budget, not a per-test one.** Better Auth allows
five sign-ups and ten sign-ins a minute, per IP — and locally every client is
the same loopback address, so they all share one bucket. The suite spends exactly one of each,
which is also why `workers: 1`. A spec that signs up needs a unique email, and a
fourth one that signs up is a spec too many.

**Selectors come from `t()`, never from a literal.** The app is French and has no
`data-testid`; the wording lives in `@repo/i18n`, so importing it is what makes a
copy change break the spec at the commit that caused it. Where a label is not
enough, reach for the accessible attributes the components already set —
`aria-pressed` on the like button, `aria-current` on the active filter,
`role="alert"` on errors.

## Adding a spec

1. Write it under `tests/`, named for the flow rather than the page.
2. Take the state you find rather than the state you assume: `like.spec.ts`
   reads `aria-pressed` before toggling, because which of the seeded sprites the
   demo account already likes is the seed's business.
3. Leave the database as you found it, so the next run starts where this one did.
