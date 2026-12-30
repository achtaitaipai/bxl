# Baxel

A gallery of 8×8 pixel sprites. You draw one in the browser, publish it under
its own address, and it joins a feed anyone can browse, filter and like. The
interface, the code and its documentation are all in English.

## What it does

- **Draw.** An 8×8 artboard, ten colours plus transparent, three tools — pen,
  fill, move — undo and redo, rotate and mirror, a grid overlay and a fullscreen
  mode. A whole sprite is 64 characters, one per pixel.
- **Publish.** A sprite gets a slug derived from its title and a public page at
  `/s/<slug>`. A draft is invisible — the feed skips it, the search never matches
  it, its address answers a 404 to everyone but its author — and publishing only
  goes one way, because an address handed around is never taken back.
- **Browse.** The feed filters by category, orders by newest, by likes, by
  dominant colour or by a shuffle you can share, and paginates on a keyset. Filter, ordering and shuffle seed all live in the URL, so a view
  survives a reload and can be sent to someone.
- **Search.** By title, and by what the drawings show: « flag » finds the ones
  nobody titled so, in French or in English, misspelt or not. The wall follows
  as you type.
- **Like.** Signed in, or as a guest — an anonymous session is enough — and a
  like clicked while signed out is replayed once the visitor signs in.
- **Keep.** A sprite downloads as a PNG, rasterised in the browser from the
  sixty-four characters already on the page.
- **Share.** A sprite's address unfurls into a card carrying that drawing and
  its title — the picture drawn server-side from the same sixty-four characters,
  by an encoder with no dependencies. A draft never unfurls, for the reason its
  page never opens.

No two published sprites hold the same drawing: the gallery is a place where no
two tiles look alike, and the database says so rather than the service.

## Stack

