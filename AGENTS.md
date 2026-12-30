<!-- intent-skills:start -->

## Skill Loading

Before editing files for a substantial task:

- Run `pnpm dlx @tanstack/intent@latest list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm dlx @tanstack/intent@latest load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.

<!-- intent-skills:end -->

# Repository guide

A pnpm + Turborepo monorepo. Shared versions live in the `catalog:` of
`pnpm-workspace.yaml` — add dependencies there rather than pinning ranges per
package.

## Layout

```
apps/
  search/     Turns queries and drawings into vectors, for the search; optional
  server/     Hono HTTP transport only — headers, CORS, limits, /health, Better Auth, tRPC mount
  web/        React SPA (Vite, TanStack Router + Query, tRPC client)
packages/
  api/        tRPC routers, split by feature: features/<name>/{router,schema,service}.ts
  auth/       Better Auth config (`.`) and browser client (`./client`)
  contract/   Shared Zod inputs and constants, one subpath per feature
  db/         Drizzle schema + client, migrations committed under drizzle/
  e2e/        Playwright smoke tests, run by pnpm test:e2e
  env/        Validated env (`./server`, `./web`, `./load-env`, `./test-database`)
  i18n/       Typed wording, flat dotted keys, used on both sides
  logger/     Pino logger + the AsyncLocalStorage store that correlates it
  png/        A dependency-free PNG writer, for the pictures in link previews
  seed/       Demo accounts and demo sprites, run by pnpm db:seed
  ui/         Design system (Ark UI + tailwind-variants)
  eslint-config/, typescript-config/
```

Dependencies form a strict DAG: `env` → `db` → `auth` → `api` → `apps/server`.
`i18n`, `contract` and `png` are leaves and may be imported anywhere —
`contract` is what `@repo/ui` reads the sprite palette from, and `png` what
`@repo/api` and `apps/web`'s asset script both draw through; `logger` sits just
above `env` and may be imported by anything server-side; `seed` and `e2e` are
leaf consumers, imported by nothing — `e2e` drives the running app over HTTP
rather than importing it, and takes only `@repo/i18n` and `@repo/env`.

## Conventions

- **Comments and documentation in English**, like the interface itself.
  User-facing wording belongs in `@repo/i18n`, never inline in a component.
- **Comments explain _why_, not _what_.** The existing ones are the de facto
  convention doc — match their density and tone.
- **Business logic lives in `packages/api`**, organised by feature:
  `router.ts` wires tRPC, `service.ts` the logic and drizzle queries, and
  `schema.ts` any zod input the server alone needs. `apps/server` stays a
  transport.
- **The input contract lives in `@repo/contract`** — an enum's values, a field's
  length, the zod object a procedure validates with. Both sides import the same
  object, so a limit exists exactly once. Anything the browser needs as a
  _value_ goes there rather than being retyped next to the form.
- **`apps/search` is optional and stateless.** `@repo/api` calls it over HTTP
  when `SEARCH_SERVICE_URL` is set and searches titles alone otherwise, so
  nothing may come to depend on its answering. Its model is not in the
  repository — see `apps/search/README.md`.
- **`apps/web` mirrors that split** — `app/` shell, `features/<name>/{api,components}`,
  then a shared tier. See `apps/web/README.md` for the rules that go with it.
- **Internal imports use the `#` alias**: `#/lib/trpc` in the apps,
  `#features/sprite/service` in the packages. Never relative. The alias is
  declared in each package.json `imports` map, so every consumer — tsc, Vite,
  tsx, drizzle-kit, the Better Auth CLI — resolves it the same way.
- **Packages ship TypeScript source — there is no build step.** Vite and tsx
  consume it directly; `apps/server` bundles the `@repo/*` packages with
  tsdown for production (`noExternal`), which is why their runtime
  dependencies (@libsql/client, better-auth...) are declared in `apps/server` too.
- **`@repo/api` is imported with `import type` only from the browser** —
  importing a value pulls the routers, `@repo/db` and the libSQL driver into the
  bundle. `packages/api/src/index.ts` is type-only by design, and `@repo/contract`
  is where the browser gets its values instead.
- Each package documents itself in its own `README.md`; read that one first.

## Generators

**Scaffold with `turbo gen`, do not copy a neighbouring file.** The generators
own the parts that are easy to get subtly wrong — the sorted barrel, the `#`
alias, the `exports` map, the router mount, the wording group a key belongs to —
and leave the thinking to you as explicit TODOs. They live in
`turbo/generators/`, and every prompt is answerable positionally with `--args`,
so they run headless.

```sh
pnpm gen                                        # pick from the list

turbo gen ui-component    --args <name> <element> "<variants>"
turbo gen translation-key --args <key> "<wording>"
turbo gen package         --args <name> "<description>" <isomorphic|node|react>
turbo gen feature         --args <name> <plural>
```

