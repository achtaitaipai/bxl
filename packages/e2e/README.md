# `@repo/e2e`

Playwright smoke tests: the flows that must never break.

A handful of specs, deliberately. This is not the place to cover a feature's
edge cases — that is what `packages/api`'s suite is for, where a case costs
milliseconds instead of a browser. What lives here is the paths that span every
tier at once, and whose breakage no unit test would catch: the feed renders, a
sprite has its own address, validation and sign-in errors surface, an account can
sign up and publish, a sprite set aside as a draft leaves the feed and its own
address, a like round-trips and replays after signing in, and a guest keeps what
they drew when they open an account.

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
five sign-ups, five anonymous sign-ins and ten email sign-ins a minute, per IP —
and locally every client is the same loopback address, so they all share one
bucket. The whole suite runs in seconds, well inside one window, so what it
spends is what the limiter sees at once:

| Endpoint             | Allowed | Spent | By                                        |
| -------------------- | ------: | ----: | ----------------------------------------- |
| `/sign-up/email`     |       5 |     3 | `publish`, `like-replay`, `guest-upgrade` |
| `/sign-in/anonymous` |       5 |     3 | `guest`, `like-replay`, `guest-upgrade`   |
| `/sign-in/email`     |      10 |     2 | `like`, `sign-in-error`                   |

Two spare sign-ups and two spare guest sign-ins, and that is the whole margin —
which is also why `workers: 1`. **The table is the only tally: update it with the
spec**, and where a new flow needs a session it does not itself test, prefer
signing in over signing up — that column is the one with room. A spec that signs
up needs a unique email, since the account outlives the run.

The specs themselves say nothing about the budget on purpose. A count written
next to a `test()` is a count that goes stale the day another spec is added, and
it went stale here more than once before this table existed.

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
