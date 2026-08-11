# The API server, built from the repository root:
#
#   docker build -f apps/server/Dockerfile -t baxel-server .
#
# The context is the whole workspace because the `@repo/*` packages ship
# TypeScript source with no build step of their own — tsdown inlines them, so the
# build needs all of them present, not just this app.

FROM node:24-alpine AS base
# Corepack reads `packageManager` from the root package.json, so the image uses
# the same pnpm as every developer. pnpm 11 is not optional here: the workspace
# file uses `allowBuilds:`, which earlier majors do not read.
RUN corepack enable
WORKDIR /repo
# pnpm asks before purging a modules directory and aborts when there is no TTY.
ENV CI=true

FROM base AS build
# The whole workspace in one layer rather than a hand-listed set of manifests.
# Listing them would cache the install better, but `turbo gen package` creates
# new ones — and a Dockerfile that silently omits a package it has never heard of
# fails at runtime, long after the build said it was fine. `.dockerignore` is
# what keeps this cheap.
COPY . .
# `<pkg>...` is that package and its dependencies, so this installs the server's
# subtree and skips the rest of the workspace — storybook and playwright alone
# are ~150 MB of tooling this image never builds. Still no hand-listing: a new
# `@repo/*` package joins the subtree the moment @repo/server depends on it,
# which is the same reason the COPY above takes everything.
RUN pnpm install --frozen-lockfile --filter @repo/server...
RUN pnpm --filter @repo/server build
# Flattens this app and its production dependencies into a self-contained tree.
# `--legacy` because pnpm 10+ otherwise requires injected workspace dependencies;
# `--prod` drops tsdown, tsx, eslint and — deliberately — pino-pretty.
RUN pnpm deploy --legacy --filter @repo/server --prod /out

FROM node:24-alpine AS runtime
WORKDIR /app

# Not development, and said out loud: the logger picks its transport from this,
# and `@repo/env` drops every localhost default when it reads `production`, so a
# missing DATABASE_URL fails on the first line of the log instead of writing a
# database file into the image and losing it with the container.
ENV NODE_ENV=production
ENV SERVER_PORT=3001
# The bundle inlines @repo/db, so at runtime it cannot resolve
# `packages/db/drizzle` relative to itself — it would look beside dist/. This is
# the path it uses instead.
ENV DRIZZLE_MIGRATIONS_DIR=/app/drizzle

COPY --from=build --chown=node:node /out/node_modules ./node_modules
# The whole folder: tsdown emits a shared chunk beside the two entry points.
COPY --from=build --chown=node:node /out/dist ./dist
COPY --from=build --chown=node:node /repo/packages/db/drizzle ./drizzle

# Where DATABASE_URL points, and where a volume is meant to be mounted. Created
# here because the process runs as `node`: libsql creates the database file, but
# not a directory it has no permission to write in.
RUN mkdir -p /app/data && chown node:node /app/data

USER node
EXPOSE 3001

# Readiness, not liveness: this is what tells compose and an orchestrator that
# the app can actually answer, which for this app means it has a database.
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${SERVER_PORT}/ready" || exit 1

# Exec form, so node is PID 1 and receives SIGTERM directly — the graceful
# shutdown in src/index.ts is already written for it and needs no init wrapper.
# Run migrations as a release step with: node dist/migrate.mjs
CMD ["node", "dist/index.mjs"]
