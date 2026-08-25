# The browser app, built from the repository root:
#
#   docker build -f apps/web/Dockerfile \
#     --build-arg PUBLIC_SERVER_URL=https://api.baxel.art -t baxel-web .
#
# Same context as apps/server/Dockerfile and for the same reason: the `@repo/*`
# packages ship TypeScript source, so the build needs the workspace present.
#
# The result is a web server holding static files. It is one image per API
# origin — see the build stage below — so it cannot be promoted from one
# environment to another the way the server image can.

FROM node:24-alpine AS build
RUN corepack enable
WORKDIR /repo
ENV CI=true
COPY . .
# `<pkg>...` is that package and its dependencies. It costs more than the
# server's subtree does — @repo/ui brings storybook along, which this build
# never runs — but the alternative is hand-listing manifests, and a list that
# has never heard of a package `turbo gen package` created fails at build time
# rather than here.
RUN pnpm install --frozen-lockfile --filter @repo/web...

# The address of the API, substituted into the bundle as a literal.
# `vite.config.ts` injects it through `define`, so it is fixed when these bytes
# are written and never read again: this image belongs to one environment.
ARG PUBLIC_SERVER_URL
ENV PUBLIC_SERVER_URL=$PUBLIC_SERVER_URL

# The app's own address, for the same reason and with the same consequence.
# `vite.config.ts` writes it into index.html as the absolute og:url and og:image
# a link preview needs — a crawler unfurling a shared address has no origin of
# its own to resolve a relative path against, so a build that was handed the
# wrong one hands every preview to the wrong site.
ARG PUBLIC_WEB_URL
ENV PUBLIC_WEB_URL=$PUBLIC_WEB_URL

# Below the install rather than beside it: `pnpm install` under
# NODE_ENV=production skips devDependencies, and vite is one of them.
#
# Said out loud rather than left to `vite build`, because it is what drops every
# localhost default in `@repo/env/server` — which `vite.config.ts` imports. That
# is the whole point: with the defaults gone, a build that was not told the API
# address fails here, loudly, instead of emitting a bundle that points every
# visitor's browser at a localhost that is not there.
ENV NODE_ENV=production

# The four the schema demands and the browser never sees. `envPrefix: 'PUBLIC_'`
# is what keeps them out of the bundle, and `define` injects PUBLIC_SERVER_URL
# alone — so these are values that satisfy a validator, not configuration.
#
# Real ones rather than SKIP_ENV_VALIDATION, which would wave the build through
# with `define` empty: `@repo/env/web` has no production default either, so that
# bundle throws on load in the browser. Passing the schema is what proves
# PUBLIC_SERVER_URL above is a URL at all.
#
# On the command rather than as ENV instructions, which would outlive the build
# in this stage's metadata — and which buildkit warns about by name for the two
# ending in SECRET, rightly enough that the warning should stay meaningful.
RUN CORS_ORIGIN=https://build.invalid \
    DATABASE_URL=file:/tmp/build.db \
    BETTER_AUTH_SECRET=build-only-never-signs-anything-ever \
    GOOGLE_CLIENT_ID=build-only \
    GOOGLE_CLIENT_SECRET=build-only \
    pnpm --filter @repo/web build

FROM caddy:2-alpine AS runtime
COPY apps/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/web/dist /srv

EXPOSE 80

# There is no database behind this one and nothing to be un-ready for, so it
# asks for the document it would serve anyone: a 200 here means the files are
# where the Caddyfile looks for them.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ || exit 1
