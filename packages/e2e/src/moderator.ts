import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { Browser, Page } from '@playwright/test';
import { openAccount, signIn } from '#sign-in';
// Imported for `stackEnv`, and for the `assertTestDatabaseUrl` it runs on the
// way: nothing here may write to a database before that check has passed.
import { stackEnv } from '#config';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

/**
 * Grants the moderator role the only way the app grants it.
 *
 * Through the CLI a person would run rather than through a client of its own,
 * for the reason this whole tier exists: `pnpm moderator` *is* the feature, and
 * a spec that wrote the column itself would prove the interface works for a
 * role nothing in production can hand out. The same call `global-setup.ts`
 * makes for the migrator and the seed.
 *
 * The role rides in the session cookie, which Better Auth signs and then reads
 * back for five minutes without touching the table — so a browser already
 * signed in goes on being a member for those five minutes, reload or no reload.
 * `signInAsModerator` below is what specs should use; this is the half of it
 * that is the actual feature.
 */
export function promote(email: string): void {
  execFileSync('pnpm', ['--filter', '@repo/server', 'moderator', email], {
    cwd: repoRoot,
    env: { ...process.env, ...stackEnv },
    stdio: 'inherit',
  });
}

/**
 * A browser signed in as a moderator, the long way round — which is the only
 * way round there is.
 *
 * Three steps, and the middle one is why: the role is written to a row, and
 * what the app reads is `session.cookieCache`, a signed copy Better Auth
 * answers from for five minutes without asking the database. A session opened
 * before the grant carries « member » for those five minutes however many times
 * the page is reloaded. So the account is opened, promoted at a terminal, and
 * then **signed in again** — a fresh sign-in is a fresh session, and a fresh
 * session is the one that carries the role.
 *
 * Which is also the instruction a real first moderator gets: sign in with
 * Google, run `pnpm moderator <email>`, sign in again.
 *
 * The context is the caller's to close.
 */
export async function signInAsModerator(
  browser: Browser,
  { sub, email, name }: { sub: string; email: string; name: string },
): Promise<Page> {
  // Opened in a context of its own and thrown away: what this pass is for is
  // the `user` row, and the session it leaves behind is the stale one.
  const opening = await browser.newContext();
  const openingPage = await opening.newPage();
  await openingPage.goto('/sign-in');
  await openAccount(openingPage, { sub, email }, name);
  await opening.close();

  promote(email);

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/sign-in');
  await signIn(page, { sub, email });

  return page;
}
