import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// The second and last sign-in of the run; the limit is ten a minute for the
// whole process.
test('a rejected sign-in is worded in French', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel(t('auth.field.email')).fill('demo@example.com');
  await page.getByLabel(t('auth.field.password')).fill('definitely-wrong');
  await page.getByRole('button', { name: t('auth.signIn.submit') }).click();

  // Better Auth words this one "Invalid email or password", in English, and
  // only its `code` is stable enough to key on. Asserting the French says the
  // mapping in `auth-error.ts` still covers the failure a visitor hits most.
  await expect(page.getByRole('alert')).toHaveText(
    t('auth.error.invalidCredentials'),
  );
});
