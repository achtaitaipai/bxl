import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// The labels come from the wording the app renders, so a copy change breaks
// these at the same commit it breaks the page — rather than a week later.
test.describe('the public feed', () => {
  test('renders the seeded jokes signed out', async ({ page }) => {
    await page.goto('/');

    await expect(
      page.getByRole('heading', { level: 1, name: t('home.title') }),
    ).toBeVisible();
    // A joke card is an <article> with the title as its heading.
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('filters by category through the URL', async ({ page }) => {
    await page.goto('/');

    const carambar = page.getByRole('link', {
      name: t('joke.category.carambar'),
      exact: true,
    });
    await carambar.click();

    await expect(page).toHaveURL(/[?&]category=carambar/);
    await expect(carambar).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('sends a signed-out reader to sign-in, and back again', async ({
    page,
  }) => {
    await page.goto('/');

    // Signed out the like control is a link rather than a disabled button, and
    // it carries the way back in `?redirect=`.
    await page.getByTitle(t('joke.like.signIn')).first().click();

    await expect(page).toHaveURL(/\/sign-in\?.*redirect=/);
    await expect(
      page.getByRole('button', { name: t('auth.signIn.submit') }),
    ).toBeVisible();
  });
});
