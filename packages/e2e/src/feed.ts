import type { Locator, Page } from '@playwright/test';

/**
 * Follows a cell of the grid to the sprite it names, and waits for the address.
 *
 * The wait is the whole point of the helper. A cell holds a plain tap for the
 * length of its double-tap window before it lets the link go — see
 * `useLikeGesture` in `apps/web` — so the address read on the line after a
 * click is still the feed's, and a `page.goto` built from it lands back where
 * it started.
 *
 * Worse, a missing wait is not always visibly wrong. The home carries an `<h1>`
 * of its own, so « the heading is visible » is satisfied by the page the reader
 * has not left yet, and the spec goes on to assert against the feed while
 * reading like it is asserting against the fiche.
 *
 * The link rather than the cell, because that is what a cell is followed by:
 * the title is the only link in it, stretched over the drawing by a
 * pseudo-element. Defaults to the first cell of whatever grid is on screen,
 * which is what nearly every caller wants.
 */
export async function openSprite(page: Page, link?: Locator) {
  await (link ?? page.getByRole('article').first().getByRole('link')).click();
  await page.waitForURL(/\/s\//);
}
