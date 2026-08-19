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

Then sign in with `demo@example.com` / `demo1234`.

Re-running is a no-op: accounts are looked up by email before being signed up,
and the sprites are skipped entirely as soon as the table holds a single row. To
start over, drop the rows first.

It refuses to run when `NODE_ENV` is `production`, before it touches the
database. `DEMO_PASSWORD` is written down here, so seeding a production database
would not add fixtures — it would publish logins to it.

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

| File                  | Contains                                         |
| --------------------- | ------------------------------------------------ |
| `src/data/users.ts`   | `DEMO_USERS` and the shared `DEMO_PASSWORD`      |
| `src/data/sprites.ts` | `SPRITES`, four per category of `@repo/contract` |

The sprite categories come from `@repo/contract/sprite`, so an entry with an unknown
category fails at `pnpm check-types` rather than at insert time. When you drop
the example feature, delete `src/data/sprites.ts` and the block that inserts it.
