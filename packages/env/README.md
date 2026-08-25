# @repo/env

Typed, validated environment variables built on `@t3-oss/env-core` and Zod. Every
package reads from the single `.env` at the repository root (see `.env.example`).

## Exports

| Import                    | Use in                | Contains                                                                                                                                                             |
| ------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@repo/env/server`        | Node code             | `SERVER_PORT`, `WEB_PORT`, `CORS_ORIGIN`, `PUBLIC_WEB_URL`, `PUBLIC_SERVER_URL`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `TRUSTED_PROXY_HOPS`, `LOG_LEVEL`, `NODE_ENV` |
| `@repo/env/web`           | Browser code          | `PUBLIC_SERVER_URL`, `PUBLIC_WEB_URL` (only `PUBLIC_`-prefixed vars)                                                                                                 |
| `@repo/env/load-env`      | Entry points, configs | Loads the root `.env` into `process.env` (side effect)                                                                                                               |
| `@repo/env/test-database` | Test harnesses        | `TEST_DATABASE_URL`, before any schema and without `@repo/db` in tow                                                                                                 |

Client variables use the `PUBLIC_` prefix (not `VITE_`) — they end up in the browser
bundle, so never put secrets there. `apps/web/vite.config.ts` sets
`envPrefix: 'PUBLIC_'` and points `envDir` at the monorepo root.

Validation fails fast at startup. Set `SKIP_ENV_VALIDATION=1` to bypass it (e.g. for a
Docker build without secrets) — server side only.

Most variables carry a development default. `BETTER_AUTH_SECRET` deliberately does
not: a fallback secret would silently ship to production. A fresh clone therefore
needs it set (`openssl rand -base64 32`) before anything that imports
`@repo/env/server` will run.

## Ports are the source of truth

Two ports — `SERVER_PORT` and `WEB_PORT` — are written once, in the root `.env`,
and every localhost URL is built from them in `src/ports.ts`:

| Port          | Read by                    | Derives                         |
| ------------- | -------------------------- | ------------------------------- |
| `WEB_PORT`    | Vite, `docker-compose.yml` | `CORS_ORIGIN`, `PUBLIC_WEB_URL` |
| `SERVER_PORT` | the server, compose        | `PUBLIC_SERVER_URL`             |

So moving the API off 3001 is one line, not three. The derived variables stay
overridable — spelling one out in `.env` wins, which is what a deployment does.

`docker-compose.yml` reads the same two variables and keeps no fallback for
them: `${SERVER_PORT:?…}`, not `${SERVER_PORT:-3001}`. A default there would be
a second copy of a number this package already owns, and the day the two
disagree the symptom is a container published on a port nothing connects to. So
compose stops on the variable's name instead, and `cp .env.example .env` is what
every clone that runs compose does first.

The number on the right of a port mapping is not part of this: `3001` is the
port _inside_ the image, fixed by the Dockerfile's `ENV SERVER_PORT`. It is not
a knob and stays literal.

The database is not in that table because it is not on a port: `DATABASE_URL` is
a `file:` path, and `src/database-url.ts` is what builds it — under the checkout
`src/load-env.ts` found, so it holds whatever directory a command runs from and
gives each `git worktree` a database of its own.

`PUBLIC_SERVER_URL` needs one extra hop to reach the browser: Vite only exposes
`PUBLIC_` variables it finds in the environment, and a derived default is not
there. `apps/web/vite.config.ts` injects the resolved value through `define`, so
the bundle follows `SERVER_PORT` like everything else.

Two ports keep a hard-coded value on purpose: `packages/e2e/src/config.ts` runs
its stack on 4300 and 4400 so `pnpm test:e2e` never fights a `pnpm dev`.

Four defaults are only ever right on a developer's machine, and exist only
outside production: `CORS_ORIGIN`, `PUBLIC_WEB_URL`, `PUBLIC_SERVER_URL` and
`DATABASE_URL`. Falling back to `localhost` in a deployed app fails late and
vaguely — a request that never connects, an origin that rejects every browser, a
link preview pointing at a machine only its author has — where a missing
variable is named on the first line of the log. What counts as production is
`NODE_ENV` on the server and Vite's `MODE` in the browser.

`PUBLIC_SERVER_URL` is checked twice, because its value is baked into the bundle and
a wrong one is only visible in a visitor's console. `vite build` sets
`NODE_ENV=production` before loading `apps/web/vite.config.ts`, which reads
`@repo/env/server` — so the build itself fails on the missing variable. A build
waved through with `SKIP_ENV_VALIDATION=1`, as CI does, is caught by `src/web.ts`
instead: the app throws on load rather than calling localhost.

| Variable             | Development                     | Production |
| -------------------- | ------------------------------- | ---------- |
| `BETTER_AUTH_SECRET` | required                        | required   |
| `CORS_ORIGIN`        | derived from `WEB_PORT`         | required   |
| `PUBLIC_WEB_URL`     | derived from `WEB_PORT`         | required   |
| `PUBLIC_SERVER_URL`  | derived from `SERVER_PORT`      | required   |
| `DATABASE_URL`       | `data/baxel.db` in the checkout | required   |
| `TEST_DATABASE_URL`  | `data/baxel-test.db`            | —          |
| everything else      | default                         | default    |

`TEST_DATABASE_URL` is the one variable checked for what it names rather than
for being there: `assertTestDatabaseUrl()` refuses a file name without a
standalone `test` marker, and refuses a path that resolves to `DATABASE_URL`'s —
comparing the file libsql would open, not what the two strings look like, so a
relative path or a `file://` spelling cannot disguise one as the other.
`:memory:` is exempt, having nothing on disk to protect. Both test tiers call it
before writing anything, because both wipe the database they are pointed at.

`TRUSTED_PROXY_HOPS` is a count rather than a flag, and the one variable whose
default is only right on a machine with nothing in front of it. It decides which
entry of `X-Forwarded-For` is taken for the caller, so both rate limiters are
keyed on whatever it says — `apps/server/README.md` says why.

## Adding a variable

1. Add it to the schema in `src/server.ts` and/or `src/web.ts`.
2. Add it to the root `.env.example`.
3. Declare it in the consuming app's `turbo.json` (`tasks.build.env` and
   `tasks.dev.env`), otherwise Turbo ignores it for cache keys and
   `turbo/no-undeclared-env-vars` reports a warning.

If it is a URL pointing at something in this repository, build its development
default out of a port in `src/ports.ts` rather than typing the number again —
and declare that port next to the variable in `turbo.json`, since it is now part
of the same input.
