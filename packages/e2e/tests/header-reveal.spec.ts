import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';

// Read off the attribute rather than off the transform: the bars are mid-slide
// for 200ms after every flip, and what this spec is about is the decision, not
// the animation. `useAutoHideChrome` writes it on <html> — the same place
// `SpriteGrid` writes `data-snap`, and for the same reason.
const chrome = (page: Page) => page.locator('html');

test.describe('the top chrome', () => {
  test('steps aside going down the feed, and comes back going up', async ({
    page,
  }) => {
    await page.goto('/');
    const header = page.getByRole('banner');
    await expect(header).toBeInViewport();

    // Two notches: one clears the top of the page, where the chrome is held
    // showing whatever the scrolling says, and the run has to reach a threshold
    // on top of that.
    await page.mouse.wheel(0, 800);
    await page.mouse.wheel(0, 800);

    await expect(chrome(page)).toHaveAttribute('data-chrome-hidden', '');
    await expect(header).not.toBeInViewport();
    // The home's toolbar leaves with it — the two are read as one bar.
    await expect(
      page.getByLabel(t('home.filterLabel'), { exact: true }),
    ).not.toBeInViewport();

    // Turning round brings it back without having to go anywhere near the top.
    await page.mouse.wheel(0, -200);

    await expect(chrome(page)).not.toHaveAttribute('data-chrome-hidden', '');
    await expect(header).toBeInViewport();
  });

  test('comes back for the keyboard', async ({ page }) => {
    await page.goto('/');

    await page.mouse.wheel(0, 800);
    await page.mouse.wheel(0, 800);
    await expect(chrome(page)).toHaveAttribute('data-chrome-hidden', '');

    // Focus is moved onto the header's own control rather than tabbed towards:
    // where a browser starts its tab order after a scroll is its own business,
    // and what is being asserted is that landing there reveals the bar.
    await page.getByRole('button', { name: t('header.markColor') }).focus();

    await expect(chrome(page)).not.toHaveAttribute('data-chrome-hidden', '');
    await expect(page.getByRole('banner')).toBeInViewport();
  });
});
