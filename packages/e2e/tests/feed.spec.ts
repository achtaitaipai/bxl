import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// The labels come from the wording the app renders, so a copy change breaks
// these at the same commit it breaks the page — rather than a week later.
test.describe('the public feed', () => {
  test('renders the seeded sprites signed out', async ({ page }) => {
    await page.goto('/');

    // The gallery gives every screen to one sprite, so the page's own heading
    // is there for the document rather than for the eye.
    await expect(
      page.getByRole('heading', { level: 1, name: t('home.title') }),
    ).toBeAttached();
    // A sprite is an <article> with the title as its heading.
    const card = page.getByRole('article').first();
    await expect(card).toBeVisible();
    // …and the drawing itself, which `SpriteView` renders as an <svg role="img">
    // named after the sprite. Asserted here rather than in a spec of its own:
    // this one is signed out, so it costs nothing against the rate limiter.
    await expect(card.getByRole('img')).toBeVisible();
  });

  test('filters by category through the URL', async ({ page }) => {
    await page.goto('/');

    // One control for the whole filter, pinned under the header: a chip bar has
    // nowhere to live once a sprite takes the screen.
    const filter = page.getByLabel(t('home.filterLabel'));
    await filter.selectOption({ label: t('sprite.category.tiles') });

    await expect(page).toHaveURL(/[?&]category=tiles/);
    // Chosen, and still chosen after the navigation it caused: the value is
    // read back from the URL rather than kept beside it.
    await expect(filter).toHaveValue('tiles');
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('sends a signed-out reader to sign-in, and back again', async ({
    page,
  }) => {
    await page.goto('/');

    // Signed out the like control is a link rather than a disabled button, and
    // it carries the way back in `?redirect=`.
    await page.getByTitle(t('sprite.like.signIn')).first().click();

    await expect(page).toHaveURL(/\/sign-in\?.*redirect=/);
    await expect(
      page.getByRole('button', { name: t('auth.signIn.submit') }),
    ).toBeVisible();
  });
});
