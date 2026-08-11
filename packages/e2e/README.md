# `@repo/e2e`

Playwright smoke tests: the flows that must never break.

Five specs, deliberately. This is not the place to cover a feature's edge cases
— that is what `packages/api`'s suite is for, where a case costs milliseconds
instead of a browser. What lives here is the handful of paths that span every
tier at once, and whose breakage no unit test would catch: the feed renders,
validation and sign-in errors surface, an account can sign up and publish, and a
like round-trips.

```sh
pnpm db:test:up                                    # once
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

`src/global-setup.ts` migrates and seeds that database before the servers boot,
by shelling out to `db:migrate` and `db:seed` rather than reimplementing them.
Before global setup can run, `assertTestDatabaseUrl()` requires a standalone
`test` marker in the database name and verifies that the normalised host, port
and database differ from `DATABASE_URL`. The seed skips its work when a joke
already exists, so a second run is cheap.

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
   reads `aria-pressed` before toggling, because which of the seeded jokes the
   demo account already likes is the seed's business.
3. Leave the database as you found it, so the next run starts where this one did.
