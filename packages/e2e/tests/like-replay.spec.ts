import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { t } from '@repo/i18n';
import { openAccount } from '#sign-in';

/**
 * The intent starts on a sprite's own page rather than on the home: the grid
 * there shows a drawing and its title, and the like control lives on the fiche
 * the title opens — which is also the address the round trip has to come back
 * to, marker consumed.
 */
async function openFirstSprite(page: Page) {
  await page.goto('/');
  await page.getByRole('article').first().getByRole('link').click();

  return new URL(page.url()).pathname;
}

/** The page's only toggle — see the note in like.spec.ts. */
const likeToggle = (page: Page) => page.locator('article button[aria-pressed]');

/**
 * Back at the sprite with the marker consumed — a reload must not like anything
 * again.
 *
 * The address rather than the whole URL: `?like=` is what must not survive, and
 * asserting the URL whole would pin down every other param the page may carry.
 * The way out is not one of them — it rides on the history entry.
 */
const markerConsumed = (address: string) => (url: URL) =>
  url.pathname === address && !url.searchParams.has('like');

test('a like clicked while signed out is pushed after signing in', async ({
  page,
}) => {
  const address = await openFirstSprite(page);

  // Signed out the like control is a link to /sign-in rather than a button;
  // clicking it is the intent the round trip must not lose.
  await page.getByRole('link', { name: t('sprite.like.add') }).click();
  await expect(page).toHaveURL(/\/sign-in/);

  await page.getByRole('button', { name: t('auth.signIn.guest') }).click();

  // Back on the sprite, the same control is a pressed toggle: the click from
  // before the sign-in reached the server without being repeated.
  await expect(likeToggle(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(markerConsumed(address));
});

test('the like survives a round trip through the provider', async ({
  page,
}) => {
  // Unique per run: the account outlives the test — same convention as
  // publish.spec.ts.
  const stamp = Date.now();

  const address = await openFirstSprite(page);
  await page.getByRole('link', { name: t('sprite.like.add') }).click();
  await expect(page).toHaveURL(/\/sign-in\?/);

  // The harder half of what this file is about. The intent used to have to
  // survive one navigation inside the app; now it has to survive leaving the
  // site altogether — the browser goes to another origin and comes back to a
  // document that has never run. What carries it is `?redirect=`, folded into
  // the `callbackURL` Better Auth stores and hands back, with `?like=` still
  // inside it.
  //
  // And it has to survive `/welcome` on top of that, because this is a new
  // account: being new must not cost somebody the thing they came to do, so
  // the address is passed through `newUserCallbackURL` and handed on again by
  // the screen. Two hops, one intent.
  await openAccount(
    page,
    { sub: `e2e-like-${stamp}`, email: `e2e-like-${stamp}@example.test` },
    'Ada Replay',
  );

  // With a redirect in hand `/welcome` bypasses its own-profile default and
  // honours the interrupted action instead.
  await expect(likeToggle(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(markerConsumed(address));
});
