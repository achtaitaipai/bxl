# Baxel

A full-stack TypeScript starter: a typed API and a React SPA in a pnpm +
Turborepo monorepo, with an end-to-end example feature (a pixel-art sprite feed) showing
where each kind of code belongs.

## Stack

| Concern    | Choice                                                                     |
| ---------- | -------------------------------------------------------------------------- |
| API        | [tRPC 11](https://trpc.io) on [Hono](https://hono.dev), Node server        |
| Database   | PostgreSQL + [Drizzle ORM](https://orm.drizzle.team), migrations committed |
| Auth       | [Better Auth](https://better-auth.com), email + password                   |
| Front end  | React 19, Vite, TanStack Router / Query / Form                             |
| Styling    | Tailwind CSS 4 + [Ark UI](https://ark-ui.com), Storybook for `@repo/ui`    |
| Validation | Zod schemas shared by server and browser (`@repo/contract`)                |
| Wording    | Typed i18n (`@repo/i18n`), French locale out of the box                    |
| Env        | Validated at startup (`@repo/env`), single root `.env`                     |

## Getting started

Requires Node ≥ 22.12 and pnpm 11. No database to install: SQLite is a file
under `data/`, created by the migration below.

```sh
cp .env.example .env        # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
pnpm install
pnpm db:migrate
pnpm db:seed                # demo accounts, enough sprites to scroll, some likes
pnpm dev
```

The web app runs on [http://localhost:3000](http://localhost:3000), the API on
[http://localhost:3001](http://localhost:3001). Sign in with
`demo@example.com` / `demo1234`.

`pnpm db:migrate` failing on a table that already exists means the migration
history moved under a database you already had — the baseline was regenerated
rather than added to. Throw it away and rebuild: `rm -f data/baxel.db` and run
the two commands above again. See `packages/db/README.md`.

Any of those ports already taken? Change it in `.env` and nothing else: the
URLs that point at them — `CORS_ORIGIN`, `PUBLIC_SERVER_URL`, `DATABASE_URL`,
`TEST_DATABASE_URL` — are derived from the four `*_PORT` variables, and docker
compose reads the same ones. See `packages/env/README.md`.

## Working on two branches at once

```sh
pnpm worktree feat/sprites  # -> ../baxel-feat-sprites, ready to pnpm dev
```

A worktree is a second checkout of the same repository, and the two things it
does not inherit are exactly the two that stop it from running: `.env` is
gitignored, and pnpm's `node_modules` is a symlink farm that cannot be shared.
The script writes the first — copied from yours, with `SERVER_PORT` and
`WEB_PORT` moved to the first free pair ten apart, so both stacks run at
once — and installs the second.

The database follows the checkout rather than being shared: `DATABASE_URL`
defaults to `data/baxel.db` under whichever root `@repo/env` finds, so the
worktree gets its own rows — and its own `pnpm db:migrate && pnpm db:seed` to
run. A migration on one branch cannot reach the other's data. `pnpm test:e2e`
(fixed on 4300/4400) and `pnpm storybook` (6006) still expect to be alone on the
machine.

```sh
git worktree remove ../baxel-feat-sprites
```

## Layout

```
apps/
  server/     Hono HTTP transport only — CORS, /health, Better Auth, tRPC mount
  web/        React SPA (Vite, TanStack Router + Query, tRPC client)
packages/
  api/        tRPC routers, split by feature: features/<name>/{router,schema,service}.ts
  auth/       Better Auth config (`.`) and browser client (`./client`)
  contract/   Shared Zod inputs and constants, one subpath per feature
  db/         Drizzle schema + client, migrations committed under drizzle/
  env/        Validated env (`./server`, `./web`, `./load-env`, `./test-database`)
  i18n/       Typed wording, flat dotted keys, used on both sides
  logger/     Pino logs + request correlation context
  seed/       Demo accounts and demo sprites, run by pnpm db:seed
  ui/         Design system (Ark UI + tailwind-variants)
  eslint-config/, typescript-config/
```

Dependencies form a strict DAG: `env` → `db` → `auth` → `api` → `apps/server`.
`i18n` and `contract` are leaves and may be imported anywhere; `seed` is a leaf
consumer, downstream of `auth` and imported by nothing.

Packages ship TypeScript source — there is no build step and no `tsc --watch`.
Vite and tsx consume the source directly; `apps/server` bundles the `@repo/*`
packages with [tsdown](https://tsdown.dev) for production.

Two rules carry most of the design — see [`AGENTS.md`](AGENTS.md) for the rest:

- **The input contract lives in `@repo/contract`.** An enum's values, a field's
  length, the zod object a procedure validates with: both sides import the same
  object, so a limit exists exactly once.
- **`@repo/api` is imported with `import type` only from the browser.**
  Importing a value would pull the routers, `@repo/db` and the libSQL driver into
  the bundle; everything the browser needs as a value is in `@repo/contract`.

Each package documents itself in its own `README.md`.

## Commands

```sh
pnpm dev            # every app
pnpm lint           # eslint --max-warnings 0 everywhere
pnpm check-types
pnpm build
pnpm format         # prettier --write
pnpm format:check   # prettier --check, what CI runs
pnpm storybook      # @repo/ui
pnpm worktree <branch>  # a second checkout on its own ports, see above

pnpm test           # vitest, @repo/api against a real SQLite
pnpm test:e2e       # playwright smoke, @repo/e2e

pnpm db:migrate     # creates data/baxel.db if it is not there
pnpm db:seed
pnpm db:studio
pnpm auth:generate  # regenerates packages/db/src/schema/auth.ts
```

## Making it yours

1. Search-and-replace the `baxel` name: root `package.json`,
   `docker-compose.yml` (container + volume), the database file name in
   `packages/env/src/database-url.ts`, `appName` in
   `packages/auth/src/auth.ts`, `app.name` in `packages/i18n/src/locales/fr.ts`.
2. Replace the example: the `sprite` feature exists once per tier —
   `packages/contract/src/sprite.ts`, `packages/db/src/schema/sprite.ts`,
   `packages/api/src/features/sprite/`, `apps/web/src/features/sprite/`. Copy its
   shape for your first real feature, then delete it (and the seed data in
   `packages/seed/src/data/`).
3. Wire a real email provider in `packages/auth/src/email.ts` — the default
   transport only logs.
4. Before deploying, read the Deployment section of
   [`apps/server/README.md`](apps/server/README.md): the image builds from the
   repo root, migrations run either at boot or as a release step, and
   `TRUSTED_PROXY_HOPS` / `AUTH_COOKIE_SAME_SITE` both want settling. A shutdown
   requested during a boot migration waits for that migration to finish, then
   exits without opening the server port.

```sh
docker build -f apps/server/Dockerfile -t baxel-server .
docker compose --profile app up --build   # on its own sqlite-data volume
```

Tests come in two tiers, and neither needs anything started. `pnpm test` runs
`packages/api` against a real SQLite — the queries are the thing worth testing,
so nothing is mocked — rebuilding its database file from the committed
migrations at the start of every run. `pnpm test:e2e` drives the app in a
browser over a stack of its own, on its own ports, so it neither touches your
data nor fights a `pnpm dev` you already have running. Before either tier
writes, it requires `TEST_DATABASE_URL` to name a file with a standalone `test`
marker and to resolve to something other than `DATABASE_URL`. See
`packages/api/README.md` and `packages/e2e/README.md`.

`.github/workflows/ci.yml` runs on every push to `main` and every pull request,
as four jobs side by side: the static checks (`format:check`, `lint`,
`check-types`, `build`, and a diff of every generated file), `pnpm test`,
`pnpm test:e2e`, and a boot of the production image. The two test jobs install
and run — no service to wait for, and `TEST_DATABASE_URL` left unset so each
tier falls back to a file inside the checkout.
