import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// Signed out throughout, so this spec costs nothing against the rate limiter —
// which is the point of the page as much as it is a convenience: a slug is what
// an author hands around, and whoever follows it has no session.
test.describe('a sprite at its own address', () => {
  test('is reached by following a card from the feed', async ({ page }) => {
    await page.goto('/');

    const card = page.getByRole('article').first();
    const title = await card.getByRole('heading', { level: 2 }).innerText();
    // The card prints the address it links to; the two have to be the same one.
    const slug = (await card.getByText(/^\//).innerText()).replace(/^\//, '');

    await card.getByRole('link', { name: title }).click();

    await expect(page).toHaveURL(`/${slug}`);
    await expect(
      page.getByRole('heading', { level: 1, name: title }),
    ).toBeVisible();
    // The drawing, at the size the feed's thumbnail cannot give it.
    await expect(page.getByRole('img', { name: title })).toBeVisible();
  });

  test('opens straight from a typed address', async ({ page }) => {
    await page.goto('/');

    const slug = (
      await page.getByRole('article').first().getByText(/^\//).innerText()
    ).replace(/^\//, '');

    // A fresh load rather than a client-side navigation: a shared link arrives
    // with no router state behind it, and the loader is what has to answer.
    await page.goto(`/${slug}`);

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTitle(t('sprite.like.signIn'))).toBeVisible();
  });

  test('is the app’s own 404 when nobody claimed the address', async ({
    page,
  }) => {
    // One segment, so it matches `$slug` rather than falling off the tree —
    // and it still has to read as the not-found screen.
    await page.goto('/rien-du-tout');

    await expect(
      page.getByRole('heading', { level: 1, name: t('notFound.title') }),
    ).toBeVisible();
  });
});
