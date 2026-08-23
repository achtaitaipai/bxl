# @repo/seed

Fills a fresh database with the demo accounts and the demo sprites, so the home
feed has something to scroll through right after a `pnpm db:migrate`.

This package exports nothing — it exists only to own the script, which is a
`tsx` entry point rather than a library. It sits at the end of the dependency
chain (`env` → `db` → `auth` → `seed`) because the accounts are created through
Better Auth, and `@repo/db` cannot import `@repo/auth` without a cycle.

```sh
pnpm db:seed       # demo accounts + demo sprites; safe to re-run
```

**Nobody can sign in as these accounts.** Google is the only door and a seed
cannot walk through it — there is no password to write down and no consent
screen a script can answer — so the rows go in through drizzle and no `account`
row is written at all. What they are for is a feed with bylines on it, profiles
with something to read, and notifications with somebody to be from. To _be_ one
of them, open your own account and draw.

Re-running is a no-op: accounts are looked up by email before being written, and
the sprites are skipped entirely as soon as the table holds a single row. To
start over, drop the rows first.

It refuses to run when `NODE_ENV` is `production`, before it touches the
database. It was written when there was a shared password in this package, so
seeding a deployment would have published logins to it; there is no password
here any more and the guard has stayed, for what it inserts — three accounts
nobody owns and forty drawings nobody drew, into a feed real readers would then
be scrolling.

## The notifications it writes

The likes and the lineage go in through drizzle rather than through the services
that normally record them, so nothing here has passed the code that would have
announced any of it. `notify()` in `src/index.ts` reproduces that code's rules —
nobody is told about their own drawing, a fork announces the drawing it became —
and only those.

All three states are represented on purpose: the oldest third is read, the next
third opened but not read, and the newest is neither. So a demo account signs in
to a bell that already carries a number, and the panel behind it shows what each
state looks like rather than one uniform wall.

## Adding seed data

The data lives under `src/data/`, one file per table, and `src/index.ts` holds
the insertion logic:

| File                  | Contains                                                               |
| --------------------- | ---------------------------------------------------------------------- |
| `src/data/users.ts`   | `DEMO_USERS` — bylines, with no credential behind                      |
| `src/data/sprites.ts` | `SPRITES`, four per category of `@repo/contract`, plus one `inherited` |

The sprite categories come from `@repo/contract/sprite`, so an entry with an unknown
category fails at `pnpm check-types` rather than at insert time.

One entry carries `inherited: true` and goes in with `author_id` null — a drawing
this gallery took over from the version before it. No gesture in the app creates
such a row, so without it nobody running this locally ever sees an unsigned
byline, and `claim.spec.ts` has nothing to claim. It is the one seed sprite a
spec _consumes_: claiming is one-way, so a run that takes it leaves it authored
until the next `db:seed`. Its author being absent is also why `notify()` skips
it — there is nobody to tell about a like on it. When you drop
the example feature, delete `src/data/sprites.ts` and the block that inserts it.
