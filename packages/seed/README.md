# @repo/seed

Fills a fresh database with the demo accounts and the demo jokes, so the home
feed has something to scroll through right after a `pnpm db:migrate`.

This package exports nothing — it exists only to own the script, which is a
`tsx` entry point rather than a library. It sits at the end of the dependency
chain (`env` → `db` → `auth` → `seed`) because the accounts are created through
Better Auth, and `@repo/db` cannot import `@repo/auth` without a cycle.

```sh
pnpm db:seed       # demo accounts + demo jokes; safe to re-run
```

Then sign in with `demo@example.com` / `demo1234`.

Re-running is a no-op: accounts are looked up by email before being signed up,
and the jokes are skipped entirely as soon as the table holds a single row. To
start over, drop the rows first.

It refuses to run when `NODE_ENV` is `production`, before it touches the
database. `DEMO_PASSWORD` is written down here, so seeding a production database
would not add fixtures — it would publish logins to it.

## Adding seed data

The data lives under `src/data/`, one file per table, and `src/index.ts` holds
the insertion logic:

| File                | Contains                                      |
| ------------------- | --------------------------------------------- |
| `src/data/users.ts` | `DEMO_USERS` and the shared `DEMO_PASSWORD`   |
| `src/data/jokes.ts` | `JOKES`, ten per category of `@repo/contract` |

The joke categories come from `@repo/contract/joke`, so an entry with an unknown
category fails at `pnpm check-types` rather than at insert time. When you drop
the example feature, delete `src/data/jokes.ts` and the block that inserts it.
