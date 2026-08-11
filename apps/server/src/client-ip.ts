import { getConnInfo } from '@hono/node-server/conninfo';
import { env } from '@repo/env/server';
import { logger } from '@repo/logger';
import type { Context } from 'hono';

/**
 * How many groups of an IPv6 address to keep — its /64.
 *
 * A residential IPv6 client is handed a whole /64 and may pick a fresh address
 * out of it for every request, so an address is not an identity and a limiter
 * keyed on one counts to infinity. The prefix is. Same subnet Better Auth's own
 * limiter defaults to, so the two agree about who a caller is.
 */
const IPV6_BUCKET_GROUPS = 4;

/**
 * The caller's address, as far as it can be trusted, or undefined when there is
 * nothing to go on.
 *
 * `X-Forwarded-For` is appended to by every proxy on the way in and forged by
 * anyone who feels like it, so the leftmost entry — the one that reads like the
 * client — is exactly the one a client controls. What cannot be forged is the
 * right-hand end: our own proxies wrote those, after the header had already
 * left the caller. `TRUSTED_PROXY_HOPS` says how many entries that is, and the
 * one just past them is the address the outermost proxy actually saw.
 *
 * Left at 0 the header is ignored entirely and the socket peer is used, which
 * is right with nothing in front and wrong behind a proxy — every caller then
 * shares the proxy's address, and with it one rate limit bucket.
 *
 * Returned whole, unbucketed: this is what `apps/server` hands to Better Auth,
 * which does its own normalising and wants an address it can parse.
 */
export function getClientAddress(c: Context): string | undefined {
  if (env.TRUSTED_PROXY_HOPS > 0) {
    const chain = (c.req.header('x-forwarded-for') ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);

    // Negative when the chain is shorter than configured — fewer proxies than
    // TRUSTED_PROXY_HOPS claims — which reads as undefined and falls through to
    // the socket below rather than trusting an entry we cannot place.
    const forwarded = chain.at(chain.length - env.TRUSTED_PROXY_HOPS);
    if (forwarded) return forwarded;
  }

  const address = getConnInfo(c).remote.address;

  // Should not happen over TCP, and is worth a line if it ever does: this is
  // the input both rate limiters key on, and neither of them fails loudly
  // without it. Ours drops the caller into a shared bucket; Better Auth stops
  // limiting the request altogether, silently.
  if (!address) logger.warn('could not resolve the caller address');

  return address;
}

/**
 * The key a caller is rate limited under.
 *
 * `unknown` rather than a throw when there is no address: one shared bucket is
 * a worse limit than a per-caller one, but it is still a limit, and refusing
 * the request outright would turn a missing socket into an outage.
 */
export function getClientBucket(c: Context): string {
  return bucketOf(getClientAddress(c) ?? 'unknown');
}

/**
 * Collapses an IPv6 address onto its /64, and leaves anything else alone.
 */
function bucketOf(ip: string): string {
  if (!ip.includes(':')) return ip;

  // `::ffff:1.2.3.4` — an IPv4 client reaching a dual-stack socket. Node hands
  // these over unmapped often enough that the form is easy to forget about, and
  // truncating one to four groups would put every IPv4 caller in one bucket.
  const mapped = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip);
  if (mapped) return mapped[1]!;

  // `::` stands for however many zero groups it takes to reach eight, so the
  // two sides have to be counted before the address can be cut.
  const [head = '', tail] = ip.split('::');
  const headGroups = head ? head.split(':') : [];
  if (tail === undefined)
    return headGroups.slice(0, IPV6_BUCKET_GROUPS).join(':');

  const tailGroups = tail ? tail.split(':') : [];
  const zeros = Array<string>(
    Math.max(0, 8 - headGroups.length - tailGroups.length),
  ).fill('0');

  return [...headGroups, ...zeros, ...tailGroups]
    .slice(0, IPV6_BUCKET_GROUPS)
    .join(':');
}
