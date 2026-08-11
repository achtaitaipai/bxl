import { z } from 'zod';

/**
 * A path inside this app, and nothing else.
 *
 * The one search param an attacker gets to choose is the one a visitor is
 * handed in a link — `?redirect=` on the sign-in route. Feeding it straight to
 * the router is the open-redirect shape: the visitor signs in on the real site
 * and lands somewhere else. TanStack Router goes through the History API, which
 * refuses a cross-origin URL, so today it fails loudly rather than redirecting
 * anywhere; the guard is here so that the pattern stays correct when it is
 * copied to a place that does not have that accident to lean on.
 *
 * A leading `/` is not enough on its own: `//evil.com` is protocol-relative,
 * and browsers normalise the backslash in `/\evil.com` to the same thing.
 */
export const internalPath = z
  .string()
  .refine(
    (value) =>
      value.startsWith('/') &&
      !value.startsWith('//') &&
      !value.startsWith('/\\'),
  );
