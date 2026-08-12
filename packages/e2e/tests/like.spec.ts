import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// Duplicated from packages/seed/src/data/users.ts, which exposes no export map
// to import them from. Keep the two in step.
const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = 'demo1234';

// The one sign-in of the run; the limit is ten a minute for the whole process.
test('a signed-in reader can like and unlike a sprite', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel(t('auth.field.email')).fill(DEMO_EMAIL);
  await page.getByLabel(t('auth.field.password')).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: t('auth.signIn.submit') }).click();

  // The header shows the signed-in address.
  await expect(page.getByText(DEMO_EMAIL)).toBeVisible();

  await page.goto('/');

  // Toggled from whatever the seed left rather than from an assumed state: it
  // ranks the feed by like count, so which of the top cards this account has
  // already liked is its business, not the test's.
  const like = page.getByRole('article').first().getByRole('button').first();
  await expect(like).toBeVisible();
  const wasPressed = (await like.getAttribute('aria-pressed')) === 'true';

  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', String(!wasPressed));
  await expect(like).toHaveAttribute(
    'title',
    wasPressed ? t('sprite.like.add') : t('sprite.like.remove'),
  );

  // Back to where it started, so the next run finds the same fixture.
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', String(wasPressed));
  await expect(like).toHaveAttribute(
    'title',
    wasPressed ? t('sprite.like.remove') : t('sprite.like.add'),
  );
});
