import { createRequire } from 'node:module';
import { env } from '@repo/env/server';
import { pino } from 'pino';
import { getRequestContext } from '#context';

// Anything under one of these keys is replaced before it reaches the output. A
// request log that leaks a session cookie is worse than no request log, and the
// nested form covers the common `{ headers: { cookie } }` shape.
const REDACTED = [
  'cookie',
  'authorization',
  'password',
  'token',
  '*.cookie',
  '*.authorization',
  '*.password',
  '*.token',
];

export const logger = pino({
  level: env.LOG_LEVEL,
  // Every line carries the request it belongs to without a single caller
  // passing it down: the fields come from the store the server opened. This is
  // what lets a service in @repo/api keep taking plain objects and still log
  // something an operator can correlate.
  //
  // Spread, not the store itself: pino merges with `Object.assign(mixin, logged)`
  // and would otherwise write every logged field back into the store, leaving
  // the next line of the same request carrying the previous one's fields.
  mixin: () => ({ ...getRequestContext() }),
  redact: { paths: REDACTED, censor: '[redacted]' },
  // The one swap point. `pino-pretty` runs in a worker thread and is a
  // devDependency; production writes JSON lines to stdout, which is what a
  // collector expects anyway. Point this at a transport — OpenTelemetry, Loki,
  // Datadog — when the logs need to go somewhere other than the process output.
  transport: prettyTransport(),
});

/**
 * Pretty output, but only when it can actually be loaded.
 *
 * `NODE_ENV` defaults to `development`, and `pino-pretty` is a devDependency
 * absent from a production install — so a deployment that forgets to set the
 * variable would die on the first line pino writes, with `unable to determine
 * transport target for "pino-pretty"`. That message names neither the variable
 * that caused it nor the fact that a package is missing, and it happens inside a
 * worker thread at import time, before anything of ours can explain itself.
 *
 * An environment without pino-pretty installed is an environment that wanted
 * JSON, so falling back to it is both the safe answer and the right one.
 */
function prettyTransport() {
  if (env.NODE_ENV !== 'development') return undefined;

  try {
    createRequire(import.meta.url).resolve('pino-pretty');
  } catch {
    return undefined;
  }

  return {
    target: 'pino-pretty',
    options: { colorize: true, translateTime: 'HH:MM:ss' },
  };
}

export type Logger = typeof logger;
