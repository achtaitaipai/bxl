import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { becomes } from '#sign-in';

test('a refused sign-in is worded by the app', async ({ page }) => {
  await page.goto('/sign-in');

  // Consent withheld, which is the one failure a visitor can cause on purpose.
  // It comes back the long way round — the provider redirects to the callback
  // with `?error=`, and Better Auth redirects that on to `errorCallbackURL`,
  // which is this page again. So the assertion is not only that the sentence is
  // ours: it is that a failure crossing two origins still arrives somewhere a
  // reader can read it.
  await becomes({ sub: 'e2e-refused', refuse: true });
  await page.getByRole('button', { name: t('auth.signIn.google') }).click();

  await expect(page).toHaveURL(/\/sign-in\?.*error=/);
  await expect(page.getByRole('alert')).toHaveText(
    t('auth.signIn.googleFailed'),
  );
});
