import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { openSprite } from '#feed';

// Read off the attribute rather than off the transform: the bars are mid-slide
// for 200ms after every flip, and what this spec is about is the decision, not
// the animation. `useAutoHideChrome` writes it on <html> — the same place
// `SpriteGrid` writes `data-snap`, and for the same reason.
const chrome = (page: Page) => page.locator('html');

/**
 * Down the page, far enough to be a run rather than a nudge.
 *
 * Four small notches rather than two large ones, and the size of a notch is the
 * whole point. `useAutoHideChrome` throws away any single frame that travels
 * further than the viewport, on the grounds that a jump that big is a restored
 * offset or an anchor rather than somebody scrolling — and Chromium never
 * splits a notch across frames, so the notch *is* the frame. `0, 800` against
 * this project's 720px screen is therefore a gesture the hook is entitled to
 * ignore, and the spec that used it passed on the fact that the first frame of
 * an uninterrupted fling happens to carry only part of it: about 600px,
 * measured, against a 720px ceiling. Under enough load to deliver the notch
 * whole, the chrome stayed showing and the wait below timed out — which is the
 * flake this spec was reported as.
 *
 * 400 keeps every frame at 400, and scrolls further in total than the two
 * notches did. What it does not do is make the hook's rule right: two `0, 800`
 * notches a breath apart leave the chrome showing every time, load or no load,
 * which is a fast flick of a trackpad answered by the header coming *back*.
 * Whether one viewport is the correct ceiling for « that was not a gesture » is
 * `useAutoHideChrome`'s question, and it is worth asking; what this spec can do
 * meanwhile is measure the rule rather than balance on its edge.
 */
const scrollDown = async (page: Page) => {
  for (let notch = 0; notch < 4; notch += 1) await page.mouse.wheel(0, 400);
};

test.describe('the top chrome', () => {
  test('steps aside going down the feed, and comes back going up', async ({
    page,
  }) => {
    await page.goto('/');
    const header = page.getByRole('banner');
    await expect(header).toBeInViewport();

    // Notches enough to clear the top of the page, where the chrome is held
    // showing whatever the scrolling says, and to reach the run's threshold on
    // top of that.
    await scrollDown(page);

    await expect(chrome(page)).toHaveAttribute('data-chrome-hidden', '');
    await expect(header).not.toBeInViewport();
    // The filters do not leave with it: at this width they are the sidebar,
    // which climbs into the room the header gave up rather than following it
    // off the screen.
    const filters = page.getByRole('complementary', {
      name: t('home.filtersTitle'),
    });
    await expect(filters).toBeInViewport();
    await expect.poll(async () => (await filters.boundingBox())?.y).toBe(0);

    // Turning round brings it back without having to go anywhere near the top.
    await page.mouse.wheel(0, -200);

    await expect(chrome(page)).not.toHaveAttribute('data-chrome-hidden', '');
    await expect(header).toBeInViewport();
  });

  test('stays aside while the sidebar is folded and unfolded', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('article').first()).toBeVisible();
    await scrollDown(page);
    await expect(chrome(page)).toHaveAttribute('data-chrome-hidden', '');

    // Two things could bring the header back here, and neither is the reader
    // turning round. A click focuses what was clicked, and the sidebar is never
    // off screen to need revealing. And the grid changes width, so it changes
    // how many rows it has — the browser moves the scroll to keep the row in
    // view where it was, and that move reads like scrolling.
    //
    // Checked after each of the two, and waited out rather than polled: what
    // is asserted is that nothing happens, and the two moves go in opposite
    // directions — one asserted only at the end can be undone by the other.
    const fold = page.getByRole('button', {
      name: t('home.filtersCollapse'),
      exact: true,
    });
    const unfold = page.getByRole('button', {
      name: t('home.filtersOpen'),
      exact: true,
    });

    // A reader stops scrolling before they reach for the sidebar. Waited out
    // here too, for the half second `useAutoHideChrome` keeps trusting the last
    // wheel: within it, any move upwards is taken for the snap settling rather
    // than for the reader, and this test would pass for that reason alone.
    await page.waitForTimeout(600);

    await fold.click();
    await expect(unfold).toBeVisible();
    await page.waitForTimeout(300);
    await expect(chrome(page)).toHaveAttribute('data-chrome-hidden', '');

    await unfold.click();
    await expect(fold).toBeVisible();
    await page.waitForTimeout(300);
    await expect(chrome(page)).toHaveAttribute('data-chrome-hidden', '');
  });

  test('is already down on the next screen, not sliding into it', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('article').first()).toBeVisible();
    await scrollDown(page);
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
    await openSprite(
      page,
      page.getByRole('article').nth(onScreen).getByRole('link'),
    );
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // In place on arrival, and it never travelled to get there.
    await expect(chrome(page)).not.toHaveAttribute('data-chrome-hidden', '');
    await expect(chrome(page)).not.toHaveAttribute('data-chrome-slid', '');
  });

  test('comes back for the keyboard', async ({ page }) => {
    await page.goto('/');

    await scrollDown(page);
    await expect(chrome(page)).toHaveAttribute('data-chrome-hidden', '');

    // Focus is moved onto the header's own control rather than tabbed towards:
    // where a browser starts its tab order after a scroll is its own business,
    // and what is being asserted is that landing there reveals the bar.
    await page.getByRole('button', { name: t('header.markColor') }).focus();

    await expect(chrome(page)).not.toHaveAttribute('data-chrome-hidden', '');
    await expect(page.getByRole('banner')).toBeInViewport();
  });
});
