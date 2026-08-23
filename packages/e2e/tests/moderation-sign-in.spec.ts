import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { signInAsModerator } from '#moderator';
import { becomes, openAccount } from '#sign-in';

/**
 * The door, shut.
 *
 * This is the one claim no server test can make. `@repo/auth` refuses a closed
 * account by throwing an `APIError` out of `databaseHooks.session.create.before`
 * — and whether that throw reaches `onAPIError.errorURL` with its code intact,
 * or dies as a 500 on the API's own origin, is a fact about Better Auth's OAuth
 * callback and about nothing this repo can call directly. So it is asserted the
 * only way it can be: by pressing the button.
 *
 * Two things are proved by the same trip. That the browser lands back on
 * `/sign-in` rather than on a page belonging to the API, and that what it is
 * told there is the sentence about a closed account rather than the generic
 * « we asked Google and it did not work » every other code is folded into.
 */
// Three round trips through the provider and a `pnpm` spawn between them: more
// than the suite's default thirty seconds, and every one of the four is the
// point.
test.setTimeout(90_000);

test('a closed account cannot sign in again', async ({ page, browser }) => {
  const stamp = Date.now();
  const closedEmail = `e2e-closed-${stamp}@example.test`;
  const closedSub = `e2e-closed-${stamp}`;
  const closedName = `Closed ${stamp}`;

  // ---- somebody opens an account -----------------------------------------
  await page.goto('/sign-in');
  await openAccount(page, { sub: closedSub, email: closedEmail }, closedName);
  await expect(page).toHaveURL(/\/u\//);
  const profileAddress = new URL(page.url()).pathname;

  // ---- a moderator closes it ---------------------------------------------
  const modPage = await signInAsModerator(browser, {
    sub: `e2e-modban-${stamp}`,
    email: `e2e-modban-${stamp}@example.test`,
    name: `Mod ${stamp}`,
  });

  await modPage.goto(profileAddress);

  // Behind the profile's « ⋯ », with the dialog that asks — see `ProfileMenu`.
  await modPage.getByRole('button', { name: t('common.more') }).click();
  await modPage
    .getByRole('menuitem', { name: t('moderation.banUser') })
    .click();
  await modPage
    .getByRole('alertdialog', { name: t('moderation.banUser') })
    .getByRole('button', { name: t('moderation.banUserConfirm') })
    .click();
  await expect(modPage.getByText(t('profile.status.banned'))).toBeVisible();

  // ---- and the door does not open again ------------------------------------
  // A fresh context, because what is being tested is a sign-in and not a
  // session: the one the account still holds is killed by the ban, but only the
  // table knows that until `session.cookieCache` turns over.
  const returning = await browser.newContext();
  const returningPage = await returning.newPage();

  await returningPage.goto('/sign-in');
  // The button pressed by hand rather than through `signIn`, whose whole
  // assertion is that the round trip leaves `/sign-in` — which is the thing
  // that must not happen here.
  await becomes({ sub: closedSub, email: closedEmail });
  await returningPage
    .getByRole('button', { name: t('auth.signIn.google') })
    .click();

  // Back on the app's own page — not on the API's origin, which is Better
  // Auth's default and the thing `onAPIError.errorURL` exists to override.
  await expect(returningPage).toHaveURL(/\/sign-in/);
  await expect(returningPage.getByText(t('auth.signIn.banned'))).toBeVisible();

  // And with no session behind it: the header offers the way in rather than an
  // account menu.
  await expect(
    returningPage.getByRole('button', { name: t('auth.signIn.google') }),
  ).toBeVisible();

  // Put back, so the run leaves the database as it found it.
  await modPage.getByRole('button', { name: t('common.more') }).click();
  await modPage
    .getByRole('menuitem', { name: t('moderation.unbanUser') })
    .click();
  await modPage
    .getByRole('alertdialog', { name: t('moderation.unbanUser') })
    .getByRole('button', { name: t('moderation.unbanUserConfirm') })
    .click();

  await modPage.context().close();
  await returning.close();
});
