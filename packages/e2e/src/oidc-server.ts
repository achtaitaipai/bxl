import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';

/**
 * An OpenID provider the suite owns, standing where Google stands in production.
 *
 * It exists because Better Auth hardcodes `https://oauth2.googleapis.com/token`:
 * a provider's `authorizationEndpoint` can be pointed at localhost, its token
 * exchange cannot. So a suite that wants to drive the real button — rather than
 * forge a session cookie and skip the very code this migration changed — has to
 * drive a real OAuth provider. This is the smallest one that works.
 *
 * What it is *not* is a security boundary or a conformant implementation. It
 * signs nothing, verifies nothing, and hands out a code to whoever asks. That is
 * the point: what the specs are testing is the app's half of the exchange —
 * `/callback/:id`, the anonymous linking, the hook that draws a name, the
 * redirect to `/welcome` — and every one of those runs unchanged whether the
 * other end is this file or Google.
 *
 * `@repo/env/server` refuses to boot with `E2E_OAUTH_ISSUER_URL` set unless
 * `NODE_ENV=test` — which `playwright.config.ts` is the only thing to pass —
 * and that is what keeps this from ever being a second door into a real account.
 */

/**
 * Its own address, read back out of the one the app was given.
 *
 * Read from the environment rather than imported from `#config`, which would be
 * the obvious thing: that module asserts `TEST_DATABASE_URL` is not
 * `DATABASE_URL` the moment it loads, and Playwright starts this process with
 * the two deliberately equal — it hands every `webServer` the same `stackEnv`,
 * where `DATABASE_URL` *is* the test database. The guard would fire on a
 * process that has no database at all.
 *
 * So the address is the contract, and there is one of it: `stackEnv` sets it,
 * `@repo/auth` mounts a provider at it, and this listens on its port.
 */
const ISSUER_URL = process.env.E2E_OAUTH_ISSUER_URL;

if (!ISSUER_URL) {
  throw new Error(
    'E2E_OAUTH_ISSUER_URL is unset. This server is started by ' +
      'playwright.config.ts, which passes it — see packages/e2e/src/config.ts.',
  );
}

const OIDC_PORT = Number(new URL(ISSUER_URL).port);

type Identity = {
  sub: string;
  email: string;
  name: string;
  /**
   * Refuse the next authorisation instead of granting it.
   *
   * What a real provider does when somebody presses « Cancel » on the consent
   * screen: it redirects back with `?error=` and no code. It is the only
   * failure a visitor can actually cause, and the one `sign-in-error.spec.ts`
   * is about.
   */
  refuse?: boolean;
};

/**
 * Who the next sign-in is.
 *
 * One identity for the whole process rather than one per request, because
 * nothing in an OAuth redirect carries a value of the suite's choosing all the
 * way through — the state is Better Auth's and the code is this file's. A spec
 * says who it is about to be, then clicks. Safe because the suite is
 * `workers: 1` and `fullyParallel: false`, which `playwright.config.ts` already
 * requires for the database it shares.
 */
let identity: Identity = {
  sub: 'e2e-default',
  email: 'e2e-default@example.test',
  name: 'E2E Default',
};

/** Codes handed out by `/authorize` and spent by `/token`, once each. */
const codes = new Map<string, Identity>();

/** Access tokens handed out by `/token` and read by `/userinfo`. */
const tokens = new Map<string, Identity>();

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', `http://localhost:${OIDC_PORT}`);

  switch (url.pathname) {
    case '/health':
      return json(response, 200, { ok: true });
    case '/identity':
      return setIdentity(request, response);
    case '/authorize':
      return authorize(url, response);
    case '/token':
      return token(request, response);
    case '/userinfo':
      return userinfo(request, response);
    default:
      return json(response, 404, { error: 'not_found' });
  }
});

