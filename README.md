# Template

A full-stack TypeScript starter: a typed API and a React SPA in a pnpm +
Turborepo monorepo, with an end-to-end example feature (a joke feed) showing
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

Requires Node ≥ 22.12, pnpm 11 and Docker (for the local Postgres).

```sh
cp .env.example .env        # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
pnpm install
pnpm db:up                  # postgres via docker compose
pnpm db:migrate
pnpm db:seed                # demo accounts, enough jokes to scroll, some likes
pnpm dev
```

The web app runs on [http://localhost:3000](http://localhost:3000), the API on
[http://localhost:3001](http://localhost:3001). Sign in with
`demo@example.com` / `demo1234`.

Any of those ports already taken? Change it in `.env` and nothing else: the
URLs that point at them — `CORS_ORIGIN`, `PUBLIC_SERVER_URL`, `DATABASE_URL`,
`TEST_DATABASE_URL` — are derived from the four `*_PORT` variables, and docker
compose reads the same ones. See `packages/env/README.md`.

## Working on two branches at once

```sh
pnpm worktree feat/jokes    # -> ../template-feat-jokes, ready to pnpm dev
```

A worktree is a second checkout of the same repository, and the two things it
does not inherit are exactly the two that stop it from running: `.env` is
gitignored, and pnpm's `node_modules` is a symlink farm that cannot be shared.
The script writes the first — copied from yours, with `SERVER_PORT` and
`WEB_PORT` moved to the first free pair ten apart, so both stacks run at
once — and installs the second.

Postgres is deliberately not duplicated: the two database ports are copied
unchanged, so there is no `db:up` and no `db:migrate` to run here. Both
checkouts then read the same rows, and a migration applied on one branch is
applied for the other. `pnpm test:e2e` (fixed on 4300/4400, and it truncates
every table) and `pnpm storybook` (6006) still expect to be alone on the
machine.

```sh
git worktree remove ../template-feat-jokes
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
  seed/       Demo accounts and demo jokes, run by pnpm db:seed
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
  Importing a value would pull the routers, `@repo/db` and the `pg` driver into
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

pnpm test           # vitest, @repo/api against a real Postgres
pnpm test:e2e       # playwright smoke, @repo/e2e

pnpm db:up          # postgres via docker compose
pnpm db:test:up     # the throwaway database the tests run against
pnpm db:migrate
pnpm db:seed
pnpm db:studio
pnpm auth:generate  # regenerates packages/db/src/schema/auth.ts
```

## Making it yours

1. Search-and-replace the `template` name: root `package.json`,
   `docker-compose.yml` (container + database), `appName` in
   `packages/auth/src/auth.ts`, `app.name` in `packages/i18n/src/locales/fr.ts`.
2. Replace the example: the `joke` feature exists once per tier —
   `packages/contract/src/joke.ts`, `packages/db/src/schema/joke.ts`,
   `packages/api/src/features/joke/`, `apps/web/src/features/joke/`. Copy its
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
docker build -f apps/server/Dockerfile -t template-server .
docker compose --profile app up --build   # the image against the local Postgres
```

Tests come in two tiers, both needing `pnpm db:test:up` first. `pnpm test` runs
`packages/api` against a real throwaway Postgres — the queries are the thing
worth testing, so nothing is mocked. `pnpm test:e2e` drives the app in a browser
over a stack of its own, on its own ports, so it neither touches your data nor
fights a `pnpm dev` you already have running. Before either tier writes, it
requires `TEST_DATABASE_URL` to name a database with a standalone `test` marker
and to differ from `DATABASE_URL` after normalisation. See
`packages/api/README.md` and `packages/e2e/README.md`.

`.github/workflows/ci.yml` runs on every push to `main` and every pull request,
as three jobs side by side: the static checks (`format:check`, `lint`,
`check-types`, `build`, and a diff of every generated file), `pnpm test`, and
`pnpm test:e2e`. Both test jobs copy `.env.example` to `.env` — `docker-compose.yml`
carries no port of its own and interpolates that file — then bring up the
`postgres-test` container and leave `TEST_DATABASE_URL` unset, so it is derived
from the `POSTGRES_TEST_PORT` compose just published.
