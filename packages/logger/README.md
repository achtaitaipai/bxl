# @repo/logger

Structured logging, built on [pino], and the per-request store that correlates
it. Node only — it reads `@repo/env/server`, and nothing here is meant for the
browser.

It deliberately does not decide _what_ is worth logging. There is no request
middleware here, no error taxonomy, no metrics and no tracing: those belong to
whoever owns the request, which is `apps/server`. This package owns the writer
and the correlation, and stops there.

## Exports

| Import         | Contains                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------ |
| `@repo/logger` | `logger`, `type Logger`, `runWithRequestContext`, `setRequestContext`, `getRequestContext` |

One entry point is enough: the whole package is two files, and both halves are
useless without the other — a `logger` with no store loses the correlation that
is the point of having a store.

```ts
import { logger } from '@repo/logger';

logger.info({ spriteId }, 'sprite published');
// {"level":30,"time":...,"requestId":"7f3c…","userId":"aVx…","spriteId":"…","msg":"sprite published"}
```

`level` is pino's numeric level on the wire — `10` trace through `60` fatal,
`30` being info. An `Error` passed as `err` is serialized with its stack:
`logger.error({ err }, 'message')`.

## Correlation

`apps/server` opens one store per request, around everything else, in
`src/request-log.ts`. Every call to `logger` inside it — from any package, at
any depth — picks up the `requestId` and, once the session is resolved, the
`userId`, through pino's `mixin`.

That is the whole reason for the `AsyncLocalStorage`: no layer has to accept a
logger as an argument. A service in `@repo/api` keeps taking the plain object
its router hands it, and its log lines still join up with the request that
caused them. Adding `"@repo/logger": "workspace:*"` to a package is the only
step needed to log from it.

Stores nest. `@repo/api` opens a second one per tRPC procedure to add
`procedure`, because a batched request resolves several of them concurrently
inside the request's own store — see `packages/api/README.md`. Anything scoped
narrower than a request wants the same treatment: nest, rather than write to a
store shared with work running beside you.

Outside a request — at boot, on shutdown, from a script — the store is simply
absent and the line comes out without those fields. Nothing throws.

## The seam

`src/logger.ts` configures pino once, and its `transport` is the swap point.
Today that means `pino-pretty` in development and plain JSON lines on stdout
everywhere else, which is what a collector reading container output expects.
Shipping logs somewhere else — OpenTelemetry, Loki, Datadog — is a change to
that one option, in that one file.

`redact` is the other thing to know before adding a field to a log call: the
keys listed there are replaced in the output, top level and one level deep, so a
whole `headers` object can be logged without leaking the session cookie. Extend
the list rather than filtering at a call site.

## Environment

`LOG_LEVEL`, from `@repo/env/server`, defaults to `info`. At `debug` the
`/health` request line and the body of every outgoing mail appear too — both are
noisy on purpose, and both are things you want when reproducing something
locally.

[pino]: https://getpino.io
