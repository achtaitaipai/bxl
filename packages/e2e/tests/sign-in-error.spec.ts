import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

test('a rejected sign-in is worded by the app', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel(t('auth.field.email')).fill('demo@example.com');
  await page.getByLabel(t('auth.field.password')).fill('definitely-wrong');
  await page.getByRole('button', { name: t('auth.signIn.submit') }).click();

  // Better Auth words this one "Invalid email or password", and only its `code`
  // is stable enough to key on. Asserting the app's own sentence says the mapping
  // in `auth-error.ts` still covers the failure a visitor hits most.
  await expect(page.getByRole('alert')).toHaveText(
    t('auth.error.invalidCredentials'),
  );
});