/** Who the next `/authorize` will be. The specs' one control over this file. */
function setIdentity(request: IncomingMessage, response: ServerResponse): void {
  void readBody(request)
    .then((body) => {
      const parsed = new URLSearchParams(body);
      const sub = parsed.get('sub');

      if (!sub) return json(response, 400, { error: 'sub_required' });

      identity = {
        sub,
        refuse: parsed.get('refuse') === 'true',
        email: parsed.get('email') ?? `${sub}@example.test`,
        // The name Google would offer, and the name the app throws away — the
        // sign-up hook draws its own. A spec asserting on a byline is asserting
        // that this string did *not* survive.
        name: parsed.get('name') ?? 'Someone From Google',
      };

      return json(response, 200, identity);
    })
    .catch(() => json(response, 400, { error: 'unreadable_body' }));
}

/**
 * The consent screen, minus the consent.
 *
 * A real provider shows a page here and redirects when somebody presses a
 * button. This redirects straight back, which is what makes a spec a single
 * click: Playwright never sees this origin, only the two hops through it.
 */
function authorize(url: URL, response: ServerResponse): void {
  const redirectUri = url.searchParams.get('redirect_uri');
  const state = url.searchParams.get('state');

  if (!redirectUri) return json(response, 400, { error: 'redirect_uri' });

  const back = new URL(redirectUri);

  if (identity.refuse) {
    // No code, and the error a provider sends when consent is withheld. The app
    // reads it off `?error=` on `/sign-in` — see `errorCallbackURL`.
    back.searchParams.set('error', 'access_denied');
  } else {
    const code = randomUUID();
    codes.set(code, identity);
    back.searchParams.set('code', code);
  }

  if (state) back.searchParams.set('state', state);

  response.writeHead(302, { location: back.toString() });
  response.end();
}

/**
 * The exchange. Neither the client secret nor the PKCE verifier is checked —
 * see the note at the top about what this is not.
 *
 * No `id_token` in the answer, deliberately: with one, Better Auth decodes it
 * and never calls `/userinfo`, so the identity would have to be signed to be
 * read. Without one it falls through to the endpoint below, which is the same
 * path Google's own profile read takes.
 */
function token(request: IncomingMessage, response: ServerResponse): void {
  void readBody(request)
    .then((body) => {
      const code = new URLSearchParams(body).get('code');
      const owner = code ? codes.get(code) : undefined;

      if (!code || !owner)
        return json(response, 400, { error: 'invalid_grant' });

      // Once each: a code replayed is a code refused, which is the one bit of
      // OAuth worth honouring here — a callback that fired twice should look
      // like the bug it is rather than sign somebody in again.
      codes.delete(code);

      const accessToken = randomUUID();
      tokens.set(accessToken, owner);

      return json(response, 200, {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: 3600,
        scope: 'email profile',
      });
    })
    .catch(() => json(response, 400, { error: 'unreadable_body' }));
}

/** The profile, in the shape `getUserInfo` reads when there is no id token. */
function userinfo(request: IncomingMessage, response: ServerResponse): void {
  const header = request.headers.authorization ?? '';
  const owner = tokens.get(header.replace(/^Bearer /, ''));

  if (!owner) return json(response, 401, { error: 'invalid_token' });

  return json(response, 200, {
    sub: owner.sub,
    email: owner.email,
    email_verified: true,
    name: owner.name,
  });
}

/**
 * The body, or a rejection — never a promise that quietly never settles.
 *
 * Resolving on `end` alone is what this started as, and a socket that errors
 * mid-body would then leave the response unwritten: the caller waits on
 * `fetch`, `fetch` waits on a server that has stopped answering, and the spec
 * fails thirty seconds later on a Playwright timeout that names none of it.
 * Rejecting turns that into a status at the moment it happens, which is a
 * failure a spec can read.
 */
function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => resolve(body));
    request.on('error', reject);
  });
}

function json(
  response: ServerResponse,
  status: number,
  payload: unknown,
): void {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(payload));
}

server.listen(OIDC_PORT, () => {
  console.log(`e2e OpenID provider on http://localhost:${OIDC_PORT}`);
});
