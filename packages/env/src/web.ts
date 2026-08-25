import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

// This package compiles with `types: ["node"]`, so it lacks `vite/client` types.
const viteEnv = (
  import.meta as unknown as { env: Record<string, string | undefined> }
).env;

// `vite build` sets MODE to production, `vite dev` to development.
const isProduction = viteEnv.MODE === 'production';

const serverUrl = z.url();

// PUBLIC_ vars end up in the browser bundle — never put secrets here.
export const env = createEnv({
  clientPrefix: 'PUBLIC_',
  client: {
    // No default in a production build, for the reason BETTER_AUTH_SECRET has
    // none at all: a value that is only ever right on a developer's machine is
    // worse than nothing once it is baked into a bundle, where it points every
    // visitor's browser at a localhost that is not there.
    //
    // `vite build` normally fails before this, on the same variable in
    // `@repo/env/server` — `vite.config.ts` reads it. This is the net under
    // that one: a build waved through with SKIP_ENV_VALIDATION refuses to boot
    // in the browser instead of shipping the wrong URL.
    //
    // The default below is the last resort rather than the usual path:
    // `vite.config.ts` injects whatever `@repo/env/server` resolved, so
    // outside production this variable is already set — derived from
    // SERVER_PORT when the root .env does not spell it out.
    PUBLIC_SERVER_URL: isProduction
      ? serverUrl
      : serverUrl.default('http://localhost:3001'),
    // The app's own address, for the one tag only a search engine reads and
    // only the router knows: a canonical naming the page a visitor is actually
    // on. It cannot be written into index.html — there is one document for
    // every address here, so a canonical baked into it would tell a crawler
    // that every sprite and every profile is a duplicate of the home page,
    // which is strictly worse than declaring nothing at all.
    //
    // Same shape and same reasoning as PUBLIC_SERVER_URL above: no default
    // under a production build, injected through `define` outside one.
    PUBLIC_WEB_URL: isProduction
      ? serverUrl
      : serverUrl.default('http://localhost:3000'),
    // The provider id the sign-in button names, when it is not Google.
    //
    // `pnpm test:e2e` sets it, and nothing else ever does. Google's token
    // endpoint is hardcoded inside better-auth, so a suite cannot stand a fake
    // Google up on localhost — it stands up a real OpenID provider instead, and
    // this is the one line of the app that has to know. Everything after the
    // click is the same code either way: the same callback, the same account
    // linking, the same hook that draws a name.
    //
    // Baked into the bundle like every PUBLIC_ var, so a production build that
    // never sets it cannot be talked into naming anything but Google.
    PUBLIC_E2E_OAUTH_PROVIDER: z.string().optional(),
  },
  runtimeEnv: viteEnv,
  emptyStringAsUndefined: true,
});
