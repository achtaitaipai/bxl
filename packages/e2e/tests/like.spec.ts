import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// Duplicated from packages/seed/src/data/users.ts, which exposes no export map
// to import them from. Keep the two in step.
const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = 'demo1234';

test('a signed-in reader can like and unlike a sprite', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel(t('auth.field.email')).fill(DEMO_EMAIL);
  await page.getByLabel(t('auth.field.password')).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: t('auth.signIn.submit') }).click();

  // The header shows the signed-in address.
  await expect(page.getByText(DEMO_EMAIL)).toBeVisible();

  await page.goto('/');
  // A drawing is voted on at its own address: the grid on the home shows the
  // sprite and its title, and its one link is the way to the rest.
  await page.getByRole('article').first().getByRole('link').click();

  // Toggled from whatever the seed left rather than from an assumed state: it
  // ranks the feed by like count, so which of the top sprites this account has
  // already liked is its business, not the test's.
  //
  // Found by the attribute rather than by a role and a name: the control is the
  // page's only toggle, and it is named after the count — which is the seed's,
  // and not something this spec can spell out.
  const like = page.locator('article button[aria-pressed]');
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
