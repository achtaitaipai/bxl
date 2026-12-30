# The search service, built from the repository root:
#
#   docker build -f apps/search/Dockerfile -t baxel-search .
#
# Same shape as apps/server/Dockerfile, which explains it. The one difference is
# the base: ONNX Runtime ships a binary built against glibc, and Alpine has none.

FROM node:24-slim AS build
RUN corepack enable
WORKDIR /repo
ENV CI=true
COPY . .
RUN pnpm install --frozen-lockfile --filter @repo/search...
RUN pnpm --filter @repo/search build
RUN pnpm deploy --legacy --filter @repo/search --prod /out
# The package carries its binary for every platform, 300 MB of them, and this
# image is only ever one.
RUN cd "$(realpath /out/node_modules/onnxruntime-node)/bin/napi-v6" \
  && arch="$(node -p process.arch)" \
  && find . -mindepth 2 -maxdepth 2 -type d ! -path "./linux/$arch" -exec rm -r {} +

FROM node:24-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV SEARCH_PORT=3002
# Mounted, not copied: 390 MB that change once a year have no business in an
# image pulled at every release. Without it the service answers 503 and the site
# searches titles.
ENV SEARCH_MODEL_DIR=/model
# The compose file gives this container no way out either.
ENV ORT_DISABLE_TELEMETRY=1

COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /out/dist ./dist

USER node
EXPOSE 3002

CMD ["node", "dist/index.mjs"]
