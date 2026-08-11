import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// One of the run's two guest sign-ins (like-replay.spec.ts has the other);
// /sign-in/anonymous has its own counter, five a minute for the whole process,
// separate from the email sign-ins the other specs budget.
test('continuing as guest signs the visitor in', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByRole('button', { name: t('auth.signIn.guest') }).click();

  // Landing on the home page only happens through the mutation's onSuccess,
  // so the URL alone says the API accepted the sign-in...
  await expect(page).toHaveURL('/');
  // ...and the header corroborates it: its sign-in link only disappears once
  // a session is live.
  await expect(
    page.getByRole('link', { name: t('header.signIn') }),
  ).toBeHidden();
});