| Concern    | Choice                                                                          |
| ---------- | ------------------------------------------------------------------------------- |
| API        | [tRPC 11](https://trpc.io) on [Hono](https://hono.dev), Node server             |
| Database   | SQLite (libSQL) + [Drizzle ORM](https://orm.drizzle.team), migrations committed |
| Auth       | [Better Auth](https://better-auth.com), Google only, guest sessions             |
| Front end  | React 19, Vite, TanStack Router / Query / Form                                  |
| Styling    | Tailwind CSS 4 + [Ark UI](https://ark-ui.com), Storybook for `@repo/ui`         |
| Validation | Zod schemas shared by server and browser (`@repo/contract`)                     |
| Wording    | Typed i18n (`@repo/i18n`), English locale                                       |
| Env        | Validated at startup (`@repo/env`), single root `.env`                          |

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
[http://localhost:3001](http://localhost:3001).

Signing in wants a Google OAuth client of your own: create one at
[the credentials console](https://console.cloud.google.com/apis/credentials),
register `http://localhost:3001/api/auth/callback/google` as an authorised
redirect URI, and put the pair in `.env` as `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`. Until then « Continue as a guest » opens a session that
can draw and publish like any other — and keeps everything it drew when it later
becomes an account. The seeded accounts cannot be signed into at all; they are
there to fill the feed.

`pnpm db:migrate` failing on a table that already exists means the migration
history moved under a database you already had — the baseline was regenerated
rather than added to. Throw it away and rebuild: `rm -f data/baxel.db` and run
the two commands above again. See `packages/db/README.md`.

Any of those ports already taken? Change it in `.env` and nothing else: the
URLs that point at them — `CORS_ORIGIN`, `PUBLIC_WEB_URL`, `PUBLIC_SERVER_URL`,
`DATABASE_URL`, `TEST_DATABASE_URL` — are derived from the four `*_PORT` variables, and docker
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
  search/     Turns queries and drawings into vectors, for the search; optional
  server/     Hono HTTP transport only — CORS, /health, Better Auth, tRPC mount
  web/        React SPA (Vite, TanStack Router + Query, tRPC client)
packages/
  api/        tRPC routers, split by feature: features/<name>/{router,schema,service}.ts
  auth/       Better Auth config (`.`) and browser client (`./client`)
  contract/   Shared Zod inputs and constants, one subpath per feature
  db/         Drizzle schema + client, migrations committed under drizzle/
  e2e/        Playwright smoke tests, run by pnpm test:e2e
  env/        Validated env (`./server`, `./web`, `./load-env`, `./test-database`)
  i18n/       Typed wording, flat dotted keys, used on both sides
  logger/     Pino logs + request correlation context
  png/        A dependency-free PNG writer, for the pictures in link previews
  seed/       Demo accounts and demo sprites, run by pnpm db:seed
  ui/         Design system (Ark UI + tailwind-variants), the pixel editor included
  eslint-config/, typescript-config/
```

Dependencies form a strict DAG: `env` → `db` → `auth` → `api` → `apps/server`.
`i18n`, `contract` and `png` are leaves and may be imported anywhere —
`contract` is what `@repo/ui` reads the sprite palette from, and `png` what
`@repo/api` and `apps/web`'s asset script both draw through; `seed` and `e2e`
are leaf consumers, imported by nothing.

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
pnpm gen            # turbo gen — scaffolds a feature, a package, a ui component, a wording key
pnpm worktree <branch>  # a second checkout on its own ports, see above

pnpm test           # vitest, @repo/api against a real SQLite
pnpm test:e2e       # playwright smoke, @repo/e2e

pnpm db:migrate     # creates data/baxel.db if it is not there
pnpm db:generate    # a migration from the drizzle schema
pnpm db:seed
pnpm db:studio
pnpm auth:generate  # regenerates packages/db/src/schema/auth.ts
```

Scaffold with `pnpm gen` rather than copying a neighbouring file: the generators
own the parts that are easy to get subtly wrong — the sorted barrel, the `#`
alias, the `exports` map, the router mount, the wording group a key belongs to.
They live in `turbo/generators/`; [`AGENTS.md`](AGENTS.md) says what each one
writes and what it leaves to you.

## Tests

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

## Deployment

Baxel runs at [baxel.art](https://baxel.art), with the API on `api.baxel.art`,
on one DigitalOcean droplet behind Caddy. **The droplet compiles nothing**: it
has 1 GB of memory, so CI builds the images, pushes them to `ghcr.io`, and the
machine pulls. Every green commit on `main` leaves a set of images tagged with
its sha; putting one live is a button in the Actions tab, which is also what
makes rolling back a matter of naming an older tag.

The server is transport for the API and does not serve the browser app, hence an
image for each — and a third for the search, which the site can do without:

```sh
docker build -f apps/server/Dockerfile -t baxel-server .
docker build -f apps/web/Dockerfile \
  --build-arg PUBLIC_SERVER_URL=https://api.baxel.art \
  --build-arg PUBLIC_WEB_URL=https://baxel.art -t baxel-web .
docker build -f apps/search/Dockerfile -t baxel-search .

docker compose --profile app up --build   # the API, on its own sqlite-data volume
```

All build from the repo root: the server bundle inlines every `@repo/*`
package, and the browser one imports several. Both addresses are arguments
rather than variables because Vite substitutes them into the image — the API's
into the bundle, the app's own into the head of `index.html`, where it is the
absolute `og:url` a link preview is built from. That image belongs to one
environment and cannot be promoted to another.

[`deploy/README.md`](deploy/README.md) is the operational half: what lives
where, provisioning a droplet from nothing, the day-to-day commands, rolling
back, and backing up. Read the Deployment section of
[`apps/server/README.md`](apps/server/README.md) alongside it — migrations run
either at boot or as a release step, and `TRUSTED_PROXY_HOPS` /
`AUTH_COOKIE_SAME_SITE` both want settling. A shutdown requested during a boot
migration waits for that migration to finish, then exits without opening the
server port.

Nothing sends email, and nothing needs to. The two callers there ever were —
a password reset and an address verification — went with the passwords: Google
is the only door, so recovering an account is Google's problem and the address
arrives already verified. Notifications live in the `notification` table and are
pushed over SSE. The day a transactional mail is genuinely wanted — an account
closed, a drawing taken down — a transport has to be chosen; until then there is
no stub pretending one exists.

## Licence

The code is released under the [MIT licence](LICENSE). The word lists a random
title is drawn from are someone else's, under an MIT licence of their own — see
[`apps/web/src/features/sprite/words/`](apps/web/src/features/sprite/words/LICENSE.md).

The drawings are a separate matter. A sprite published on Baxel is released by
its author under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), which the server
stamps on the row at publication; the code's licence says nothing about them.

Contributions are welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md). To report
a vulnerability, see [`SECURITY.md`](SECURITY.md) rather than opening an issue.
