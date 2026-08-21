import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { openAccount, signIn } from '#sign-in';

// The same subject twice, which is the whole spec: the provider swears to it,
// and it is what makes the second sign-in a return rather than a stranger.
const READER = {
  sub: 'e2e-returning-reader',
  email: 'e2e-returning-reader@example.test',
  // Offered by the provider on both visits and thrown away on both — the
  // account keeps the name it was given below, not the one Google knows.
  name: 'Whatever Google Says',
};

const NAME = 'Returning Reader';

// The path every other spec skips: they all open a fresh account, so they only
// ever exercise `newUserCallbackURL` and `/welcome`. Coming back to an account
// that already exists is the common case in production and the one where the
// callback does something different — it finds an `account` row and a profile,
// and must reuse both rather than draw a second name.
test('an account that has been here before comes back to where it was', async ({
  page,
}) => {
  await page.goto('/sign-in');
  await openAccount(page, READER, NAME);

  const nav = page.getByRole('navigation');

  await expect(nav.getByRole('button', { name: NAME })).toBeVisible();

  // Out through the menu rather than by clearing cookies: what is being set up
  // is a visitor with no session and an account waiting for them, and the
  // honest way to get one is the way a reader would.
  await nav.getByRole('button', { name: NAME }).click();
  await page.getByRole('menuitem', { name: t('header.signOut') }).click();
  await expect(
    nav.getByRole('link', { name: t('header.signIn') }),
  ).toBeVisible();

  await page.goto('/sign-in');
  await signIn(page, READER);

  // `callbackURL`, not `newUserCallbackURL`: a reader who already has an
  // account is not welcomed again, and lands on the address the sign-in
  // carried — here, the home page.
  await expect(page).toHaveURL('/');
  // And it is the same account, not a second one behind the same subject: the
  // name is the one typed on `/welcome` the first time round, which no freshly
  // drawn `randomName()` could ever be.
  await expect(nav.getByRole('button', { name: NAME })).toBeVisible();
});
