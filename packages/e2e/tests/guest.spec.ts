import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

test('continuing as guest signs the visitor in', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByRole('button', { name: t('auth.signIn.guest') }).click();

  // Landing on the home page only happens through the mutation's onSuccess,
  // so the URL alone says the API accepted the sign-in...
  await expect(page).toHaveURL('/');
  // ...and the header corroborates it: on this page the sign-in link only
  // disappears once a session is live. The assertion above is what makes that
  // true — the link is also absent on `/sign-in` itself, where it would point
  // at the page under it, so it is the landing that gives this its meaning.
  await expect(
    page.getByRole('link', { name: t('header.signIn') }),
  ).toBeHidden();
});
