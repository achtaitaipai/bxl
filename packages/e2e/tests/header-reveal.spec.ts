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
    // The home's line of state leaves with it — the two are read as one bar.
    await expect(
      page.getByRole('button', {
        name: new RegExp(`^${t('home.filterLabel')} `),
      }),
    ).not.toBeInViewport();

    // Turning round brings it back without having to go anywhere near the top.
    await page.mouse.wheel(0, -200);

    await expect(chrome(page)).not.toHaveAttribute('data-chrome-hidden', '');
    await expect(header).toBeInViewport();
  });

  test('is already down on the next screen, not sliding into it', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('article').first()).toBeVisible();
    await page.mouse.wheel(0, 800);
    await page.mouse.wheel(0, 800);
    await expect(chrome(page)).toHaveAttribute('data-chrome-hidden', '');
    // …and the stepping aside it was just asked for is a slide of its own,
    // still travelling. Waited out rather than polled: what has to be true
    // before the watch below goes on is that nothing is moving, and `200ms` is
    // what `CHROME_BAR_CLASS` gives it.
    await page.waitForTimeout(300);

    // The slide is over in 200ms, so it is recorded as it happens rather than
    // looked for afterwards — by then either answer looks the same. Written
    // onto <html> like everything else this spec reads, so the assertion below
    // is the same shape as the ones above.
    await page.evaluate(() =>
      document.addEventListener(
        'transitionstart',
        (event) => {
          if (!(event.target instanceof Element)) return;
          if (!event.target.closest('[data-app-chrome]')) return;
          document.documentElement.setAttribute('data-chrome-slid', '');
        },
        true,
      ),
    );

    // A cell already on screen: following one further up would scroll the page
    // there first, and scrolling up is the reader asking for the chrome back —
    // which is the slide this test must not see, arrived at honestly.
    const onScreen = await page.evaluate(() =>
      [...document.querySelectorAll('article')].findIndex(
        (cell) => cell.getBoundingClientRect().top > 200,
      ),
    );
    await page.getByRole('article').nth(onScreen).getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // In place on arrival, and it never travelled to get there.
    await expect(chrome(page)).not.toHaveAttribute('data-chrome-hidden', '');
    await expect(chrome(page)).not.toHaveAttribute('data-chrome-slid', '');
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