| Generator         | Writes                                                                                                                     | Left to you                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `ui-component`    | `packages/ui/src/components/<name>/{index.tsx,<name>.stories.tsx}`, the entry in `src/index.ts`                            | the Tailwind classes — every variant is generated empty                                  |
| `translation-key` | one key in every `packages/i18n/src/locales/*.ts`, in the group its prefix already owns                                    | nothing                                                                                  |
| `package`         | `packages/<name>/` — `package.json`, `tsconfig.json`, `eslint.config.mjs`, `README.md`, `src/index.ts`                     | `pnpm install`, the README TODOs, the `workspace:*` on consumers                         |
| `feature`         | `@repo/contract/<name>` + its `exports` entry, `packages/api/src/features/<name>/{router,service}.ts`, the `root.ts` mount | the drizzle table, `pnpm db:generate && db:migrate`, the query, everything in `apps/web` |

The `ui-component` variants argument is a single spec string —
`variant=solid|outline,size=sm|md` — and may be empty. `feature` takes the
plural explicitly rather than guessing it, and stops at the server: the shape a
query hook should take in `apps/web` varies too much to scaffold.

Two things to know before trusting a run:

- **`turbo gen` exits 0 even when a generator fails.** Read the output: a
  refusal prints `>>> Error` and aborts the remaining actions, so nothing is
  half-written. `pnpm check-types` is the real safety net.
- A generator refuses rather than guesses when the file it edits has drifted
  from its expected shape (barrel, locale map, `appRouter`). Fix it by hand, or
  restore the shape and re-run.

`turbo/generators/` is itself a workspace package (`@repo/generators`), declared
in `pnpm-workspace.yaml` because `turbo gen` reads that path and no other — so
`pnpm lint` and `pnpm check-types` cover the code that writes the conventions
like they cover everything else. The `templates/` are `.hbs` and stay out of
prettier: its `.hbs` parser is for Glimmer, and these emit TypeScript.

## Commands

```sh
pnpm dev            # every app
pnpm lint           # eslint --max-warnings 0 everywhere
pnpm check-types
pnpm build
pnpm format         # prettier --write
pnpm format:check   # prettier --check, what CI runs
pnpm storybook      # @repo/ui
pnpm gen            # turbo gen — see Generators above
pnpm worktree <branch>  # scripts/worktree.sh — see below
pnpm moderator <email>  # grants the moderator role; --revoke takes it back
pnpm search-keys    # recomputes every sprite's search key; --dry-run counts

pnpm test           # vitest, @repo/api against a real SQLite
pnpm test:e2e       # playwright smoke, @repo/e2e

pnpm db:migrate     # creates data/baxel.db if it is not there
pnpm db:seed
pnpm auth:generate  # regenerates packages/db/src/schema/auth.ts
```

Neither tier needs anything started: the database is a file, and both rebuild
their own from the committed migrations at the start of a run. Both point at
`TEST_DATABASE_URL` rather than at `DATABASE_URL`, and before either migrates,
seeds or empties anything, `assertTestDatabaseUrl()` requires a standalone
`test` marker in the file name and checks that the path it resolves to is not
`DATABASE_URL`'s. Two rules go with them:

- **Assert on a `TRPCError`'s `code`, never on its message.** `createCaller`
  skips the HTTP boundary and with it the `errorFormatter`, so a message
  assertion pins `@repo/i18n` wording into a server test.
- **e2e selectors come from `t()`**, so a copy change breaks the spec at the
  same commit it breaks the page.

**A committed migration is append-only** — `migrate()` replays any journal entry
newer than the last it recorded, so editing one in place breaks every database
that already ran it. `pnpm db:migrate` failing on a table that exists means
exactly that: `rm -f data/baxel.db`, then migrate and seed again.

`pnpm worktree <branch>` adds a sibling checkout at `../baxel-<branch>` and
gives it the two things a worktree cannot inherit: a `.env` — copied from the
root one, with `SERVER_PORT` and `WEB_PORT` moved to the first free pair ten
apart — and its own `node_modules`. The free pair is read from the `.env` of
every worktree `git worktree list` knows about rather than probed on the
network, so a checkout that is simply not running still owns its ports. The
database needs no port at all — `DATABASE_URL` defaults to `data/baxel.db` under
whichever checkout `@repo/env` finds — so a worktree gets its own rows, and its
own `pnpm db:migrate && pnpm db:seed` to run. `pnpm test:e2e` (4300/4400) and
`pnpm storybook` (6006) are still one per machine.

`.github/workflows/ci.yml` runs on every push to `main` and every pull request,
as four parallel jobs: the static checks (`format:check`, `lint`,
`check-types`, `build`), one per test tier, and a boot of the production image.
Neither test job starts anything or writes a `.env`: `TEST_DATABASE_URL` is left
unset, so each tier falls back to a file inside the checkout and builds it from
the migrations. A suite that stops honouring that fallback stops running in
CI.
