import { logger } from '@repo/logger';
import type { BetterAuthOptions } from 'better-auth';

// Better Auth writes through its own console logger by default, in its own
// format and outside any request. Handing it this one puts its lines in the
// same shape as everything else — and, because its handler runs inside the
// store the request log opened, carrying the request that caused them.
export const authLogger = {
  // It filters on this threshold before the handler below ever runs, and
  // defaults to `warn`. Pinned to the most verbose level so LOG_LEVEL is the
  // only thing deciding what gets written; two thresholds would only ever
  // disagree.
  level: 'debug',
  log: (level, message, ...args) => {
    // The cause arrives as a trailing argument. Naming it `err` is what makes
    // pino serialize the stack rather than an empty object. Better Auth types
    // these as `any[]`; the annotation narrows them back to `unknown` so the
    // `instanceof` below is what decides, not the declaration.
    const [first, ...rest] = args as unknown[];
    const isError = first instanceof Error;
    const extra = isError ? rest : args;

    logger[level](
      {
        ...(isError && { err: first }),
        ...(extra.length > 0 && { args: extra }),
      },
      message,
    );
  },
} satisfies NonNullable<BetterAuthOptions['logger']>;
